export type UserRole = "SUPER_ADMIN" | "RECEPTION" | "KITCHEN" | "WAITER";

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  assignedZones?: string[];
}

export interface Customer {
  _id: string;
  customerId: string;
  name?: string;
  phone?: string;
  email?: string;
  consentStatus: "NOT_ASKED" | "GRANTED" | "REVOKED";
  biometricEnrolled: boolean;
  qrCodeToken: string;
  totalVisits: number;
  totalSpending: number;
  favouriteDishes: string[];
  lastVisitDate?: string;
  lastBranchName?: string;
  isVip: boolean;
  notes?: string;
}

export interface RestaurantTable {
  _id: string;
  tableId: string;
  name: string;
  capacity: number;
  zone: string;
  status: "AVAILABLE" | "OCCUPIED" | "RESERVED" | "CLEANING";
  floorPosition: { x: number; y: number };
  shape: "square" | "round" | "rect";
  currentVisit?: Visit | null;
  assignedWaiter?: { name: string; email: string } | null;
  cameraZone?: string;
}

export interface Visit {
  _id: string;
  visitId: string;
  customer?: Customer | string | null;
  customerId?: string;
  guestName?: string;
  partySize: number;
  tableId?: string;
  status: "WAITING" | "SEATED" | "ORDERING" | "DINING" | "CHECKOUT" | "CLOSED" | "CANCELLED";
  source: "WALK_IN" | "RESERVATION" | "AI_CAMERA" | "DEMO";
  isReturning: boolean;
  arrivalTime: string;
  seatedAt?: string;
  totalBill: number;
  waitTimeMinutes?: number;
}

export interface MenuCategory {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder: number;
}

export interface MenuItem {
  _id: string;
  itemId: string;
  name: string;
  description: string;
  category: string;
  categoryName: string;
  price: number;
  available: boolean;
  prepTimeMinutes: number;
  isVegetarian: boolean;
  isPopular: boolean;
}

export interface OrderItem {
  _id: string;
  itemId: string;
  name: string;
  categoryName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  notes?: string;
}

export interface Order {
  _id: string;
  orderId: string;
  customerId?: string;
  visitId: string;
  tableId: string;
  status: "PENDING" | "CONFIRMED" | "PREPARING" | "READY" | "SERVED" | "COMPLETED" | "CANCELLED";
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  specialInstructions?: string;
  items: OrderItem[];
  isSimulated: boolean;
  createdAt: string;
  prepDurationMinutes?: number;
}

export interface ServiceRequest {
  _id: string;
  requestId: string;
  customerId?: string;
  visitId?: string;
  tableId: string;
  gestureType: "WAVING" | "RAISED_HAND" | "THUMBS_UP" | "MANUAL_CALL";
  confidence?: number;
  source: "AI_CAMERA" | "DEMO" | "MANUAL";
  status: "PENDING" | "ACKNOWLEDGED" | "IN_PROGRESS" | "COMPLETED" | "DISMISSED";
  assignedStaffName?: string;
  detectedAt: string;
  responseTimeSeconds?: number;
  notes?: string;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  category: string;
  severity: "info" | "success" | "warning" | "urgent";
  targetRoles: UserRole[];
  isSimulated: boolean;
  readBy: string[];
  payload?: Record<string, unknown>;
  createdAt: string;
}

export interface DetectionEvent {
  _id: string;
  eventType: "PERSON_ENTRY" | "PERSON_EXIT" | "GESTURE_DETECTED" | "FACE_MATCH";
  trackingId?: string;
  cameraId: string;
  cameraZone?: string;
  confidence: number;
  direction?: "IN" | "OUT";
  gestureType?: string;
  matchedCustomerId?: string;
  isSimulated: boolean;
  detectedAt: string;
}
