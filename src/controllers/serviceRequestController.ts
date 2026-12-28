import { Request, Response } from "express";
import { z } from "zod";
import { ServiceRequest } from "../models/ServiceRequest";
import { Table } from "../models/Table";
import { Visit } from "../models/Visit";
import { Customer } from "../models/Customer";
import { generateRequestId } from "../services/idGenerator";
import { createAndEmitNotification } from "../services/notificationService";
import { emitToAllStaff } from "../sockets";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createServiceRequestSchema = z.object({
  tableId: z.string().min(1),
  customerId: z.string().optional(),
  visitId: z.string().optional(),
  gestureType: z.enum(["WAVING", "RAISED_HAND", "THUMBS_UP", "MANUAL_CALL"]),
  confidence: z.number().min(0).max(1).optional(),
  source: z.enum(["AI_CAMERA", "DEMO", "MANUAL"]).default("MANUAL"),
  notes: z.string().optional(),
});

export const updateServiceRequestSchema = z.object({
  status: z.enum(["PENDING", "ACKNOWLEDGED", "IN_PROGRESS", "COMPLETED", "DISMISSED"]),
  notes: z.string().optional(),
  tableId: z.string().optional(),
});

export const createServiceRequest = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createServiceRequestSchema>;
  const table = await Table.findOne({ tableId: body.tableId });
  const visit = body.visitId
    ? await Visit.findOne({ visitId: body.visitId })
    : table?.currentVisit
      ? await Visit.findById(table.currentVisit)
      : null;
  const customer = body.customerId
    ? await Customer.findOne({ customerId: body.customerId })
    : visit?.customer
      ? await Customer.findById(visit.customer)
      : null;

  const requestId = await generateRequestId();
  const request = await ServiceRequest.create({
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

  emitToAllStaff("service-request:new", request);

  await createAndEmitNotification({
    title:
      body.gestureType === "THUMBS_UP"
        ? `Positive Feedback — ${body.tableId}`
        : `Customer Needs Assistance — ${body.tableId}`,
    message: `Table ${body.tableId}${
      request.customerId ? ` (${request.customerId})` : ""
    } • Gesture: ${body.gestureType.replace("_", " ")}`,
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

export const listServiceRequests = asyncHandler(async (req: Request, res: Response) => {
  const status = req.query.status as string | undefined;
  const filter: Record<string, unknown> = {};
  if (status) {
    filter.status = { $in: status.split(",") };
  }
  const requests = await ServiceRequest.find(filter)
    .sort({ detectedAt: -1 })
    .limit(100)
    .lean();

  res.json({ success: true, data: requests });
});

export const updateServiceRequest = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof updateServiceRequestSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("REQ-") ? { requestId: idParam } : { _id: idParam };
  const request = await ServiceRequest.findOne(query);
  if (!request) throw new AppError("Service request not found", 404);

  const now = new Date();
  request.status = body.status;
  if (body.notes !== undefined) request.notes = body.notes;
  if (body.tableId) {
    const newTable = await Table.findOne({ tableId: body.tableId });
    request.tableId = body.tableId;
    request.table = newTable?._id || null;
  }

  if (body.status === "ACKNOWLEDGED" && !request.acknowledgedAt) {
    request.acknowledgedAt = now;
    request.assignedStaff = (req.user?.id as never) || null;
    request.assignedStaffName = req.user?.name;
    request.responseTimeSeconds = Math.max(
      1,
      Math.round((now.getTime() - request.detectedAt.getTime()) / 1000)
    );
  }
  if (body.status === "COMPLETED") {
    request.completedAt = now;
    if (!request.responseTimeSeconds) {
      request.responseTimeSeconds = Math.max(
        1,
        Math.round((now.getTime() - request.detectedAt.getTime()) / 1000)
      );
    }
  }

  await request.save();
  emitToAllStaff("service-request:updated", request);
  emitToAllStaff("analytics:refresh", { reason: "service_request_updated" });

  res.json({ success: true, data: request });
});
