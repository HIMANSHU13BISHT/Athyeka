"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.payBill = exports.generateBill = exports.listBills = exports.payBillSchema = exports.generateBillSchema = void 0;
const zod_1 = require("zod");
const Bill_1 = require("../models/Bill");
const Visit_1 = require("../models/Visit");
const Order_1 = require("../models/Order");
const OrderItem_1 = require("../models/OrderItem");
const Table_1 = require("../models/Table");
const Customer_1 = require("../models/Customer");
const idGenerator_1 = require("../services/idGenerator");
const auditService_1 = require("../services/auditService");
const sockets_1 = require("../sockets");
const errorHandler_1 = require("../middleware/errorHandler");
async function attachLineItems(bills) {
    const allOrderIds = Array.from(new Set(bills.flatMap((b) => b.orders || [])));
    const items = allOrderIds.length
        ? await OrderItem_1.OrderItem.find({ orderId: { $in: allOrderIds } }).lean()
        : [];
    const byOrder = new Map();
    for (const it of items) {
        byOrder.set(it.orderId, [...(byOrder.get(it.orderId) || []), it]);
    }
    return bills.map((b) => ({
        ...b,
        lineItems: (b.orders || []).flatMap((oid) => (byOrder.get(oid) || []).map((it) => ({
            orderId: it.orderId,
            name: it.name,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            lineTotal: it.lineTotal,
        }))),
    }));
}
exports.generateBillSchema = zod_1.z.object({
    visitId: zod_1.z.string().min(1),
    discount: zod_1.z.number().min(0).default(0),
    tip: zod_1.z.number().min(0).default(0),
});
exports.payBillSchema = zod_1.z.object({
    paymentMethod: zod_1.z.enum(["CASH", "CARD", "UPI"]),
    tip: zod_1.z.number().min(0).optional(),
    discount: zod_1.z.number().min(0).optional(),
    closeVisit: zod_1.z.boolean().default(true),
});
exports.listBills = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const status = req.query.status;
    const branchId = req.query.branchId;
    const filter = {};
    if (status)
        filter.paymentStatus = status;
    if (branchId && branchId !== "ALL")
        filter.branchId = branchId;
    const bills = await Bill_1.Bill.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    const enriched = await attachLineItems(bills);
    res.json({ success: true, data: enriched });
});
exports.generateBill = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const visit = await Visit_1.Visit.findOne({ visitId: body.visitId });
    if (!visit)
        throw new errorHandler_1.AppError("Visit not found", 404);
    const orders = await Order_1.Order.find({ visit: visit._id, status: { $ne: "CANCELLED" } }).lean();
    if (orders.length === 0) {
        throw new errorHandler_1.AppError(`No menu orders placed for ${visit.tableId || visit.visitId} yet. Place a menu order first (sent to Kitchen KDS) before generating the bill.`, 400);
    }
    const subtotal = Number(orders.reduce((s, o) => s + (o.subtotal || 0), 0).toFixed(2));
    const tax = Number(orders.reduce((s, o) => s + (o.tax || 0), 0).toFixed(2));
    const discount = Math.min(body.discount || 0, subtotal);
    const tip = body.tip || 0;
    const total = Number(Math.max(0, subtotal - discount + tax + tip).toFixed(2));
    const orderIds = orders.map((o) => o.orderId);
    const existing = await Bill_1.Bill.findOne({ visit: visit._id, paymentStatus: { $ne: "CANCELLED" } });
    if (existing) {
        // Keep UNPAID bills strictly synced to the visit's real menu orders
        if (existing.paymentStatus === "UNPAID") {
            existing.orders = orderIds;
            existing.subtotal = subtotal;
            existing.tax = tax;
            existing.discount = discount;
            existing.tip = tip;
            existing.total = total;
            await existing.save();
            (0, sockets_1.emitToAllStaff)("bill:updated", existing);
        }
        const [enriched] = await attachLineItems([existing.toObject()]);
        res.json({ success: true, data: enriched, existing: true });
        return;
    }
    const billId = await (0, idGenerator_1.generateBillId)();
    const bill = await Bill_1.Bill.create({
        billId,
        visit: visit._id,
        visitId: visit.visitId,
        customer: visit.customer || null,
        customerId: visit.customerId,
        customerName: visit.guestName,
        tableId: visit.tableId || "WALK-IN",
        branchId: visit.branchId || "BR-01",
        branchName: visit.branchName || "Athyeka Cafe",
        orders: orderIds,
        subtotal,
        discount,
        tax,
        tip,
        total,
        paymentMethod: "PENDING",
        paymentStatus: "UNPAID",
        createdByName: req.user?.name,
    });
    await (0, auditService_1.logAudit)({
        req,
        action: "BILL_GENERATED",
        entityType: "BILL",
        entityId: bill.billId,
        branchId: bill.branchId,
        summary: `Generated bill ${bill.billId} for ${bill.tableId} (${orderIds.length} menu order(s)) — $${bill.total.toFixed(2)}`,
    });
    const [enriched] = await attachLineItems([bill.toObject()]);
    (0, sockets_1.emitToAllStaff)("bill:updated", enriched);
    res.status(201).json({ success: true, data: enriched });
});
exports.payBill = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("BIL-") ? { billId: idParam } : { _id: idParam };
    const bill = await Bill_1.Bill.findOne(query);
    if (!bill)
        throw new errorHandler_1.AppError("Bill not found", 404);
    if (body.discount !== undefined)
        bill.discount = Math.min(body.discount, bill.subtotal);
    if (body.tip !== undefined)
        bill.tip = body.tip;
    bill.total = Number(Math.max(0, bill.subtotal - bill.discount + bill.tax + bill.tip).toFixed(2));
    bill.paymentMethod = body.paymentMethod;
    bill.paymentStatus = "PAID";
    bill.paidAt = new Date();
    await bill.save();
    if (body.closeVisit) {
        const visit = await Visit_1.Visit.findById(bill.visit);
        if (visit && visit.status !== "CLOSED") {
            const now = new Date();
            visit.status = "CLOSED";
            visit.closedAt = now;
            visit.totalBill = bill.total;
            visit.durationMinutes = Math.max(1, Math.round((now.getTime() - visit.arrivalTime.getTime()) / 60000));
            await visit.save();
            await Order_1.Order.updateMany({ visit: visit._id, status: { $in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } }, { status: "COMPLETED", completedAt: now });
            if (visit.table) {
                const table = await Table_1.Table.findById(visit.table);
                if (table) {
                    table.status = "CLEANING";
                    table.currentVisit = null;
                    await table.save();
                    (0, sockets_1.emitToAllStaff)("table:updated", { tableId: table.tableId, status: table.status });
                }
            }
            if (visit.customer) {
                const customer = await Customer_1.Customer.findById(visit.customer);
                if (customer) {
                    customer.totalSpending = Number((customer.totalSpending + bill.total).toFixed(2));
                    customer.lastVisitDate = now;
                    customer.lastBranchId = bill.branchId;
                    customer.lastBranchName = bill.branchName;
                    await customer.save();
                }
            }
            (0, sockets_1.emitToAllStaff)("visit:updated", visit);
        }
    }
    await (0, auditService_1.logAudit)({
        req,
        action: "BILL_PAID",
        entityType: "BILL",
        entityId: bill.billId,
        branchId: bill.branchId,
        summary: `Bill ${bill.billId} paid via ${body.paymentMethod} — $${bill.total.toFixed(2)}`,
    });
    (0, sockets_1.emitToAllStaff)("bill:updated", bill);
    (0, sockets_1.emitToAllStaff)("analytics:refresh", { reason: "bill_paid", billId: bill.billId });
    res.json({ success: true, data: bill });
});
