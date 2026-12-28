import { Router } from "express";
import { authenticate, authenticateAIServiceOrUser, authorize } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

import * as authCtrl from "../controllers/authController";
import * as customerCtrl from "../controllers/customerController";
import * as visitCtrl from "../controllers/visitController";
import * as tableCtrl from "../controllers/tableController";
import * as menuCtrl from "../controllers/menuController";
import * as orderCtrl from "../controllers/orderController";
import * as serviceCtrl from "../controllers/serviceRequestController";
import * as analyticsCtrl from "../controllers/analyticsController";
import * as aiCtrl from "../controllers/aiController";
import * as notifCtrl from "../controllers/notificationController";
import * as settingsCtrl from "../controllers/settingsController";
import * as demoCtrl from "../controllers/demoController";
import * as branchCtrl from "../controllers/branchController";
import * as billCtrl from "../controllers/billController";
import * as roleCtrl from "../controllers/roleController";
import * as auditCtrl from "../controllers/auditController";

const router = Router();

// Health
router.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "smartserve-backend", timestamp: new Date().toISOString() });
});

// Auth
router.post("/auth/login", validateBody(authCtrl.loginSchema), authCtrl.login);
router.post("/auth/logout", authenticate, authCtrl.logout);
router.get("/auth/me", authenticate, authCtrl.getMe);
router.get("/auth/staff", authenticate, authCtrl.listStaff);

// Customers
router.get("/customers", authenticate, customerCtrl.listCustomers);
router.post(
  "/customers",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(customerCtrl.createCustomerSchema),
  customerCtrl.createCustomer
);
router.get("/customers/:id", authenticate, customerCtrl.getCustomerById);
router.put(
  "/customers/:id",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(customerCtrl.updateCustomerSchema),
  customerCtrl.updateCustomer
);
router.get("/customers/:id/history", authenticate, customerCtrl.getCustomerHistory);
router.post(
  "/customers/:id/consent",
  authenticate,
  authorize("RECEPTION"),
  validateBody(customerCtrl.consentSchema),
  customerCtrl.updateBiometricConsent
);
router.delete(
  "/customers/:id/biometrics",
  authenticate,
  authorize("RECEPTION"),
  customerCtrl.deleteBiometricData
);

// Visits
router.post(
  "/visits",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(visitCtrl.createVisitSchema),
  visitCtrl.createVisit
);
router.get("/visits/active", authenticate, visitCtrl.getActiveVisits);
router.put(
  "/visits/:id",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(visitCtrl.updateVisitSchema),
  visitCtrl.updateVisit
);
router.post(
  "/visits/:id/close",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  visitCtrl.closeVisit
);
router.post(
  "/visits/:id/claim",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(visitCtrl.claimVisitSchema),
  visitCtrl.claimVisitByCard
);

// Tables
router.get("/tables", authenticate, tableCtrl.listTables);
router.post(
  "/tables",
  authenticate,
  authorize("SUPER_ADMIN"),
  validateBody(tableCtrl.createTableSchema),
  tableCtrl.createTable
);
router.post(
  "/tables/assign",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(tableCtrl.assignTableSchema),
  tableCtrl.assignTable
);
router.post(
  "/tables/transfer",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(tableCtrl.transferTableSchema),
  tableCtrl.transferTable
);
router.put(
  "/tables/:id/status",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(tableCtrl.updateTableStatusSchema),
  tableCtrl.updateTableStatus
);

// Menu
router.get("/menu/categories", authenticate, menuCtrl.listCategories);
router.get("/menu", authenticate, menuCtrl.listMenuItems);
router.post(
  "/menu",
  authenticate,
  authorize("SUPER_ADMIN"),
  validateBody(menuCtrl.createMenuItemSchema),
  menuCtrl.createMenuItem
);
router.put(
  "/menu/:id",
  authenticate,
  authorize("SUPER_ADMIN"),
  validateBody(menuCtrl.updateMenuItemSchema),
  menuCtrl.updateMenuItem
);
router.delete("/menu/:id", authenticate, authorize("SUPER_ADMIN"), menuCtrl.deleteMenuItem);

// Orders
router.post(
  "/orders",
  authenticate,
  authorize("RECEPTION", "WAITER", "KITCHEN"),
  validateBody(orderCtrl.createOrderSchema),
  orderCtrl.createOrder
);
router.get("/orders", authenticate, orderCtrl.listOrders);
router.get("/orders/:id", authenticate, orderCtrl.getOrderById);
router.put(
  "/orders/:id/status",
  authenticate,
  authorize("KITCHEN", "WAITER", "RECEPTION"),
  validateBody(orderCtrl.updateOrderStatusSchema),
  orderCtrl.updateOrderStatus
);

// Service Requests
router.post(
  "/service-requests",
  authenticate,
  validateBody(serviceCtrl.createServiceRequestSchema),
  serviceCtrl.createServiceRequest
);
router.get("/service-requests", authenticate, serviceCtrl.listServiceRequests);
router.put(
  "/service-requests/:id",
  authenticate,
  validateBody(serviceCtrl.updateServiceRequestSchema),
  serviceCtrl.updateServiceRequest
);

// Analytics
router.get("/analytics/overview", authenticate, analyticsCtrl.getOverview);
router.get("/analytics/revenue", authenticate, analyticsCtrl.getRevenue);
router.get("/analytics/popular-dishes", authenticate, analyticsCtrl.getPopularDishes);
router.get("/analytics/customer-insights", authenticate, analyticsCtrl.getCustomerInsights);

// AI Events (accepts either AI Service API Key or Staff JWT)
router.post(
  "/ai/detection-events",
  authenticateAIServiceOrUser,
  validateBody(aiCtrl.detectionEventSchema),
  aiCtrl.ingestDetectionEvent
);
router.post(
  "/ai/gesture-events",
  authenticateAIServiceOrUser,
  validateBody(aiCtrl.gestureEventSchema),
  aiCtrl.ingestGestureEvent
);
router.post(
  "/ai/face-match",
  authenticateAIServiceOrUser,
  validateBody(aiCtrl.faceMatchSchema),
  aiCtrl.matchFace
);
router.post(
  "/ai/face-detect-or-save",
  authenticateAIServiceOrUser,
  validateBody(aiCtrl.faceDetectOrSaveSchema),
  aiCtrl.detectOrSaveFace
);
router.post(
  "/ai/face-detect-or-save-batch",
  authenticateAIServiceOrUser,
  validateBody(aiCtrl.faceDetectOrSaveBatchSchema),
  aiCtrl.detectOrSaveFacesBatch
);
router.get("/ai/detections", authenticate, aiCtrl.getRecentDetections);

// Notifications
router.get("/notifications", authenticate, notifCtrl.listNotifications);
router.put("/notifications/read-all", authenticate, notifCtrl.markAllRead);
router.put("/notifications/:id/read", authenticate, notifCtrl.markAsRead);

// Settings
router.get("/settings", authenticate, settingsCtrl.getSettings);
router.put("/settings", authenticate, authorize("SUPER_ADMIN"), settingsCtrl.updateSettings);

// Demo Simulator Controller
router.post("/demo/arrival", authenticate, demoCtrl.simulateCustomerArrival);
router.post("/demo/order", authenticate, demoCtrl.simulateFullOrderFlow);
router.post("/demo/gesture", authenticate, demoCtrl.simulateGestureAlert);

// Branches (Multi-Restaurant Chain)
router.get("/branches", authenticate, branchCtrl.listBranches);
router.post(
  "/branches",
  authenticate,
  authorize("SUPER_ADMIN"),
  validateBody(branchCtrl.createBranchSchema),
  branchCtrl.createBranch
);

// Bills & Payments
router.get("/bills", authenticate, billCtrl.listBills);
router.post(
  "/bills/generate",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(billCtrl.generateBillSchema),
  billCtrl.generateBill
);
router.put(
  "/bills/:id/pay",
  authenticate,
  authorize("RECEPTION", "WAITER"),
  validateBody(billCtrl.payBillSchema),
  billCtrl.payBill
);

// Role & Staff Management
router.get("/roles/staff", authenticate, authorize("SUPER_ADMIN"), roleCtrl.listAllStaff);
router.post(
  "/roles/staff",
  authenticate,
  authorize("SUPER_ADMIN"),
  validateBody(roleCtrl.createStaffSchema),
  roleCtrl.createStaff
);
router.put(
  "/roles/staff/:id",
  authenticate,
  authorize("SUPER_ADMIN"),
  validateBody(roleCtrl.updateStaffSchema),
  roleCtrl.updateStaff
);

// Audit Logs
router.get("/audit-logs", authenticate, authorize("SUPER_ADMIN"), auditCtrl.listAuditLogs);

export default router;
