import { Request, Response } from "express";
import { z } from "zod";
import { Table } from "../models/Table";
import { Visit } from "../models/Visit";
import { Customer } from "../models/Customer";
import { generateVisitId } from "../services/idGenerator";
import { createAndEmitNotification } from "../services/notificationService";
import { logAudit } from "../services/auditService";
import { emitToAllStaff } from "../sockets";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createTableSchema = z.object({
  tableId: z.string().min(2).max(16),
  name: z.string().min(2),
  capacity: z.number().int().min(1).max(20),
  zone: z.string().min(2),
  branchId: z.string().default("BR-01"),
  branchName: z.string().default("SmartServe Flagship"),
  shape: z.enum(["square", "round", "rect"]).default("square"),
});

export const assignTableSchema = z.object({
  tableId: z.string().min(1),
  visitId: z.string().optional(),
  customerId: z.string().optional(),
  guestName: z.string().optional(),
  partySize: z.number().int().min(1).max(30).default(2),
  source: z.enum(["WALK_IN", "RESERVATION", "AI_CAMERA", "DEMO"]).default("WALK_IN"),
});

export const updateTableStatusSchema = z.object({
  status: z.enum(["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"]),
});

export const transferTableSchema = z.object({
  fromTableId: z.string(),
  toTableId: z.string(),
});

export const listTables = asyncHandler(async (_req: Request, res: Response) => {
  const tables = await Table.find()
    .populate({
      path: "currentVisit",
      select:
        "visitId customerId guestName partySize status arrivalTime seatedAt isReturning totalBill attendedByName attendedById branchName",
      populate: {
        path: "customer",
        select:
          "customerId name phone totalVisits totalSpending favouriteDishes lastVisitDate lastBranchName isVip",
      },
    })
    .populate({ path: "assignedWaiter", select: "name email staffCardId" })
    .sort({ zone: 1, tableId: 1 })
    .lean();

  res.json({ success: true, data: tables });
});

export const assignTable = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof assignTableSchema>;
  const table = await Table.findOne({ tableId: body.tableId });
  if (!table) throw new AppError("Table not found", 404);

  if (table.status === "OCCUPIED" && table.currentVisit) {
    throw new AppError(
      `Table ${table.tableId} is already occupied by an active visit`,
      409
    );
  }

  let customer = null;
  if (body.customerId) {
    customer = await Customer.findOne({ customerId: body.customerId });
  }

  let visit = body.visitId
    ? await Visit.findOne({ visitId: body.visitId })
    : null;

  const now = new Date();
  if (visit) {
    const waitMinutes = Math.max(
      0,
      Math.round((now.getTime() - visit.arrivalTime.getTime()) / 60000)
    );
    visit.table = table._id;
    visit.tableId = table.tableId;
    visit.status = "SEATED";
    visit.seatedAt = now;
    visit.waitTimeMinutes = waitMinutes;
    if (customer) {
      visit.customer = customer._id;
      visit.customerId = customer.customerId;
      visit.isReturning = customer.totalVisits >= 1;
    }
    await visit.save();
  } else {
    const visitId = await generateVisitId();
    visit = await Visit.create({
      visitId,
      customer: customer?._id || null,
      customerId: customer?.customerId,
      guestName: body.guestName || customer?.name || "Walk-in Guest",
      partySize: body.partySize,
      table: table._id,
      tableId: table.tableId,
      status: "SEATED",
      source: body.source,
      isReturning: (customer?.totalVisits || 0) >= 1,
      arrivalTime: now,
      seatedAt: now,
      waitTimeMinutes: 0,
    });
  }

  table.status = "OCCUPIED";
  table.currentVisit = visit._id;
  await table.save();

  if (customer) {
    customer.totalVisits += 1;
    customer.lastVisitDate = now;
    await customer.save();
  }

  emitToAllStaff("table:updated", { tableId: table.tableId, status: table.status, visit });
  emitToAllStaff("visit:updated", visit);
  emitToAllStaff("staff:table-popup", {
    tableId: table.tableId,
    visitId: visit.visitId,
    customerId: visit.customerId,
    guestName: visit.guestName,
    snapshotUrl: customer?.snapshotUrl,
    isReturning: visit.isReturning,
    totalVisits: customer?.totalVisits || 1,
    lastBranchName: customer?.lastBranchName || table.branchName || "SmartServe Flagship",
    lastVisitDate: customer?.lastVisitDate,
    favouriteDishes: customer?.favouriteDishes || [],
    seatedAt: now.toISOString(),
  });

  await createAndEmitNotification({
    title: `Table ${table.tableId} Assigned`,
    message: `${visit.guestName || visit.customerId || "Guest"} (party of ${visit.partySize}) seated at ${table.tableId}`,
    category: "TABLE_ASSIGNED",
    severity: "info",
    targetRoles: ["RECEPTION", "WAITER"],
    isSimulated: body.source === "DEMO",
    payload: { tableId: table.tableId, visitId: visit.visitId, customerId: visit.customerId },
  });

  res.status(200).json({ success: true, data: { table, visit } });
});

export const updateTableStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.body as z.infer<typeof updateTableStatusSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("T-") ? { tableId: idParam } : { _id: idParam };
  const table = await Table.findOne(query);
  if (!table) throw new AppError("Table not found", 404);

  if (status === "AVAILABLE" && table.currentVisit) {
    const activeVisit = await Visit.findById(table.currentVisit);
    if (activeVisit && !["CLOSED", "CANCELLED"].includes(activeVisit.status)) {
      throw new AppError(
        `Cannot mark ${table.tableId} AVAILABLE while visit ${activeVisit.visitId} is still active. Close the visit first.`,
        409
      );
    }
    table.currentVisit = null;
  }

  table.status = status;
  if (status === "CLEANING" || status === "AVAILABLE") {
    table.currentVisit = null;
  }
  await table.save();

  emitToAllStaff("table:updated", { tableId: table.tableId, status: table.status });
  res.json({ success: true, data: table });
});

export const transferTable = asyncHandler(async (req: Request, res: Response) => {
  const { fromTableId, toTableId } = req.body as z.infer<typeof transferTableSchema>;
  if (fromTableId === toTableId) throw new AppError("Source and target tables must differ", 400);

  const [fromTable, toTable] = await Promise.all([
    Table.findOne({ tableId: fromTableId }),
    Table.findOne({ tableId: toTableId }),
  ]);

  if (!fromTable || !toTable) throw new AppError("Table not found", 404);
  if (!fromTable.currentVisit) throw new AppError(`No active visit on ${fromTableId}`, 400);
  if (toTable.status === "OCCUPIED") throw new AppError(`Table ${toTableId} is occupied`, 409);

  const visit = await Visit.findById(fromTable.currentVisit);
  if (!visit) throw new AppError("Active visit record not found", 404);

  visit.table = toTable._id;
  visit.tableId = toTable.tableId;
  await visit.save();

  toTable.status = "OCCUPIED";
  toTable.currentVisit = visit._id;
  await toTable.save();

  fromTable.status = "CLEANING";
  fromTable.currentVisit = null;
  await fromTable.save();

  emitToAllStaff("table:updated", { tableId: fromTable.tableId, status: fromTable.status });
  emitToAllStaff("table:updated", { tableId: toTable.tableId, status: toTable.status, visit });
  emitToAllStaff("visit:updated", visit);

  res.json({ success: true, data: { fromTable, toTable, visit } });
});

export const createTable = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createTableSchema>;
  const normalizedId = body.tableId.trim().toUpperCase();
  const exists = await Table.findOne({ tableId: normalizedId });
  if (exists) throw new AppError(`Table ${normalizedId} already exists`, 409);

  const count = await Table.countDocuments();
  const table = await Table.create({
    tableId: normalizedId,
    name: body.name,
    capacity: body.capacity,
    zone: body.zone,
    branchId: body.branchId,
    branchName: body.branchName,
    shape: body.shape,
    status: "AVAILABLE",
    floorPosition: { x: 80 + (count % 5) * 150, y: 80 + Math.floor(count / 5) * 120 },
  });

  await logAudit({
    req,
    action: "TABLE_CREATED",
    entityType: "TABLE",
    entityId: table.tableId,
    branchId: table.branchId,
    summary: `Created table ${table.tableId} (${table.capacity} seats, ${table.zone})`,
  });

  emitToAllStaff("table:updated", { tableId: table.tableId, status: table.status });
  res.status(201).json({ success: true, data: table });
});
