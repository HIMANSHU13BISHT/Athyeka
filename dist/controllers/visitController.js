"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.claimVisitByCard = exports.claimVisitSchema = exports.closeVisit = exports.updateVisit = exports.getActiveVisits = exports.createVisit = exports.updateVisitSchema = exports.createVisitSchema = void 0;
const zod_1 = require("zod");
const Visit_1 = require("../models/Visit");
const Table_1 = require("../models/Table");
const Customer_1 = require("../models/Customer");
const Order_1 = require("../models/Order");
const OrderItem_1 = require("../models/OrderItem");
const MenuItem_1 = require("../models/MenuItem");
const User_1 = require("../models/User");
const idGenerator_1 = require("../services/idGenerator");
const notificationService_1 = require("../services/notificationService");
const auditService_1 = require("../services/auditService");
const sockets_1 = require("../sockets");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createVisitSchema = zod_1.z.object({
    customerId: zod_1.z.string().optional(),
    guestName: zod_1.z.string().trim().optional(),
    partySize: zod_1.z.number().int().min(1).max(30).default(2),
    tableId: zod_1.z.string().optional(),
    source: zod_1.z.enum(["WALK_IN", "RESERVATION", "AI_CAMERA", "DEMO"]).default("WALK_IN"),
    notes: zod_1.z.string().optional(),
});
exports.updateVisitSchema = zod_1.z.object({
    status: zod_1.z
        .enum(["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT", "CLOSED", "CANCELLED"])
        .optional(),
    partySize: zod_1.z.number().int().min(1).max(30).optional(),
    notes: zod_1.z.string().optional(),
});
exports.createVisit = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const visitId = await (0, idGenerator_1.generateVisitId)();
    let customer = null;
    if (body.customerId) {
        customer = await Customer_1.Customer.findOne({ customerId: body.customerId });
    }
    let table = null;
    if (body.tableId) {
        table = await Table_1.Table.findOne({ tableId: body.tableId });
        if (!table)
            throw new errorHandler_1.AppError("Table not found", 404);
        if (table.status === "OCCUPIED" && table.currentVisit) {
            throw new errorHandler_1.AppError(`Table ${body.tableId} is already occupied`, 409);
        }
    }
    const now = new Date();
    const visit = await Visit_1.Visit.create({
        visitId,
        customer: customer?._id || null,
        customerId: customer?.customerId,
        guestName: body.guestName || customer?.name || "Guest",
        partySize: body.partySize,
        table: table?._id || null,
        tableId: table?.tableId,
        status: table ? "SEATED" : "WAITING",
        source: body.source,
        isReturning: (customer?.totalVisits || 0) >= 1,
        arrivalTime: now,
        seatedAt: table ? now : undefined,
        waitTimeMinutes: table ? 0 : undefined,
        notes: body.notes,
    });
    if (table) {
        table.status = "OCCUPIED";
        table.currentVisit = visit._id;
        await table.save();
        (0, sockets_1.emitToAllStaff)("table:updated", { tableId: table.tableId, status: table.status, visit });
    }
    if (customer && table) {
        customer.totalVisits += 1;
        customer.lastVisitDate = now;
        await customer.save();
    }
    (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    if (!table) {
        await (0, notificationService_1.createAndEmitNotification)({
            title: "Added to Waiting Queue",
            message: `${visit.guestName || visit.customerId} (party of ${visit.partySize}) added to queue`,
            category: "QUEUE",
            severity: "info",
            targetRoles: ["RECEPTION"],
            isSimulated: body.source === "DEMO",
            payload: { visitId: visit.visitId, customerId: visit.customerId },
        });
    }
    res.status(201).json({ success: true, data: visit });
});
exports.getActiveVisits = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const visits = await Visit_1.Visit.find({
        status: { $in: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT"] },
    })
        .populate("customer", "customerId name totalVisits totalSpending favouriteDishes lastVisitDate lastBranchName snapshotUrl isVip consentStatus")
        .sort({ arrivalTime: -1 })
        .lean();
    // Enrich WAITING returning visits with recent orders so global popup shows history on any page
    const waitingCustomerIds = visits
        .filter((v) => v.status === "WAITING" && v.customer && typeof v.customer === "object")
        .map((v) => v.customer._id);
    const recentOrdersByCustomer = new Map();
    if (waitingCustomerIds.length > 0) {
        const orders = await Order_1.Order.find({ customer: { $in: waitingCustomerIds } })
            .sort({ createdAt: -1 })
            .limit(40)
            .lean();
        const orderIds = orders.map((o) => o._id);
        const items = await OrderItem_1.OrderItem.find({ order: { $in: orderIds } }).lean();
        const itemsByOrder = new Map();
        for (const it of items) {
            const k = it.order.toString();
            itemsByOrder.set(k, [...(itemsByOrder.get(k) || []), `${it.quantity}× ${it.name}`]);
        }
        for (const o of orders) {
            if (!o.customer)
                continue;
            const ck = o.customer.toString();
            const list = recentOrdersByCustomer.get(ck) || [];
            if (list.length < 2) {
                list.push({
                    orderId: o.orderId,
                    branchName: o.branchName || "SmartServe Flagship",
                    createdAt: o.createdAt,
                    total: o.total,
                    items: itemsByOrder.get(o._id.toString()) || [],
                });
                recentOrdersByCustomer.set(ck, list);
            }
        }
    }
    const enriched = visits.map((v) => {
        const cust = v.customer;
        const ck = cust && typeof cust === "object" && cust._id ? cust._id.toString() : "";
        return {
            ...v,
            previousOrders: ck ? recentOrdersByCustomer.get(ck) || [] : [],
        };
    });
    res.json({ success: true, data: enriched });
});
exports.updateVisit = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("VIS-") ? { visitId: idParam } : { _id: idParam };
    const visit = await Visit_1.Visit.findOneAndUpdate(query, body, { new: true });
    if (!visit)
        throw new errorHandler_1.AppError("Visit not found", 404);
    (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    res.json({ success: true, data: visit });
});
exports.closeVisit = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.startsWith("VIS-") ? { visitId: idParam } : { _id: idParam };
    const visit = await Visit_1.Visit.findOne(query);
    if (!visit)
        throw new errorHandler_1.AppError("Visit not found", 404);
    const now = new Date();
    const orders = await Order_1.Order.find({ visit: visit._id, status: { $ne: "CANCELLED" } });
    const totalBill = orders.reduce((sum, o) => sum + (o.total || 0), 0);
    // Mark open orders completed
    await Order_1.Order.updateMany({ visit: visit._id, status: { $in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } }, { status: "COMPLETED", completedAt: now });
    visit.status = "CLOSED";
    visit.closedAt = now;
    visit.totalBill = Number(totalBill.toFixed(2));
    visit.durationMinutes = Math.max(1, Math.round((now.getTime() - visit.arrivalTime.getTime()) / 60000));
    await visit.save();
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
            customer.totalSpending = Number((customer.totalSpending + totalBill).toFixed(2));
            customer.lastVisitDate = now;
            await customer.save();
        }
    }
    (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    (0, sockets_1.emitToAllStaff)("analytics:refresh", { reason: "visit_closed", visitId: visit.visitId });
    await (0, auditService_1.logAudit)({
        req,
        action: "VISIT_CLOSED",
        entityType: "VISIT",
        entityId: visit.visitId,
        branchId: visit.branchId,
        summary: `Closed visit ${visit.visitId} (${visit.tableId || "Walk-in"}) — $${visit.totalBill.toFixed(2)}`,
    });
    res.json({ success: true, data: visit });
});
exports.claimVisitSchema = zod_1.z.object({
    staffCardId: zod_1.z.string().min(2),
});
exports.claimVisitByCard = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { staffCardId } = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("VIS-") ? { visitId: idParam } : { _id: idParam };
    const visit = await Visit_1.Visit.findOne(query);
    if (!visit)
        throw new errorHandler_1.AppError("Visit not found", 404);
    const staff = await User_1.User.findOne({
        staffCardId: staffCardId.trim().toUpperCase(),
        active: true,
    }).lean();
    if (!staff) {
        throw new errorHandler_1.AppError(`Staff ID card "${staffCardId}" not recognized`, 404);
    }
    visit.attendedById = staff.staffCardId;
    visit.attendedByName = staff.name;
    visit.claimedAt = new Date();
    await visit.save();
    const customer = visit.customer ? await Customer_1.Customer.findById(visit.customer).lean() : null;
    let previousOrders = [];
    const previouslyOrderedNames = new Set();
    if (customer) {
        const orders = await Order_1.Order.find({ customer: customer._id })
            .sort({ createdAt: -1 })
            .limit(8)
            .lean();
        const orderIds = orders.map((o) => o._id);
        const items = await OrderItem_1.OrderItem.find({ order: { $in: orderIds } }).lean();
        const itemsByOrder = new Map();
        for (const it of items) {
            previouslyOrderedNames.add(it.name);
            const k = it.order.toString();
            itemsByOrder.set(k, [...(itemsByOrder.get(k) || []), `${it.quantity}× ${it.name}`]);
        }
        previousOrders = orders.map((o) => ({
            orderId: o.orderId,
            branchName: o.branchName || "SmartServe Flagship",
            createdAt: o.createdAt,
            total: o.total,
            items: itemsByOrder.get(o._id.toString()) || [],
        }));
    }
    // Suggest new popular dishes the customer hasn't tried yet
    const allPopular = await MenuItem_1.MenuItem.find({ available: true })
        .sort({ isPopular: -1 })
        .limit(12)
        .lean();
    const suggestedNewDishes = allPopular
        .filter((d) => !previouslyOrderedNames.has(d.name))
        .slice(0, 4)
        .map((d) => ({ itemId: d.itemId, name: d.name, price: d.price, prepTimeMinutes: d.prepTimeMinutes }));
    await (0, auditService_1.logAudit)({
        req,
        action: "STAFF_CLAIM_TABLE",
        entityType: "VISIT",
        entityId: visit.visitId,
        branchId: visit.branchId,
        actorName: staff.name,
        actorRole: staff.role,
        summary: `${staff.name} (${staff.staffCardId}) scanned ID & attended ${visit.tableId || visit.visitId}`,
    });
    (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    res.json({
        success: true,
        data: {
            visit,
            staff: { name: staff.name, role: staff.role, staffCardId: staff.staffCardId },
            customer,
            isReturning: Boolean(customer && customer.totalVisits > 1),
            previousOrders,
            suggestedNewDishes,
        },
    });
});
