"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteMenuItem = exports.updateMenuItem = exports.createMenuItem = exports.listMenuItems = exports.listCategories = exports.updateMenuItemSchema = exports.createMenuItemSchema = void 0;
const zod_1 = require("zod");
const MenuCategory_1 = require("../models/MenuCategory");
const MenuItem_1 = require("../models/MenuItem");
const idGenerator_1 = require("../services/idGenerator");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createMenuItemSchema = zod_1.z.object({
    name: zod_1.z.string().min(2),
    description: zod_1.z.string().default(""),
    imageUrl: zod_1.z.string().optional(),
    categoryId: zod_1.z.string(),
    price: zod_1.z.number().positive(),
    available: zod_1.z.boolean().default(true),
    prepTimeMinutes: zod_1.z.number().int().min(1).default(15),
    ingredients: zod_1.z.array(zod_1.z.string()).default([]),
    tags: zod_1.z.array(zod_1.z.string()).default([]),
    isVegetarian: zod_1.z.boolean().default(false),
    isPopular: zod_1.z.boolean().default(false),
});
exports.updateMenuItemSchema = exports.createMenuItemSchema.partial();
exports.listCategories = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const categories = await MenuCategory_1.MenuCategory.find({ active: true }).sort({ displayOrder: 1 }).lean();
    res.json({ success: true, data: categories });
});
exports.listMenuItems = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const category = req.query.category;
    const search = req.query.search?.trim();
    const availableOnly = req.query.available === "true";
    const filter = {};
    if (category && category !== "All")
        filter.categoryName = category;
    if (availableOnly)
        filter.available = true;
    if (search) {
        filter.$or = [
            { name: new RegExp(search, "i") },
            { itemId: new RegExp(search, "i") },
            { description: new RegExp(search, "i") },
        ];
    }
    const items = await MenuItem_1.MenuItem.find(filter).sort({ categoryName: 1, name: 1 }).lean();
    res.json({ success: true, data: items });
});
exports.createMenuItem = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const category = await MenuCategory_1.MenuCategory.findById(body.categoryId);
    if (!category)
        throw new errorHandler_1.AppError("Category not found", 404);
    const itemId = await (0, idGenerator_1.generateMenuItemId)();
    const item = await MenuItem_1.MenuItem.create({
        itemId,
        name: body.name,
        description: body.description,
        imageUrl: body.imageUrl,
        category: category._id,
        categoryName: category.name,
        price: body.price,
        available: body.available,
        prepTimeMinutes: body.prepTimeMinutes,
        ingredients: body.ingredients,
        tags: body.tags,
        isVegetarian: body.isVegetarian,
        isPopular: body.isPopular,
    });
    res.status(201).json({ success: true, data: item });
});
exports.updateMenuItem = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const idParam = String(req.params.id);
    const query = idParam.startsWith("ITM-") ? { itemId: idParam } : { _id: idParam };
    const updates = { ...body };
    if (body.categoryId) {
        const category = await MenuCategory_1.MenuCategory.findById(body.categoryId);
        if (!category)
            throw new errorHandler_1.AppError("Category not found", 404);
        updates.category = category._id;
        updates.categoryName = category.name;
        delete updates.categoryId;
    }
    const item = await MenuItem_1.MenuItem.findOneAndUpdate(query, updates, { new: true });
    if (!item)
        throw new errorHandler_1.AppError("Menu item not found", 404);
    res.json({ success: true, data: item });
});
exports.deleteMenuItem = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.startsWith("ITM-") ? { itemId: idParam } : { _id: idParam };
    const item = await MenuItem_1.MenuItem.findOneAndDelete(query);
    if (!item)
        throw new errorHandler_1.AppError("Menu item not found", 404);
    res.json({ success: true, message: "Menu item deleted" });
});
