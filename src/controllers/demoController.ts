import { Request, Response } from "express";
import { Customer } from "../models/Customer";
import { DetectionEvent } from "../models/DetectionEvent";
import { MenuItem } from "../models/MenuItem";
import { Order } from "../models/Order";
import { OrderItem } from "../models/OrderItem";
import { ServiceRequest } from "../models/ServiceRequest";
import { Table } from "../models/Table";
import { Visit } from "../models/Visit";
import { generateOrderId, generateRequestId, generateVisitId } from "../services/idGenerator";
import { createAndEmitNotification } from "../services/notificationService";
import { emitToAllStaff, emitToRoles } from "../sockets";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const simulateCustomerArrival = asyncHandler(async (req: Request, res: Response) => {
  const returning = req.body?.returning !== false;
  const trackingId = `TRK-${Math.floor(1000 + Math.random() * 9000)}`;

  const detection = await DetectionEvent.create({
    eventType: "PERSON_ENTRY",
    trackingId,
    cameraId: "CAM-ENTRANCE-01",
    cameraZone: "Main Entrance",
    confidence: 0.94,
    direction: "IN",
    isSimulated: true,
    detectedAt: new Date(),
  });

  emitToAllStaff("camera:event", detection);

  const customer = returning
    ? await Customer.findOne({ consentStatus: "GRANTED", totalVisits: { $gte: 2 } })
        .sort({ totalVisits: -1 })
        .lean()
    : null;

  const suggestedTable = await Table.findOne({ status: "AVAILABLE" }).sort({ tableId: 1 }).lean();

  // Also ensure a WAITING visit exists so the global popup appears on all screens until seated
  let waitingVisit = customer
    ? await Visit.findOne({
        customer: customer._id,
        status: { $in: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT"] },
      })
    : null;

  if (!waitingVisit) {
    const visitId = await generateVisitId();
    waitingVisit = await Visit.create({
      visitId,
      customer: customer?._id || null,
      customerId: customer?.customerId,
      guestName: customer?.name || `Guest ${trackingId}`,
      partySize: 2,
      status: "WAITING",
      source: "DEMO",
      isReturning: Boolean(customer),
      arrivalTime: new Date(),
    });
  }
  emitToAllStaff("visit:updated", waitingVisit);

  if (customer) {
    emitToRoles(["RECEPTION"], "customer:arrival", {
      customer,
      suggestedTable,
      confidence: 0.94,
      isReturning: true,
      isSimulated: true,
      trackingId,
      detectedAt: new Date().toISOString(),
    });

    await createAndEmitNotification({
      title: `Returning Customer Arrived (Demo): ${customer.name || customer.customerId}`,
      message: `${customer.customerId} • ${customer.totalVisits} visits • Fav: ${
        customer.favouriteDishes?.[0] || "Signature Pasta"
      } • Suggested: ${suggestedTable?.tableId || "Queue"}`,
      category: "RETURNING_CUSTOMER",
      severity: "success",
      targetRoles: ["RECEPTION"],
      isSimulated: true,
      payload: {
        customerId: customer.customerId,
        suggestedTableId: suggestedTable?.tableId,
        trackingId,
      },
    });
  } else {
    await createAndEmitNotification({
      title: "New Customer Arrived (Demo)",
      message: `Visitor ${trackingId} entered via Main Entrance • Suggested: ${
        suggestedTable?.tableId || "Queue"
      }`,
      category: "CUSTOMER_ARRIVAL",
      severity: "info",
      targetRoles: ["RECEPTION"],
      isSimulated: true,
      payload: { trackingId, suggestedTableId: suggestedTable?.tableId },
    });
  }

  emitToAllStaff("analytics:refresh", { reason: "demo_arrival" });

  res.status(201).json({
    success: true,
    data: { detection, customer, suggestedTable, trackingId },
  });
});

export const simulateFullOrderFlow = asyncHandler(async (req: Request, res: Response) => {
  const tableId = (req.body?.tableId as string) || "T-05";
  let table = await Table.findOne({ tableId });
  if (!table) {
    table = await Table.findOne({ status: "AVAILABLE" });
  }
  if (!table) throw new AppError("No tables available", 400);

  let visit = table.currentVisit ? await Visit.findById(table.currentVisit) : null;
  const customer = await Customer.findOne({ consentStatus: "GRANTED" }).sort({ totalVisits: -1 });

  if (!visit) {
    const visitId = await generateVisitId();
    visit = await Visit.create({
      visitId,
      customer: customer?._id || null,
      customerId: customer?.customerId,
      guestName: customer?.name || "Demo Guest",
      partySize: 2,
      table: table._id,
      tableId: table.tableId,
      status: "SEATED",
      source: "DEMO",
      isReturning: Boolean(customer),
      arrivalTime: new Date(),
      seatedAt: new Date(),
      waitTimeMinutes: 2,
    });
    table.status = "OCCUPIED";
    table.currentVisit = visit._id;
    await table.save();
    emitToAllStaff("table:updated", { tableId: table.tableId, status: table.status, visit });
  }

  const dishes = await MenuItem.find({ available: true }).limit(2).lean();
  if (!dishes.length) throw new AppError("No menu items seeded", 400);

  const subtotal = Number(dishes.reduce((sum, d) => sum + d.price, 0).toFixed(2));
  const tax = Number((subtotal * 0.085).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));
  const orderId = await generateOrderId();

  const order = await Order.create({
    orderId,
    customer: visit.customer,
    customerId: visit.customerId,
    visit: visit._id,
    visitId: visit.visitId,
    table: table._id,
    tableId: table.tableId,
    status: "CONFIRMED",
    subtotal,
    discount: 0,
    tax,
    total,
    specialInstructions: "Demo Order — Extra napkins please",
    confirmedAt: new Date(),
    isSimulated: true,
  });

  const items = await OrderItem.insertMany(
    dishes.map((d) => ({
      order: order._id,
      orderId: order.orderId,
      menuItem: d._id,
      itemId: d.itemId,
      name: d.name,
      categoryName: d.categoryName,
      unitPrice: d.price,
      quantity: 1,
      lineTotal: d.price,
    }))
  );

  const fullOrder = { ...order.toObject(), items };
  emitToAllStaff("order:new", fullOrder);
  await createAndEmitNotification({
    title: `New Demo Order: ${order.orderId}`,
    message: `Table ${table.tableId} • ${dishes.map((d) => d.name).join(", ")} • $${total.toFixed(2)}`,
    category: "ORDER_NEW",
    severity: "info",
    targetRoles: ["KITCHEN", "WAITER"],
    isSimulated: true,
    payload: { orderId: order.orderId, tableId: table.tableId },
  });

  res.status(201).json({ success: true, data: { table, visit, order: fullOrder } });
});

export const simulateGestureAlert = asyncHandler(async (req: Request, res: Response) => {
  const tableId = (req.body?.tableId as string) || "T-05";
  const gestureType = (req.body?.gestureType as "WAVING" | "RAISED_HAND" | "THUMBS_UP") || "WAVING";

  const table = await Table.findOne({ tableId });
  const visit = table?.currentVisit ? await Visit.findById(table.currentVisit) : null;
  const customerId = visit?.customerId || "CUS-1001";

  const event = await DetectionEvent.create({
    eventType: "GESTURE_DETECTED",
    cameraId: "CAM-FLOOR-01",
    cameraZone: table?.zone || "Main Hall",
    confidence: 0.91,
    gestureType,
    matchedCustomerId: customerId,
    isSimulated: true,
    metadata: { tableId },
    detectedAt: new Date(),
  });

  const requestId = await generateRequestId();
  const serviceRequest = await ServiceRequest.create({
    requestId,
    table: table?._id || null,
    tableId,
    visit: visit?._id || null,
    visitId: visit?.visitId,
    customerId,
    gestureType,
    confidence: 0.91,
    source: "DEMO",
    status: "PENDING",
    detectedAt: new Date(),
  });

  emitToAllStaff("camera:event", event);
  emitToAllStaff("service-request:new", serviceRequest);

  await createAndEmitNotification({
    title:
      gestureType === "THUMBS_UP"
        ? `Positive Feedback (Demo) — ${tableId}`
        : `CUSTOMER NEEDS ASSISTANCE (Demo) — ${tableId}`,
    message: `Table ${tableId} • ${customerId} • Detected Gesture: ${gestureType.replace("_", " ")}`,
    category: "SERVICE_REQUEST",
    severity: gestureType === "THUMBS_UP" ? "success" : "urgent",
    targetRoles: ["WAITER", "RECEPTION"],
    isSimulated: true,
    payload: {
      requestId: serviceRequest.requestId,
      tableId,
      customerId,
      gestureType,
    },
  });

  res.status(201).json({ success: true, data: { event, serviceRequest } });
});
