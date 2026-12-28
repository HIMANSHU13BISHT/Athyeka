import { Request, Response } from "express";
import { z } from "zod";
import { Visit } from "../models/Visit";
import { Table } from "../models/Table";
import { Customer } from "../models/Customer";
import { Order } from "../models/Order";
import { OrderItem } from "../models/OrderItem";
import { MenuItem } from "../models/MenuItem";
import { User } from "../models/User";
import { generateVisitId } from "../services/idGenerator";
import { createAndEmitNotification } from "../services/notificationService";
import { logAudit } from "../services/auditService";
import { emitToAllStaff } from "../sockets";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createVisitSchema = z.object({
  customerId: z.string().optional(),
  guestName: z.string().trim().optional(),
  partySize: z.number().int().min(1).max(30).default(2),
  tableId: z.string().optional(),
  source: z.enum(["WALK_IN", "RESERVATION", "AI_CAMERA", "DEMO"]).default("WALK_IN"),
  notes: z.string().optional(),
});

export const updateVisitSchema = z.object({
  status: z
    .enum(["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT", "CLOSED", "CANCELLED"])
    .optional(),
  partySize: z.number().int().min(1).max(30).optional(),
  notes: z.string().optional(),
});

export const createVisit = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createVisitSchema>;
  const visitId = await generateVisitId();

  let customer = null;
  if (body.customerId) {
    customer = await Customer.findOne({ customerId: body.customerId });
  }

  let table = null;
  if (body.tableId) {
    table = await Table.findOne({ tableId: body.tableId });
    if (!table) throw new AppError("Table not found", 404);
    if (table.status === "OCCUPIED" && table.currentVisit) {
      throw new AppError(`Table ${body.tableId} is already occupied`, 409);
    }
  }

  const now = new Date();
  const visit = await Visit.create({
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
    emitToAllStaff("table:updated", { tableId: table.tableId, status: table.status, visit });
  }

  if (customer && table) {
    customer.totalVisits += 1;
    customer.lastVisitDate = now;
    await customer.save();
  }

  emitToAllStaff("visit:updated", visit);

  if (!table) {
    await createAndEmitNotification({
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

export const getActiveVisits = asyncHandler(async (_req: Request, res: Response) => {
  const visits = await Visit.find({
    status: { $in: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT"] },
  })
    .populate(
      "customer",
      "customerId name totalVisits totalSpending favouriteDishes lastVisitDate lastBranchName snapshotUrl isVip consentStatus"
    )
    .sort({ arrivalTime: -1 })
    .lean();

  // Enrich WAITING returning visits with recent orders so global popup shows history on any page
  const waitingCustomerIds = visits
    .filter((v) => v.status === "WAITING" && v.customer && typeof v.customer === "object")
    .map((v) => (v.customer as { _id: unknown })._id);

  const recentOrdersByCustomer = new Map<
    string,
    Array<{ orderId: string; branchName?: string; createdAt: Date; total: number; items: string[] }>
  >();

  if (waitingCustomerIds.length > 0) {
    const orders = await Order.find({ customer: { $in: waitingCustomerIds } })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();
    const orderIds = orders.map((o) => o._id);
    const items = await OrderItem.find({ order: { $in: orderIds } }).lean();
    const itemsByOrder = new Map<string, string[]>();
    for (const it of items) {
      const k = it.order.toString();
      itemsByOrder.set(k, [...(itemsByOrder.get(k) || []), `${it.quantity}× ${it.name}`]);
    }
    for (const o of orders) {
      if (!o.customer) continue;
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
    const cust = v.customer as { _id?: { toString(): string } } | null;
    const ck = cust && typeof cust === "object" && cust._id ? cust._id.toString() : "";
    return {
      ...v,
      previousOrders: ck ? recentOrdersByCustomer.get(ck) || [] : [],
    };
  });

  res.json({ success: true, data: enriched });
});

export const updateVisit = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof updateVisitSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("VIS-") ? { visitId: idParam } : { _id: idParam };
  const visit = await Visit.findOneAndUpdate(query, body, { new: true });
  if (!visit) throw new AppError("Visit not found", 404);

  emitToAllStaff("visit:updated", visit);
  res.json({ success: true, data: visit });
});

export const closeVisit = asyncHandler(async (req: Request, res: Response) => {
  const idParam = String(req.params.id);
  const query = idParam.startsWith("VIS-") ? { visitId: idParam } : { _id: idParam };
  const visit = await Visit.findOne(query);
  if (!visit) throw new AppError("Visit not found", 404);

  const now = new Date();
  const orders = await Order.find({ visit: visit._id, status: { $ne: "CANCELLED" } });
  const totalBill = orders.reduce((sum, o) => sum + (o.total || 0), 0);

  // Mark open orders completed
  await Order.updateMany(
    { visit: visit._id, status: { $in: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED"] } },
    { status: "COMPLETED", completedAt: now }
  );

  visit.status = "CLOSED";
  visit.closedAt = now;
  visit.totalBill = Number(totalBill.toFixed(2));
  visit.durationMinutes = Math.max(
    1,
    Math.round((now.getTime() - visit.arrivalTime.getTime()) / 60000)
  );
  await visit.save();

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
      customer.totalSpending = Number((customer.totalSpending + totalBill).toFixed(2));
      customer.lastVisitDate = now;
      await customer.save();
    }
  }

  emitToAllStaff("visit:updated", visit);
  emitToAllStaff("analytics:refresh", { reason: "visit_closed", visitId: visit.visitId });

  await logAudit({
    req,
    action: "VISIT_CLOSED",
    entityType: "VISIT",
    entityId: visit.visitId,
    branchId: visit.branchId,
    summary: `Closed visit ${visit.visitId} (${visit.tableId || "Walk-in"}) — $${visit.totalBill.toFixed(2)}`,
  });

  res.json({ success: true, data: visit });
});

export const claimVisitSchema = z.object({
  staffCardId: z.string().min(2),
});

export const claimVisitByCard = asyncHandler(async (req: Request, res: Response) => {
  const { staffCardId } = req.body as z.infer<typeof claimVisitSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("VIS-") ? { visitId: idParam } : { _id: idParam };
  const visit = await Visit.findOne(query);
  if (!visit) throw new AppError("Visit not found", 404);

  const staff = await User.findOne({
    staffCardId: staffCardId.trim().toUpperCase(),
    active: true,
  }).lean();
  if (!staff) {
    throw new AppError(`Staff ID card "${staffCardId}" not recognized`, 404);
  }

  visit.attendedById = staff.staffCardId;
  visit.attendedByName = staff.name;
  visit.claimedAt = new Date();
  await visit.save();

  const customer = visit.customer ? await Customer.findById(visit.customer).lean() : null;
  let previousOrders: Array<{
    orderId: string;
    branchName?: string;
    createdAt: Date;
    total: number;
    items: string[];
  }> = [];
  const previouslyOrderedNames = new Set<string>();

  if (customer) {
    const orders = await Order.find({ customer: customer._id })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean();
    const orderIds = orders.map((o) => o._id);
    const items = await OrderItem.find({ order: { $in: orderIds } }).lean();
    const itemsByOrder = new Map<string, string[]>();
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
  const allPopular = await MenuItem.find({ available: true })
    .sort({ isPopular: -1 })
    .limit(12)
    .lean();
  const suggestedNewDishes = allPopular
    .filter((d) => !previouslyOrderedNames.has(d.name))
    .slice(0, 4)
    .map((d) => ({ itemId: d.itemId, name: d.name, price: d.price, prepTimeMinutes: d.prepTimeMinutes }));

  await logAudit({
    req,
    action: "STAFF_CLAIM_TABLE",
    entityType: "VISIT",
    entityId: visit.visitId,
    branchId: visit.branchId,
    actorName: staff.name,
    actorRole: staff.role,
    summary: `${staff.name} (${staff.staffCardId}) scanned ID & attended ${visit.tableId || visit.visitId}`,
  });

  emitToAllStaff("visit:updated", visit);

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
