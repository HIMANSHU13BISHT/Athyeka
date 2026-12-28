import mongoose, { Schema, Document, Types } from "mongoose";

export interface IOrderItem extends Document {
  order: Types.ObjectId;
  orderId: string;
  menuItem: Types.ObjectId;
  itemId: string;
  name: string;
  categoryName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    order: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    orderId: { type: String, required: true, index: true },
    menuItem: { type: Schema.Types.ObjectId, ref: "MenuItem", required: true, index: true },
    itemId: { type: String, required: true },
    name: { type: String, required: true },
    categoryName: { type: String, required: true },
    unitPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
    notes: { type: String },
  },
  { timestamps: true }
);

export const OrderItem = mongoose.model<IOrderItem>("OrderItem", OrderItemSchema);
