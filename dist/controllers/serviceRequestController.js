"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateServiceRequest = exports.listServiceRequests = exports.createServiceRequest = exports.updateServiceRequestSchema = exports.createServiceRequestSchema = void 0;
const zod_1 = require("zod");
const ServiceRequest_1 = require("../models/ServiceRequest");
const Table_1 = require("../models/Table");
const Visit_1 = require("../models/Visit");
const Customer_1 = require("../models/Customer");
const idGenerator_1 = require("../services/idGenerator");
const notificationService_1 = require("../services/notificationService");
const sockets_1 = require("../sockets");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createServiceRequestSchema = zod_1.z.object({
    tableId: zod_1.z.string().min(1),
    customerId: zod_1.z.string().optional(),
    visitId: zod_1.z.string().optional(),
    gestureType: zod_1.z.enum(["WAVING", "RAISED_HAND", "THUMBS_UP", "MANUAL_CALL"]),
    confidence: zod_1.z.number().min(0).max(1).optional(),
    source: zod_1.z.enum(["AI_CAMERA", "DEMO", "MANUAL"]).default("MANUAL"),
    notes: zod_1.z.string().optional(),
});
exports.updateServiceRequestSchema = zod_1.z.object({
    status: zod_1.z.enum(["PENDING", "ACKNOWLEDGED", "IN_PROGRESS", "COMPLETED", "DISMISSED"]),
    notes: zod_1.z.string().optional(),
    tableId: zod_1.z.string().optional(),
});
exports.createServiceRequest = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const table = await Table_1.Table.findOne({ tableId: body.tableId });
    const visit = body.visitId
        ? await Visit_1.Visit.findOne({ visitId: body.visitId })
        : table?.currentVisit
            ? await Visit_1.Visit.findById(table.currentVisit)
            : null;
    const customer = body.customerId
        ? await Customer_1.Customer.findOne({ customerId: body.customerId })
        : visit?.customer
            ? await Customer_1.Customer.findById(visit.customer)
            : null;
    const requestId = await (0, idGenerator_1.generateRequestId)();
    const request = await ServiceRequest_1.ServiceRequest.create({
        requestId,
        table: table?._id || null,
        tableId: body.tableId,
        visit: visit?._id || null,
        visitId: visit?.visitId,
        customer: customer?._id || null,
        customerId: customer?.customerId || body.customerId,
        gestureType: body.gestureType,
        confidence: body.confidence ?? 0.92,
        source: body.source,
        status: "PENDING",
        detectedAt: new Date(),
        notes: body.notes,
    });
    (0, sockets_1.emitToAllStaff)("service-request:new", request);
    await (0, notificationService_1.createAndEmitNotification)({
        title: body.gestureType === "THUMBS_UP"
            ? `Positive Feedback — ${body.tableId}`
            : `Customer Needs Assistance — ${body.tableId}`,
        message: `Table ${body.tableId}${request.customerId ? ` (${request.customerId})` : ""} • Gesture: ${body.gestureType.replace("_", " ")}`,
        category: "SERVICE_REQUEST",
        severity: body.gestureType === "THUMBS_UP" ? "success" : "urgent",
        targetRoles: ["WAITER", "RECEPTION"],
        isSimulated: body.source === "DEMO",
        payload: {
            requestId: request.requestId,
            tableId: request.tableId,
            customerId: request.customerId,
            gestureType: request.gestureType,
        },
    });
    res.status(201).json({ success: true, data: request });
});
exports.listServiceRequests = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const status = req.query.status;
    const filter = {};
    if (status) {
        filter.status = { $in: status.split(",") };
    }
    const requests = await ServiceRequest_1.ServiceRequest.find(filter)
        .sort({ detectedAt: -1 })
        .limit(100)
        .lean();
    res.json({ success: true, data: requests });
});
exports.updateServiceRequest = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("REQ-") ? { requestId: idParam } : { _id: idParam };
    const request = await ServiceRequest_1.ServiceRequest.findOne(query);
    if (!request)
        throw new errorHandler_1.AppError("Service request not found", 404);
    const now = new Date();
    request.status = body.status;
    if (body.notes !== undefined)
        request.notes = body.notes;
    if (body.tableId) {
        const newTable = await Table_1.Table.findOne({ tableId: body.tableId });
        request.tableId = body.tableId;
        request.table = newTable?._id || null;
    }
    if (body.status === "ACKNOWLEDGED" && !request.acknowledgedAt) {
        request.acknowledgedAt = now;
        request.assignedStaff = req.user?.id || null;
        request.assignedStaffName = req.user?.name;
        request.responseTimeSeconds = Math.max(1, Math.round((now.getTime() - request.detectedAt.getTime()) / 1000));
    }
    if (body.status === "COMPLETED") {
        request.completedAt = now;
        if (!request.responseTimeSeconds) {
            request.responseTimeSeconds = Math.max(1, Math.round((now.getTime() - request.detectedAt.getTime()) / 1000));
        }
    }
    await request.save();
    (0, sockets_1.emitToAllStaff)("service-request:updated", request);
    (0, sockets_1.emitToAllStaff)("analytics:refresh", { reason: "service_request_updated" });
    res.json({ success: true, data: request });
});
