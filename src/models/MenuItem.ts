import mongoose, { Schema, Document, Types } from "mongoose";

export interface IMenuItem extends Document {
  itemId: string; // ITM-101
  name: string;
  description: string;
  imageUrl?: string;
  category: Types.ObjectId;
  categoryName: string;
  price: number;
  available: boolean;
  prepTimeMinutes: number;
  ingredients: string[];
  tags: string[];
  isVegetarian: boolean;
  isPopular: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const MenuItemSchema = new Schema<IMenuItem>(
  {
    itemId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    imageUrl: { type: String },
    category: { type: Schema.Types.ObjectId, ref: "MenuCategory", required: true, index: true },
    categoryName: { type: String, required: true, index: true },
    price: { type: Number, required: true, min: 0 },
    available: { type: Boolean, default: true, index: true },
    prepTimeMinutes: { type: Number, default: 15, min: 1 },
    ingredients: [{ type: String }],
    tags: [{ type: String }],
    isVegetarian: { type: Boolean, default: false },
    isPopular: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const MenuItem = mongoose.model<IMenuItem>("MenuItem", MenuItemSchema);
