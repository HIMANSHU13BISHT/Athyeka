"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteBiometricData = exports.updateBiometricConsent = exports.getCustomerHistory = exports.updateCustomer = exports.getCustomerById = exports.createCustomer = exports.listCustomers = exports.consentSchema = exports.updateCustomerSchema = exports.createCustomerSchema = void 0;
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const Customer_1 = require("../models/Customer");
const CustomerBiometric_1 = require("../models/CustomerBiometric");
const Order_1 = require("../models/Order");
const OrderItem_1 = require("../models/OrderItem");
const Visit_1 = require("../models/Visit");
const idGenerator_1 = require("../services/idGenerator");
const biometricCrypto_1 = require("../services/biometricCrypto");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createCustomerSchema = zod_1.z.object({
    name: zod_1.z.string().trim().optional(),
    phone: zod_1.z.string().trim().optional(),
    email: zod_1.z.string().email().optional().or(zod_1.z.literal("")),
    notes: zod_1.z.string().optional(),
    consentStatus: zod_1.z.enum(["NOT_ASKED", "GRANTED", "REVOKED"]).optional(),
    dietaryPreferences: zod_1.z.array(zod_1.z.string()).optional(),
    isVip: zod_1.z.boolean().optional(),
});
exports.updateCustomerSchema = exports.createCustomerSchema.partial();
exports.consentSchema = zod_1.z.object({
    consentStatus: zod_1.z.enum(["GRANTED", "REVOKED"]),
    embedding: zod_1.z.array(zod_1.z.number()).optional(),
});
exports.listCustomers = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const search = req.query.search?.trim();
    const consent = req.query.consent;
    const filter = {};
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
    const customers = await Customer_1.Customer.find(filter)
        .sort({ lastVisitDate: -1, createdAt: -1 })
        .limit(100)
        .lean();
    res.json({ success: true, data: customers });
});
exports.createCustomer = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const customerId = await (0, idGenerator_1.generateCustomerId)();
    const qrCodeToken = `QR-${customerId}-${crypto_1.default.randomBytes(4).toString("hex").toUpperCase()}`;
    const customer = await Customer_1.Customer.create({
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
exports.getCustomerById = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
    const customer = await Customer_1.Customer.findOne(query).lean();
    if (!customer)
        throw new errorHandler_1.AppError("Customer not found", 404);
    res.json({ success: true, data: customer });
});
exports.updateCustomer = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
    const updates = { ...body };
    if (body.email === "")
        delete updates.email;
    if (body.consentStatus) {
        updates.consentUpdatedAt = new Date();
    }
    const customer = await Customer_1.Customer.findOneAndUpdate(query, updates, { new: true });
    if (!customer)
        throw new errorHandler_1.AppError("Customer not found", 404);
    if (body.consentStatus === "REVOKED") {
        await CustomerBiometric_1.CustomerBiometric.updateMany({ customer: customer._id }, { active: false, revokedAt: new Date() });
        customer.biometricEnrolled = false;
        await customer.save();
    }
    res.json({ success: true, data: customer });
});
exports.getCustomerHistory = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
    const customer = await Customer_1.Customer.findOne(query).lean();
    if (!customer)
        throw new errorHandler_1.AppError("Customer not found", 404);
    const [visits, orders] = await Promise.all([
        Visit_1.Visit.find({ customer: customer._id }).sort({ arrivalTime: -1 }).limit(20).lean(),
        Order_1.Order.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(30).lean(),
    ]);
    const orderIds = orders.map((o) => o._id);
    const orderItems = await OrderItem_1.OrderItem.find({ order: { $in: orderIds } }).lean();
    const itemsByOrder = new Map();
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
exports.updateBiometricConsent = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
    const customer = await Customer_1.Customer.findOne(query);
    if (!customer)
        throw new errorHandler_1.AppError("Customer not found", 404);
    customer.consentStatus = body.consentStatus;
    customer.consentUpdatedAt = new Date();
    if (body.consentStatus === "REVOKED") {
        await CustomerBiometric_1.CustomerBiometric.deleteMany({ customer: customer._id });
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
        const encrypted = (0, biometricCrypto_1.encryptEmbedding)(body.embedding);
        await CustomerBiometric_1.CustomerBiometric.findOneAndUpdate({ customer: customer._id }, {
            customer: customer._id,
            customerId: customer.customerId,
            ...encrypted,
            consentTimestamp: new Date(),
            active: true,
            revokedAt: undefined,
        }, { upsert: true, new: true });
        customer.biometricEnrolled = true;
    }
    await customer.save();
    res.json({ success: true, data: customer });
});
exports.deleteBiometricData = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.startsWith("CUS-") ? { customerId: idParam } : { _id: idParam };
    const customer = await Customer_1.Customer.findOne(query);
    if (!customer)
        throw new errorHandler_1.AppError("Customer not found", 404);
    await CustomerBiometric_1.CustomerBiometric.deleteMany({ customer: customer._id });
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
