"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateCustomerId = generateCustomerId;
exports.generateVisitId = generateVisitId;
exports.generateOrderId = generateOrderId;
exports.generateRequestId = generateRequestId;
exports.generateMenuItemId = generateMenuItemId;
exports.generateBillId = generateBillId;
const Counter_1 = require("../models/Counter");
async function nextSequence(name, startAt = 1) {
    const existing = await Counter_1.Counter.findById(name);
    if (!existing) {
        try {
            await Counter_1.Counter.create({ _id: name, seq: startAt - 1 });
        }
        catch {
            // ignore race on creation
        }
    }
    const updated = await Counter_1.Counter.findByIdAndUpdate(name, { $inc: { seq: 1 } }, { new: true, upsert: true });
    return updated.seq;
}
async function generateCustomerId() {
    const seq = await nextSequence("customer", 1001);
    return `CUS-${seq}`;
}
async function generateVisitId() {
    const now = new Date();
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const seq = await nextSequence(`visit-${dateStr}`, 1);
    return `VIS-${dateStr}-${String(seq).padStart(3, "0")}`;
}
async function generateOrderId() {
    const seq = await nextSequence("order", 5001);
    return `ORD-${seq}`;
}
async function generateRequestId() {
    const seq = await nextSequence("service_request", 3001);
    return `REQ-${seq}`;
}
async function generateMenuItemId() {
    const seq = await nextSequence("menu_item", 101);
    return `ITM-${seq}`;
}
async function generateBillId() {
    const seq = await nextSequence("bill", 7001);
    return `BIL-${seq}`;
}
