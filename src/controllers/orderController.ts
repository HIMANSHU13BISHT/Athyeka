import { Request, Response } from "express";
import { z } from "zod";
import { Order, OrderStatus } from "../models/Order";
import { OrderItem } from "../models/OrderItem";
import { MenuItem } from "../models/MenuItem";
import { Table } from "../models/Table";
import { Visit } from "../models/Visit";
import { Customer } from "../models/Customer";
import { RestaurantSettings } from "../models/RestaurantSettings";
import { generateOrderId } from "../services/idGenerator";
import { createAndEmitNotification } from "../services/notificationService";
import { emitToAllStaff } from "../sockets";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createOrderSchema = z.object({
  tableId: z.string(),
  visitId: z.string().optional(),
  customerId: z.string().optional(),
  items: z
    .array(
      z.object({
        itemId: z.string(),
        quantity: z.number().int().min(1).max(50),
        notes: z.string().optional(),
      })
    )
    .min(1),
  discount: z.number().min(0).default(0),
  specialInstructions: z.string().optional(),
  isSimulated: z.boolean().default(false),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "PENDING",
    "CONFIRMED",
    "PREPARING",
    "READY",
    "SERVED",
    "COMPLETED",
    "CANCELLED",
  ]),
});

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createOrderSchema>;
  const table = await Table.findOne({ tableId: body.tableId });
  if (!table) throw new AppError("Table not found", 404);

  let visit = body.visitId
    ? await Visit.findOne({ visitId: body.visitId })
    : table.currentVisit
      ? await Visit.findById(table.currentVisit)
      : null;

  if (!visit) {
    throw new AppError(
      `No active visit found for table ${body.tableId}. Seat a customer first.`,
      400
    );
  }

  const customer = body.customerId
    ? await Customer.findOne({ customerId: body.customerId })
    : visit.customer
      ? await Customer.findById(visit.customer)
      : null;

  const settings = await RestaurantSettings.findOne({ key: "default" }).lean();
  const taxRate = (settings?.taxRatePercent ?? 8.5) / 100;

  const itemIds = body.items.map((i) => i.itemId);
  const menuItems = await MenuItem.find({ itemId: { $in: itemIds } }).lean();
  const menuMap = new Map(menuItems.map((m) => [m.itemId, m]));

  let subtotal = 0;
  let totalQty = 0;
  let maxPrep = 0;
  const orderItemsData = body.items.map((reqItem) => {
    const menuItem = menuMap.get(reqItem.itemId);
    if (!menuItem) throw new AppError(`Menu item ${reqItem.itemId} not found`, 404);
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

  const orderId = await generateOrderId();
  const now = new Date();

  const order = await Order.create({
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

  const createdItems = await OrderItem.insertMany(
    orderItemsData.map((d) => ({
      ...d,
      order: order._id,
      orderId: order.orderId,
    }))
  );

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

  emitToAllStaff("order:new", fullOrder);
  emitToAllStaff("visit:updated", visit);

  await createAndEmitNotification({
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

export const listOrders = asyncHandler(async (req: Request, res: Response) => {
  const status = req.query.status as string | undefined;
  const tableId = req.query.tableId as string | undefined;

  const filter: Record<string, unknown> = {};
  if (status) {
    filter.status = { $in: status.split(",") };
  }
  if (tableId) filter.tableId = tableId;

  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const orderIds = orders.map((o) => o._id);
  const items = await OrderItem.find({ order: { $in: orderIds } }).lean();
  const itemsByOrder = new Map<string, typeof items>();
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

export const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const idParam = String(req.params.id);
  const query = idParam.startsWith("ORD-") ? { orderId: idParam } : { _id: idParam };
  const order = await Order.findOne(query).lean();
  if (!order) throw new AppError("Order not found", 404);
  const items = await OrderItem.find({ order: order._id }).lean();
  res.json({ success: true, data: { ...order, items } });
});

export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.body as z.infer<typeof updateOrderStatusSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("ORD-") ? { orderId: idParam } : { _id: idParam };
  const order = await Order.findOne(query);
  if (!order) throw new AppError("Order not found", 404);

  const now = new Date();
  order.status = status as OrderStatus;
  if (status === "CONFIRMED") order.confirmedAt = now;
  if (status === "PREPARING") order.preparingAt = now;
  if (status === "READY") {
    order.readyAt = now;
    const startRef = order.preparingAt || order.confirmedAt || order.createdAt;
    order.prepDurationMinutes = Math.max(
      1,
      Math.round((now.getTime() - startRef.getTime()) / 60000)
    );
  }
  if (status === "SERVED") order.servedAt = now;
  if (status === "COMPLETED") order.completedAt = now;
  if (status === "CANCELLED") order.cancelledAt = now;

  await order.save();
  const items = await OrderItem.find({ order: order._id }).lean();
  const fullOrder = { ...order.toObject(), items };

  emitToAllStaff("order:updated", fullOrder);
  if (status === "READY") {
    await createAndEmitNotification({
      title: `Order Ready: ${order.orderId}`,
      message: `Table ${order.tableId} order is ready for pickup and serving!`,
      category: "ORDER_READY",
      severity: "success",
      targetRoles: ["WAITER", "RECEPTION"],
      isSimulated: order.isSimulated,
      payload: { orderId: order.orderId, tableId: order.tableId },
    });
  } else if (status === "CANCELLED") {
    await createAndEmitNotification({
      title: `Order Cancelled: ${order.orderId}`,
      message: `Table ${order.tableId} order was cancelled`,
      category: "ORDER_UPDATE",
      severity: "warning",
      targetRoles: ["KITCHEN", "WAITER"],
      payload: { orderId: order.orderId, tableId: order.tableId },
    });
  }

  emitToAllStaff("analytics:refresh", { reason: "order_status", orderId: order.orderId });
  res.json({ success: true, data: fullOrder });
});
