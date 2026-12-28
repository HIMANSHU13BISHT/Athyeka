"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateOrderStatus = exports.getOrderById = exports.listOrders = exports.createOrder = exports.updateOrderStatusSchema = exports.createOrderSchema = void 0;
const zod_1 = require("zod");
const Order_1 = require("../models/Order");
const OrderItem_1 = require("../models/OrderItem");
const MenuItem_1 = require("../models/MenuItem");
const Table_1 = require("../models/Table");
const Visit_1 = require("../models/Visit");
const Customer_1 = require("../models/Customer");
const RestaurantSettings_1 = require("../models/RestaurantSettings");
const idGenerator_1 = require("../services/idGenerator");
const notificationService_1 = require("../services/notificationService");
const sockets_1 = require("../sockets");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createOrderSchema = zod_1.z.object({
    tableId: zod_1.z.string(),
    visitId: zod_1.z.string().optional(),
    customerId: zod_1.z.string().optional(),
    items: zod_1.z
        .array(zod_1.z.object({
        itemId: zod_1.z.string(),
        quantity: zod_1.z.number().int().min(1).max(50),
        notes: zod_1.z.string().optional(),
    }))
        .min(1),
    discount: zod_1.z.number().min(0).default(0),
    specialInstructions: zod_1.z.string().optional(),
    isSimulated: zod_1.z.boolean().default(false),
});
exports.updateOrderStatusSchema = zod_1.z.object({
    status: zod_1.z.enum([
        "PENDING",
        "CONFIRMED",
        "PREPARING",
        "READY",
        "SERVED",
        "COMPLETED",
        "CANCELLED",
    ]),
});
exports.createOrder = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const table = await Table_1.Table.findOne({ tableId: body.tableId });
    if (!table)
        throw new errorHandler_1.AppError("Table not found", 404);
    let visit = body.visitId
        ? await Visit_1.Visit.findOne({ visitId: body.visitId })
        : table.currentVisit
            ? await Visit_1.Visit.findById(table.currentVisit)
            : null;
    if (!visit) {
        throw new errorHandler_1.AppError(`No active visit found for table ${body.tableId}. Seat a customer first.`, 400);
    }
    const customer = body.customerId
        ? await Customer_1.Customer.findOne({ customerId: body.customerId })
        : visit.customer
            ? await Customer_1.Customer.findById(visit.customer)
            : null;
    const settings = await RestaurantSettings_1.RestaurantSettings.findOne({ key: "default" }).lean();
    const taxRate = (settings?.taxRatePercent ?? 8.5) / 100;
    const itemIds = body.items.map((i) => i.itemId);
    const menuItems = await MenuItem_1.MenuItem.find({ itemId: { $in: itemIds } }).lean();
    const menuMap = new Map(menuItems.map((m) => [m.itemId, m]));
    let subtotal = 0;
    let totalQty = 0;
    let maxPrep = 0;
    const orderItemsData = body.items.map((reqItem) => {
        const menuItem = menuMap.get(reqItem.itemId);
        if (!menuItem)
            throw new errorHandler_1.AppError(`Menu item ${reqItem.itemId} not found`, 404);
        const lineTotal = Number((menuItem.price * reqItem.quantity).toFixed(2));
        subtotal += lineTotal;
        totalQty += reqItem.quantity;
        maxPrep = Math.max(maxPrep, menuItem.prepTimeMinutes || 10);
        return {
            menuItem: menuItem._id,
            itemId: menuItem.itemId,
            name: menuItem.name,
            categoryName: menuItem.categoryName,
            unitPrice: menuItem.price,
            quantity: reqItem.quantity,
            lineTotal,
            notes: reqItem.notes,
        };
    });
    const isLargeOrder = totalQty >= 4 || maxPrep >= 18;
    const estimatedPrepMinutes = isLargeOrder ? maxPrep + Math.min(12, totalQty * 2) : maxPrep;
    subtotal = Number(subtotal.toFixed(2));
    const discount = Math.min(body.discount || 0, subtotal);
    const taxable = Math.max(0, subtotal - discount);
    const tax = Number((taxable * taxRate).toFixed(2));
    const total = Number((taxable + tax).toFixed(2));
    const orderId = await (0, idGenerator_1.generateOrderId)();
    const now = new Date();
    const order = await Order_1.Order.create({
        orderId,
        customer: customer?._id || null,
        customerId: customer?.customerId,
        visit: visit._id,
        visitId: visit.visitId,
        table: table._id,
        tableId: table.tableId,
        status: "CONFIRMED",
        subtotal,
        discount,
        tax,
        total,
        specialInstructions: body.specialInstructions,
        createdBy: req.user?.id,
        confirmedAt: now,
        estimatedPrepMinutes,
        isLargeOrder,
        branchId: table.branchId || "BR-01",
        branchName: table.branchName || "SmartServe Flagship",
        isSimulated: body.isSimulated,
    });
    const createdItems = await OrderItem_1.OrderItem.insertMany(orderItemsData.map((d) => ({
        ...d,
        order: order._id,
        orderId: order.orderId,
    })));
    visit.status = "DINING";
    visit.totalBill = Number((visit.totalBill + total).toFixed(2));
    await visit.save();
    // Update customer favourite dishes
    if (customer) {
        const favs = new Set(customer.favouriteDishes || []);
        orderItemsData.slice(0, 2).forEach((i) => favs.add(i.name));
        customer.favouriteDishes = Array.from(favs).slice(0, 5);
        await customer.save();
    }
    const fullOrder = {
        ...order.toObject(),
        items: createdItems,
    };
    (0, sockets_1.emitToAllStaff)("order:new", fullOrder);
    (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    await (0, notificationService_1.createAndEmitNotification)({
        title: `New Order ${order.orderId}`,
        message: `Table ${table.tableId} • ${createdItems.length} item(s) • $${total.toFixed(2)}`,
        category: "ORDER_NEW",
        severity: "info",
        targetRoles: ["KITCHEN", "WAITER"],
        isSimulated: body.isSimulated,
        payload: { orderId: order.orderId, tableId: table.tableId, total },
    });
    res.status(201).json({
        success: true,
        data: fullOrder,
        largeOrderNotice: isLargeOrder
            ? `Large order (~${estimatedPrepMinutes} min prep). Suggest a quick starter or beverage first!`
            : null,
    });
});
exports.listOrders = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const status = req.query.status;
    const tableId = req.query.tableId;
    const filter = {};
    if (status) {
        filter.status = { $in: status.split(",") };
    }
    if (tableId)
        filter.tableId = tableId;
    const orders = await Order_1.Order.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    const orderIds = orders.map((o) => o._id);
    const items = await OrderItem_1.OrderItem.find({ order: { $in: orderIds } }).lean();
    const itemsByOrder = new Map();
    for (const item of items) {
        const key = item.order.toString();
        itemsByOrder.set(key, [...(itemsByOrder.get(key) || []), item]);
    }
    const data = orders.map((o) => ({
        ...o,
        items: itemsByOrder.get(o._id.toString()) || [],
    }));
    res.json({ success: true, data });
});
exports.getOrderById = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.startsWith("ORD-") ? { orderId: idParam } : { _id: idParam };
    const order = await Order_1.Order.findOne(query).lean();
    if (!order)
        throw new errorHandler_1.AppError("Order not found", 404);
    const items = await OrderItem_1.OrderItem.find({ order: order._id }).lean();
    res.json({ success: true, data: { ...order, items } });
});
exports.updateOrderStatus = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { status } = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("ORD-") ? { orderId: idParam } : { _id: idParam };
    const order = await Order_1.Order.findOne(query);
    if (!order)
        throw new errorHandler_1.AppError("Order not found", 404);
    const now = new Date();
    order.status = status;
    if (status === "CONFIRMED")
        order.confirmedAt = now;
    if (status === "PREPARING")
        order.preparingAt = now;
    if (status === "READY") {
        order.readyAt = now;
        const startRef = order.preparingAt || order.confirmedAt || order.createdAt;
        order.prepDurationMinutes = Math.max(1, Math.round((now.getTime() - startRef.getTime()) / 60000));
    }
    if (status === "SERVED")
        order.servedAt = now;
    if (status === "COMPLETED")
        order.completedAt = now;
    if (status === "CANCELLED")
        order.cancelledAt = now;
    await order.save();
    const items = await OrderItem_1.OrderItem.find({ order: order._id }).lean();
    const fullOrder = { ...order.toObject(), items };
    (0, sockets_1.emitToAllStaff)("order:updated", fullOrder);
    if (status === "READY") {
        await (0, notificationService_1.createAndEmitNotification)({
            title: `Order Ready: ${order.orderId}`,
            message: `Table ${order.tableId} order is ready for pickup and serving!`,
            category: "ORDER_READY",
            severity: "success",
            targetRoles: ["WAITER", "RECEPTION"],
            isSimulated: order.isSimulated,
            payload: { orderId: order.orderId, tableId: order.tableId },
        });
    }
    else if (status === "CANCELLED") {
        await (0, notificationService_1.createAndEmitNotification)({
            title: `Order Cancelled: ${order.orderId}`,
            message: `Table ${order.tableId} order was cancelled`,
            category: "ORDER_UPDATE",
            severity: "warning",
            targetRoles: ["KITCHEN", "WAITER"],
            payload: { orderId: order.orderId, tableId: order.tableId },
        });
    }
    (0, sockets_1.emitToAllStaff)("analytics:refresh", { reason: "order_status", orderId: order.orderId });
    res.json({ success: true, data: fullOrder });
});
