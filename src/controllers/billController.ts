import { Request, Response } from "express";
import { z } from "zod";
import { Bill } from "../models/Bill";
import { Visit } from "../models/Visit";
import { Order } from "../models/Order";
import { OrderItem } from "../models/OrderItem";
import { Table } from "../models/Table";
import { Customer } from "../models/Customer";
import { generateBillId } from "../services/idGenerator";
import { logAudit } from "../services/auditService";
import { emitToAllStaff } from "../sockets";
import { AppError, asyncHandler } from "../middleware/errorHandler";

async function attachLineItems<T extends { orders: string[] }>(bills: T[]) {
  const allOrderIds = Array.from(new Set(bills.flatMap((b) => b.orders || [])));
  const items = allOrderIds.length
    ? await OrderItem.find({ orderId: { $in: allOrderIds } }).lean()
    : [];
  const byOrder = new Map<string, typeof items>();
  for (const it of items) {
    byOrder.set(it.orderId, [...(byOrder.get(it.orderId) || []), it]);
  }
  return bills.map((b) => ({
    ...b,
    lineItems: (b.orders || []).flatMap((oid) =>
      (byOrder.get(oid) || []).map((it) => ({
        orderId: it.orderId,
        name: it.name,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      }))
    ),
  }));
}

export const generateBillSchema = z.object({
  visitId: z.string().min(1),
  discount: z.number().min(0).default(0),
  tip: z.number().min(0).default(0),
});

export const payBillSchema = z.object({
  paymentMethod: z.enum(["CASH", "CARD", "UPI"]),
  tip: z.number().min(0).optional(),
  discount: z.number().min(0).optional(),
  closeVisit: z.boolean().default(true),
});

export const listBills = asyncHandler(async (req: Request, res: Response) => {
  const status = req.query.status as string | undefined;
  const branchId = req.query.branchId as string | undefined;
  const filter: Record<string, unknown> = {};
  if (status) filter.paymentStatus = status;
  if (branchId && branchId !== "ALL") filter.branchId = branchId;

  const bills = await Bill.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const enriched = await attachLineItems(bills);
  res.json({ success: true, data: enriched });
});

export const generateBill = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof generateBillSchema>;
  const visit = await Visit.findOne({ visitId: body.visitId });
  if (!visit) throw new AppError("Visit not found", 404);

  const orders = await Order.find({ visit: visit._id, status: { $ne: "CANCELLED" } }).lean();
  if (orders.length === 0) {
    throw new AppError(
      `No menu orders placed for ${visit.tableId || visit.visitId} yet. Place a menu order first (sent to Kitchen KDS) before generating the bill.`,
      400
    );
  }

  const subtotal = Number(orders.reduce((s, o) => s + (o.subtotal || 0), 0).toFixed(2));
  const tax = Number(orders.reduce((s, o) => s + (o.tax || 0), 0).toFixed(2));
  const discount = Math.min(body.discount || 0, subtotal);
  const tip = body.tip || 0;
  const total = Number(Math.max(0, subtotal - discount + tax + tip).toFixed(2));
  const orderIds = orders.map((o) => o.orderId);

  const existing = await Bill.findOne({ visit: visit._id, paymentStatus: { $ne: "CANCELLED" } });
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
      emitToAllStaff("bill:updated", existing);
    }
    const [enriched] = await attachLineItems([existing.toObject()]);
    res.json({ success: true, data: enriched, existing: true });
    return;
  }

  const billId = await generateBillId();
  const bill = await Bill.create({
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

  await logAudit({
    req,
    action: "BILL_GENERATED",
    entityType: "BILL",
    entityId: bill.billId,
    branchId: bill.branchId,
    summary: `Generated bill ${bill.billId} for ${bill.tableId} (${orderIds.length} menu order(s)) — $${bill.total.toFixed(2)}`,
  });

  const [enriched] = await attachLineItems([bill.toObject()]);
  emitToAllStaff("bill:updated", enriched);
  res.status(201).json({ success: true, data: enriched });
});

export const payBill = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof payBillSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("BIL-") ? { billId: idParam } : { _id: idParam };
  const bill = await Bill.findOne(query);
  if (!bill) throw new AppError("Bill not found", 404);

  if (body.discount !== undefined) bill.discount = Math.min(body.discount, bill.subtotal);
  if (body.tip !== undefined) bill.tip = body.tip;
  bill.total = Number(
    Math.max(0, bill.subtotal - bill.discount + bill.tax + bill.tip).toFixed(2)
  );
  bill.paymentMethod = body.paymentMethod;
  bill.paymentStatus = "PAID";
  bill.paidAt = new Date();
  await bill.save();

  if (body.closeVisit) {
    const visit = await Visit.findById(bill.visit);
    if (visit && visit.status !== "CLOSED") {
      const now = new Date();
      visit.status = "CLOSED";
      visit.closedAt = now;
      visit.totalBill = bill.total;
      visit.durationMinutes = Math.max(
        1,
        Math.round((now.getTime() - visit.arrivalTime.getTime()) / 60000)
      );
      await visit.save();

      await Order.updateMany(
        { visit: visit._id, status: { $in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } },
        { status: "COMPLETED", completedAt: now }
      );

      if (visit.table) {
        const table = await Table.findById(visit.table);
        if (table) {
          table.status = "CLEANING";
          table.currentVisit = null;
          await table.save();
          emitToAllStaff("table:updated", { tableId: table.tableId, status: table.status });
        }
      }

      if (visit.customer) {
        const customer = await Customer.findById(visit.customer);
        if (customer) {
          customer.totalSpending = Number((customer.totalSpending + bill.total).toFixed(2));
          customer.lastVisitDate = now;
          customer.lastBranchId = bill.branchId;
          customer.lastBranchName = bill.branchName;
          await customer.save();
        }
      }

      emitToAllStaff("visit:updated", visit);
    }
  }

  await logAudit({
    req,
    action: "BILL_PAID",
    entityType: "BILL",
    entityId: bill.billId,
    branchId: bill.branchId,
    summary: `Bill ${bill.billId} paid via ${body.paymentMethod} — $${bill.total.toFixed(2)}`,
  });

  emitToAllStaff("bill:updated", bill);
  emitToAllStaff("analytics:refresh", { reason: "bill_paid", billId: bill.billId });
  res.json({ success: true, data: bill });
});
