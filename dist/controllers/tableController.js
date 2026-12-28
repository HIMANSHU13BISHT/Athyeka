"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTable = exports.transferTable = exports.updateTableStatus = exports.assignTable = exports.listTables = exports.transferTableSchema = exports.updateTableStatusSchema = exports.assignTableSchema = exports.createTableSchema = void 0;
const zod_1 = require("zod");
const Table_1 = require("../models/Table");
const Visit_1 = require("../models/Visit");
const Customer_1 = require("../models/Customer");
const idGenerator_1 = require("../services/idGenerator");
const notificationService_1 = require("../services/notificationService");
const auditService_1 = require("../services/auditService");
const sockets_1 = require("../sockets");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createTableSchema = zod_1.z.object({
    tableId: zod_1.z.string().min(2).max(16),
    name: zod_1.z.string().min(2),
    capacity: zod_1.z.number().int().min(1).max(20),
    zone: zod_1.z.string().min(2),
    branchId: zod_1.z.string().default("BR-01"),
    branchName: zod_1.z.string().default("SmartServe Flagship"),
    shape: zod_1.z.enum(["square", "round", "rect"]).default("square"),
});
exports.assignTableSchema = zod_1.z.object({
    tableId: zod_1.z.string().min(1),
    visitId: zod_1.z.string().optional(),
    customerId: zod_1.z.string().optional(),
    guestName: zod_1.z.string().optional(),
    partySize: zod_1.z.number().int().min(1).max(30).default(2),
    source: zod_1.z.enum(["WALK_IN", "RESERVATION", "AI_CAMERA", "DEMO"]).default("WALK_IN"),
});
exports.updateTableStatusSchema = zod_1.z.object({
    status: zod_1.z.enum(["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"]),
});
exports.transferTableSchema = zod_1.z.object({
    fromTableId: zod_1.z.string(),
    toTableId: zod_1.z.string(),
});
exports.listTables = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const tables = await Table_1.Table.find()
        .populate({
        path: "currentVisit",
        select: "visitId customerId guestName partySize status arrivalTime seatedAt isReturning totalBill attendedByName attendedById branchName",
        populate: {
            path: "customer",
            select: "customerId name phone totalVisits totalSpending favouriteDishes lastVisitDate lastBranchName isVip",
        },
    })
        .populate({ path: "assignedWaiter", select: "name email staffCardId" })
        .sort({ zone: 1, tableId: 1 })
        .lean();
    res.json({ success: true, data: tables });
});
exports.assignTable = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const table = await Table_1.Table.findOne({ tableId: body.tableId });
    if (!table)
        throw new errorHandler_1.AppError("Table not found", 404);
    if (table.status === "OCCUPIED" && table.currentVisit) {
        throw new errorHandler_1.AppError(`Table ${table.tableId} is already occupied by an active visit`, 409);
    }
    let customer = null;
    if (body.customerId) {
        customer = await Customer_1.Customer.findOne({ customerId: body.customerId });
    }
    let visit = body.visitId
        ? await Visit_1.Visit.findOne({ visitId: body.visitId })
        : null;
    const now = new Date();
    if (visit) {
        const waitMinutes = Math.max(0, Math.round((now.getTime() - visit.arrivalTime.getTime()) / 60000));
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
    }
    else {
        const visitId = await (0, idGenerator_1.generateVisitId)();
        visit = await Visit_1.Visit.create({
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
    (0, sockets_1.emitToAllStaff)("table:updated", { tableId: table.tableId, status: table.status, visit });
    (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    (0, sockets_1.emitToAllStaff)("staff:table-popup", {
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
    await (0, notificationService_1.createAndEmitNotification)({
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
exports.updateTableStatus = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { status } = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("T-") ? { tableId: idParam } : { _id: idParam };
    const table = await Table_1.Table.findOne(query);
    if (!table)
        throw new errorHandler_1.AppError("Table not found", 404);
    if (status === "AVAILABLE" && table.currentVisit) {
        const activeVisit = await Visit_1.Visit.findById(table.currentVisit);
        if (activeVisit && !["CLOSED", "CANCELLED"].includes(activeVisit.status)) {
            throw new errorHandler_1.AppError(`Cannot mark ${table.tableId} AVAILABLE while visit ${activeVisit.visitId} is still active. Close the visit first.`, 409);
        }
        table.currentVisit = null;
    }
    table.status = status;
    if (status === "CLEANING" || status === "AVAILABLE") {
        table.currentVisit = null;
    }
    await table.save();
    (0, sockets_1.emitToAllStaff)("table:updated", { tableId: table.tableId, status: table.status });
    res.json({ success: true, data: table });
});
exports.transferTable = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { fromTableId, toTableId } = req.body;
    if (fromTableId === toTableId)
        throw new errorHandler_1.AppError("Source and target tables must differ", 400);
    const [fromTable, toTable] = await Promise.all([
        Table_1.Table.findOne({ tableId: fromTableId }),
        Table_1.Table.findOne({ tableId: toTableId }),
    ]);
    if (!fromTable || !toTable)
        throw new errorHandler_1.AppError("Table not found", 404);
    if (!fromTable.currentVisit)
        throw new errorHandler_1.AppError(`No active visit on ${fromTableId}`, 400);
    if (toTable.status === "OCCUPIED")
        throw new errorHandler_1.AppError(`Table ${toTableId} is occupied`, 409);
    const visit = await Visit_1.Visit.findById(fromTable.currentVisit);
    if (!visit)
        throw new errorHandler_1.AppError("Active visit record not found", 404);
    visit.table = toTable._id;
    visit.tableId = toTable.tableId;
    await visit.save();
    toTable.status = "OCCUPIED";
    toTable.currentVisit = visit._id;
    await toTable.save();
    fromTable.status = "CLEANING";
    fromTable.currentVisit = null;
    await fromTable.save();
    (0, sockets_1.emitToAllStaff)("table:updated", { tableId: fromTable.tableId, status: fromTable.status });
    (0, sockets_1.emitToAllStaff)("table:updated", { tableId: toTable.tableId, status: toTable.status, visit });
    (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    res.json({ success: true, data: { fromTable, toTable, visit } });
});
exports.createTable = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const normalizedId = body.tableId.trim().toUpperCase();
    const exists = await Table_1.Table.findOne({ tableId: normalizedId });
    if (exists)
        throw new errorHandler_1.AppError(`Table ${normalizedId} already exists`, 409);
    const count = await Table_1.Table.countDocuments();
    const table = await Table_1.Table.create({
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
    await (0, auditService_1.logAudit)({
        req,
        action: "TABLE_CREATED",
        entityType: "TABLE",
        entityId: table.tableId,
        branchId: table.branchId,
        summary: `Created table ${table.tableId} (${table.capacity} seats, ${table.zone})`,
    });
    (0, sockets_1.emitToAllStaff)("table:updated", { tableId: table.tableId, status: table.status });
    res.status(201).json({ success: true, data: table });
});
