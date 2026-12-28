"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.simulateGestureAlert = exports.simulateFullOrderFlow = exports.simulateCustomerArrival = void 0;
const Customer_1 = require("../models/Customer");
const DetectionEvent_1 = require("../models/DetectionEvent");
const MenuItem_1 = require("../models/MenuItem");
const Order_1 = require("../models/Order");
const OrderItem_1 = require("../models/OrderItem");
const ServiceRequest_1 = require("../models/ServiceRequest");
const Table_1 = require("../models/Table");
const Visit_1 = require("../models/Visit");
const idGenerator_1 = require("../services/idGenerator");
const notificationService_1 = require("../services/notificationService");
const sockets_1 = require("../sockets");
const errorHandler_1 = require("../middleware/errorHandler");
exports.simulateCustomerArrival = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const returning = req.body?.returning !== false;
    const trackingId = `TRK-${Math.floor(1000 + Math.random() * 9000)}`;
    const detection = await DetectionEvent_1.DetectionEvent.create({
        eventType: "PERSON_ENTRY",
        trackingId,
        cameraId: "CAM-ENTRANCE-01",
        cameraZone: "Main Entrance",
        confidence: 0.94,
        direction: "IN",
        isSimulated: true,
        detectedAt: new Date(),
    });
    (0, sockets_1.emitToAllStaff)("camera:event", detection);
    const customer = returning
        ? await Customer_1.Customer.findOne({ consentStatus: "GRANTED", totalVisits: { $gte: 2 } })
            .sort({ totalVisits: -1 })
            .lean()
        : null;
    const suggestedTable = await Table_1.Table.findOne({ status: "AVAILABLE" }).sort({ tableId: 1 }).lean();
    // Also ensure a WAITING visit exists so the global popup appears on all screens until seated
    let waitingVisit = customer
        ? await Visit_1.Visit.findOne({
            customer: customer._id,
            status: { $in: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT"] },
        })
        : null;
    if (!waitingVisit) {
        const visitId = await (0, idGenerator_1.generateVisitId)();
        waitingVisit = await Visit_1.Visit.create({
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
    (0, sockets_1.emitToAllStaff)("visit:updated", waitingVisit);
    if (customer) {
        (0, sockets_1.emitToRoles)(["RECEPTION"], "customer:arrival", {
            customer,
            suggestedTable,
            confidence: 0.94,
            isReturning: true,
            isSimulated: true,
            trackingId,
            detectedAt: new Date().toISOString(),
        });
        await (0, notificationService_1.createAndEmitNotification)({
            title: `Returning Customer Arrived (Demo): ${customer.name || customer.customerId}`,
            message: `${customer.customerId} • ${customer.totalVisits} visits • Fav: ${customer.favouriteDishes?.[0] || "Signature Pasta"} • Suggested: ${suggestedTable?.tableId || "Queue"}`,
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
    }
    else {
        await (0, notificationService_1.createAndEmitNotification)({
            title: "New Customer Arrived (Demo)",
            message: `Visitor ${trackingId} entered via Main Entrance • Suggested: ${suggestedTable?.tableId || "Queue"}`,
            category: "CUSTOMER_ARRIVAL",
            severity: "info",
            targetRoles: ["RECEPTION"],
            isSimulated: true,
            payload: { trackingId, suggestedTableId: suggestedTable?.tableId },
        });
    }
    (0, sockets_1.emitToAllStaff)("analytics:refresh", { reason: "demo_arrival" });
    res.status(201).json({
        success: true,
        data: { detection, customer, suggestedTable, trackingId },
    });
});
exports.simulateFullOrderFlow = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const tableId = req.body?.tableId || "T-05";
    let table = await Table_1.Table.findOne({ tableId });
    if (!table) {
        table = await Table_1.Table.findOne({ status: "AVAILABLE" });
    }
    if (!table)
        throw new errorHandler_1.AppError("No tables available", 400);
    let visit = table.currentVisit ? await Visit_1.Visit.findById(table.currentVisit) : null;
    const customer = await Customer_1.Customer.findOne({ consentStatus: "GRANTED" }).sort({ totalVisits: -1 });
    if (!visit) {
        const visitId = await (0, idGenerator_1.generateVisitId)();
        visit = await Visit_1.Visit.create({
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
        (0, sockets_1.emitToAllStaff)("table:updated", { tableId: table.tableId, status: table.status, visit });
    }
    const dishes = await MenuItem_1.MenuItem.find({ available: true }).limit(2).lean();
    if (!dishes.length)
        throw new errorHandler_1.AppError("No menu items seeded", 400);
    const subtotal = Number(dishes.reduce((sum, d) => sum + d.price, 0).toFixed(2));
    const tax = Number((subtotal * 0.085).toFixed(2));
    const total = Number((subtotal + tax).toFixed(2));
    const orderId = await (0, idGenerator_1.generateOrderId)();
    const order = await Order_1.Order.create({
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
    const items = await OrderItem_1.OrderItem.insertMany(dishes.map((d) => ({
        order: order._id,
        orderId: order.orderId,
        menuItem: d._id,
        itemId: d.itemId,
        name: d.name,
        categoryName: d.categoryName,
        unitPrice: d.price,
        quantity: 1,
        lineTotal: d.price,
    })));
    const fullOrder = { ...order.toObject(), items };
    (0, sockets_1.emitToAllStaff)("order:new", fullOrder);
    await (0, notificationService_1.createAndEmitNotification)({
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
exports.simulateGestureAlert = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const tableId = req.body?.tableId || "T-05";
    const gestureType = req.body?.gestureType || "WAVING";
    const table = await Table_1.Table.findOne({ tableId });
    const visit = table?.currentVisit ? await Visit_1.Visit.findById(table.currentVisit) : null;
    const customerId = visit?.customerId || "CUS-1001";
    const event = await DetectionEvent_1.DetectionEvent.create({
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
    const requestId = await (0, idGenerator_1.generateRequestId)();
    const serviceRequest = await ServiceRequest_1.ServiceRequest.create({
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
    (0, sockets_1.emitToAllStaff)("camera:event", event);
    (0, sockets_1.emitToAllStaff)("service-request:new", serviceRequest);
    await (0, notificationService_1.createAndEmitNotification)({
        title: gestureType === "THUMBS_UP"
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
