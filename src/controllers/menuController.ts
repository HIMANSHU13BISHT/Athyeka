import { Request, Response } from "express";
import { z } from "zod";
import { MenuCategory } from "../models/MenuCategory";
import { MenuItem } from "../models/MenuItem";
import { generateMenuItemId } from "../services/idGenerator";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createMenuItemSchema = z.object({
  name: z.string().min(2),
  description: z.string().default(""),
  imageUrl: z.string().optional(),
  categoryId: z.string(),
  price: z.number().positive(),
  available: z.boolean().default(true),
  prepTimeMinutes: z.number().int().min(1).default(15),
  ingredients: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  isVegetarian: z.boolean().default(false),
  isPopular: z.boolean().default(false),
});

export const updateMenuItemSchema = createMenuItemSchema.partial();

export const listCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await MenuCategory.find({ active: true }).sort({ displayOrder: 1 }).lean();
  res.json({ success: true, data: categories });
});

export const listMenuItems = asyncHandler(async (req: Request, res: Response) => {
  const category = req.query.category as string | undefined;
  const search = (req.query.search as string | undefined)?.trim();
  const availableOnly = req.query.available === "true";

  const filter: Record<string, unknown> = {};
  if (category && category !== "All") filter.categoryName = category;
  if (availableOnly) filter.available = true;
  if (search) {
    filter.$or = [
      { name: new RegExp(search, "i") },
      { itemId: new RegExp(search, "i") },
      { description: new RegExp(search, "i") },
    ];
  }

  const items = await MenuItem.find(filter).sort({ categoryName: 1, name: 1 }).lean();
  res.json({ success: true, data: items });
});

export const createMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createMenuItemSchema>;
  const category = await MenuCategory.findById(body.categoryId);
  if (!category) throw new AppError("Category not found", 404);

  const itemId = await generateMenuItemId();
  const item = await MenuItem.create({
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

export const updateMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof updateMenuItemSchema>;
  const idParam = String(req.params.id);
  const query = idParam.startsWith("ITM-") ? { itemId: idParam } : { _id: idParam };

  const updates: Record<string, unknown> = { ...body };
  if (body.categoryId) {
    const category = await MenuCategory.findById(body.categoryId);
    if (!category) throw new AppError("Category not found", 404);
    updates.category = category._id;
    updates.categoryName = category.name;
    delete updates.categoryId;
  }

  const item = await MenuItem.findOneAndUpdate(query, updates, { new: true });
  if (!item) throw new AppError("Menu item not found", 404);
  res.json({ success: true, data: item });
});

export const deleteMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const idParam = String(req.params.id);
  const query = idParam.startsWith("ITM-") ? { itemId: idParam } : { _id: idParam };
  const item = await MenuItem.findOneAndDelete(query);
  if (!item) throw new AppError("Menu item not found", 404);
  res.json({ success: true, message: "Menu item deleted" });
});
