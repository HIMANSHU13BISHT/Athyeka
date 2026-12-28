import { Counter } from "../models/Counter";

async function nextSequence(name: string, startAt = 1): Promise<number> {
  const existing = await Counter.findById(name);
  if (!existing) {
    try {
      await Counter.create({ _id: name, seq: startAt - 1 });
    } catch {
      // ignore race on creation
    }
  }
  const updated = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return updated.seq;
}

export async function generateCustomerId(): Promise<string> {
  const seq = await nextSequence("customer", 1001);
  return `CUS-${seq}`;
}

export async function generateVisitId(): Promise<string> {
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const seq = await nextSequence(`visit-${dateStr}`, 1);
  return `VIS-${dateStr}-${String(seq).padStart(3, "0")}`;
}

export async function generateOrderId(): Promise<string> {
  const seq = await nextSequence("order", 5001);
  return `ORD-${seq}`;
}

export async function generateRequestId(): Promise<string> {
  const seq = await nextSequence("service_request", 3001);
  return `REQ-${seq}`;
}

export async function generateMenuItemId(): Promise<string> {
  const seq = await nextSequence("menu_item", 101);
  return `ITM-${seq}`;
}

export async function generateBillId(): Promise<string> {
  const seq = await nextSequence("bill", 7001);
  return `BIL-${seq}`;
}
