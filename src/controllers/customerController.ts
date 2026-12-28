import crypto from "crypto";
import { Request, Response } from "express";
import { z } from "zod";
import { Customer } from "../models/Customer";
import { CustomerBiometric } from "../models/CustomerBiometric";
import { Order } from "../models/Order";
import { OrderItem } from "../models/OrderItem";
import { Visit } from "../models/Visit";
import { generateCustomerId } from "../services/idGenerator";
import { encryptEmbedding } from "../services/biometricCrypto";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createCustomerSchema = z.object({
  name: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().email().optional().or(z.literal("")),
  notes: z.string().optional(),
  consentStatus: z.enum(["NOT_ASKED", "GRANTED", "REVOKED"]).optional(),
  dietaryPreferences: z.array(z.string()).optional(),
  isVip: z.boolean().optional(),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const consentSchema = z.object({
  consentStatus: z.enum(["GRANTED", "REVOKED"]),
  embedding: z.array(z.number()).optional(),
});

export const listCustomers = asyncHandler(async (req: Request, res: Response) => {
  const search = (req.query.search as string | undefined)?.trim();
  const consent = req.query.consent as string | undefined;

  const filter: Record<string, unknown> = {};
  if (search) {
    filter.$or = [
      { customerId: new RegExp(search, "i") },
      { name: new RegExp(search, "i") },
      { phone: new RegExp(search, "i") },
      { email: new RegExp(search, "i") },
    ];
  }
  if (consent && ["NOT_ASKED", "GRANTED", "REVOKED"].includes(consent)) {
    filter.consentStatus = consent;
  }

  const customers = await Customer.find(filter)
    .sort({ lastVisitDate: -1, createdAt: -1 })
    .limit(100)
    .lean();

  res.json({ success: true, data: customers });
});

export const createCustomer = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createCustomerSchema>;
  const customerId = await generateCustomerId();
  const qrCodeToken = `QR-${customerId}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  const customer = await Customer.create({
    customerId,
    name: body.name,
    phone: body.phone,
    email: body.email || undefined,
    notes: body.notes,
    consentStatus: body.consentStatus || "NOT_ASKED",
    consentUpdatedAt: body.consentStatus ? new Date() : undefined,
    dietaryPreferences: body.dietaryPreferences || [],
    isVip: body.isVip || false,
    qrCodeToken,
  });

  res.status(201).json({ success: true, data: customer });
});

export const getCustomerById = asyncHandler(async (req: Request, res: Response) => {
  const idParam = String(req.params.id);
  const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
  const customer = await Customer.findOne(query).lean();
  if (!customer) throw new AppError("Customer not found", 404);
  res.json({ success: true, data: customer });
});

export const updateCustomer = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof updateCustomerSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };

  const updates: Record<string, unknown> = { ...body };
  if (body.email === "") delete updates.email;
  if (body.consentStatus) {
    updates.consentUpdatedAt = new Date();
  }

  const customer = await Customer.findOneAndUpdate(query, updates, { new: true });
  if (!customer) throw new AppError("Customer not found", 404);

  if (body.consentStatus === "REVOKED") {
    await CustomerBiometric.updateMany(
      { customer: customer._id },
      { active: false, revokedAt: new Date() }
    );
    customer.biometricEnrolled = false;
    await customer.save();
  }

  res.json({ success: true, data: customer });
});

export const getCustomerHistory = asyncHandler(async (req: Request, res: Response) => {
  const idParam = String(req.params.id);
  const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
  const customer = await Customer.findOne(query).lean();
  if (!customer) throw new AppError("Customer not found", 404);

  const [visits, orders] = await Promise.all([
    Visit.find({ customer: customer._id }).sort({ arrivalTime: -1 }).limit(20).lean(),
    Order.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const orderIds = orders.map((o) => o._id);
  const orderItems = await OrderItem.find({ order: { $in: orderIds } }).lean();
  const itemsByOrder = new Map<string, typeof orderItems>();
  for (const item of orderItems) {
    const key = item.order.toString();
    itemsByOrder.set(key, [...(itemsByOrder.get(key) || []), item]);
  }

  const enrichedOrders = orders.map((o) => ({
    ...o,
    items: itemsByOrder.get(o._id.toString()) || [],
  }));

  res.json({
    success: true,
    data: {
      customer,
      visits,
      orders: enrichedOrders,
    },
  });
});

export const updateBiometricConsent = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof consentSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
  const customer = await Customer.findOne(query);
  if (!customer) throw new AppError("Customer not found", 404);

  customer.consentStatus = body.consentStatus;
  customer.consentUpdatedAt = new Date();

  if (body.consentStatus === "REVOKED") {
    await CustomerBiometric.deleteMany({ customer: customer._id });
    customer.biometricEnrolled = false;
    await customer.save();
    res.json({
      success: true,
      message: "Biometric consent revoked and encrypted template deleted.",
      data: customer,
    });
    return;
  }

  if (body.embedding && body.embedding.length > 0) {
    const encrypted = encryptEmbedding(body.embedding);
    await CustomerBiometric.findOneAndUpdate(
      { customer: customer._id },
      {
        customer: customer._id,
        customerId: customer.customerId,
        ...encrypted,
        consentTimestamp: new Date(),
        active: true,
        revokedAt: undefined,
      },
      { upsert: true, new: true }
    );
    customer.biometricEnrolled = true;
  }

  await customer.save();
  res.json({ success: true, data: customer });
});

export const deleteBiometricData = asyncHandler(async (req: Request, res: Response) => {
  const idParam = String(req.params.id);
  const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
  const customer = await Customer.findOne(query);
  if (!customer) throw new AppError("Customer not found", 404);

  await CustomerBiometric.deleteMany({ customer: customer._id });
  customer.biometricEnrolled = false;
  customer.consentStatus = "REVOKED";
  customer.consentUpdatedAt = new Date();
  await customer.save();

  res.json({
    success: true,
    message: "Biometric template permanently deleted",
    data: customer,
  });
});
