"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const authCtrl = __importStar(require("../controllers/authController"));
const customerCtrl = __importStar(require("../controllers/customerController"));
const visitCtrl = __importStar(require("../controllers/visitController"));
const tableCtrl = __importStar(require("../controllers/tableController"));
const menuCtrl = __importStar(require("../controllers/menuController"));
const orderCtrl = __importStar(require("../controllers/orderController"));
const serviceCtrl = __importStar(require("../controllers/serviceRequestController"));
const analyticsCtrl = __importStar(require("../controllers/analyticsController"));
const aiCtrl = __importStar(require("../controllers/aiController"));
const notifCtrl = __importStar(require("../controllers/notificationController"));
const settingsCtrl = __importStar(require("../controllers/settingsController"));
const demoCtrl = __importStar(require("../controllers/demoController"));
const branchCtrl = __importStar(require("../controllers/branchController"));
const billCtrl = __importStar(require("../controllers/billController"));
const roleCtrl = __importStar(require("../controllers/roleController"));
const auditCtrl = __importStar(require("../controllers/auditController"));
const router = (0, express_1.Router)();
// Health
router.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "smartserve-backend", timestamp: new Date().toISOString() });
});
// Auth
router.post("/auth/login", (0, validate_1.validateBody)(authCtrl.loginSchema), authCtrl.login);
router.post("/auth/logout", auth_1.authenticate, authCtrl.logout);
router.get("/auth/me", auth_1.authenticate, authCtrl.getMe);
router.get("/auth/staff", auth_1.authenticate, authCtrl.listStaff);
// Customers
router.get("/customers", auth_1.authenticate, customerCtrl.listCustomers);
router.post("/customers", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(customerCtrl.createCustomerSchema), customerCtrl.createCustomer);
router.get("/customers/:id", auth_1.authenticate, customerCtrl.getCustomerById);
router.put("/customers/:id", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(customerCtrl.updateCustomerSchema), customerCtrl.updateCustomer);
router.get("/customers/:id/history", auth_1.authenticate, customerCtrl.getCustomerHistory);
router.post("/customers/:id/consent", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION"), (0, validate_1.validateBody)(customerCtrl.consentSchema), customerCtrl.updateBiometricConsent);
router.delete("/customers/:id/biometrics", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION"), customerCtrl.deleteBiometricData);
// Visits
router.post("/visits", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(visitCtrl.createVisitSchema), visitCtrl.createVisit);
router.get("/visits/active", auth_1.authenticate, visitCtrl.getActiveVisits);
router.put("/visits/:id", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(visitCtrl.updateVisitSchema), visitCtrl.updateVisit);
router.post("/visits/:id/close", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), visitCtrl.closeVisit);
router.post("/visits/:id/claim", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(visitCtrl.claimVisitSchema), visitCtrl.claimVisitByCard);
// Tables
router.get("/tables", auth_1.authenticate, tableCtrl.listTables);
router.post("/tables", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), (0, validate_1.validateBody)(tableCtrl.createTableSchema), tableCtrl.createTable);
router.post("/tables/assign", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(tableCtrl.assignTableSchema), tableCtrl.assignTable);
router.post("/tables/transfer", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(tableCtrl.transferTableSchema), tableCtrl.transferTable);
router.put("/tables/:id/status", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(tableCtrl.updateTableStatusSchema), tableCtrl.updateTableStatus);
// Menu
router.get("/menu/categories", auth_1.authenticate, menuCtrl.listCategories);
router.get("/menu", auth_1.authenticate, menuCtrl.listMenuItems);
router.post("/menu", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), (0, validate_1.validateBody)(menuCtrl.createMenuItemSchema), menuCtrl.createMenuItem);
router.put("/menu/:id", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), (0, validate_1.validateBody)(menuCtrl.updateMenuItemSchema), menuCtrl.updateMenuItem);
router.delete("/menu/:id", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), menuCtrl.deleteMenuItem);
// Orders
router.post("/orders", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER", "KITCHEN"), (0, validate_1.validateBody)(orderCtrl.createOrderSchema), orderCtrl.createOrder);
router.get("/orders", auth_1.authenticate, orderCtrl.listOrders);
router.get("/orders/:id", auth_1.authenticate, orderCtrl.getOrderById);
router.put("/orders/:id/status", auth_1.authenticate, (0, auth_1.authorize)("KITCHEN", "WAITER", "RECEPTION"), (0, validate_1.validateBody)(orderCtrl.updateOrderStatusSchema), orderCtrl.updateOrderStatus);
// Service Requests
router.post("/service-requests", auth_1.authenticate, (0, validate_1.validateBody)(serviceCtrl.createServiceRequestSchema), serviceCtrl.createServiceRequest);
router.get("/service-requests", auth_1.authenticate, serviceCtrl.listServiceRequests);
router.put("/service-requests/:id", auth_1.authenticate, (0, validate_1.validateBody)(serviceCtrl.updateServiceRequestSchema), serviceCtrl.updateServiceRequest);
// Analytics
router.get("/analytics/overview", auth_1.authenticate, analyticsCtrl.getOverview);
router.get("/analytics/revenue", auth_1.authenticate, analyticsCtrl.getRevenue);
router.get("/analytics/popular-dishes", auth_1.authenticate, analyticsCtrl.getPopularDishes);
router.get("/analytics/customer-insights", auth_1.authenticate, analyticsCtrl.getCustomerInsights);
// AI Events (accepts either AI Service API Key or Staff JWT)
router.post("/ai/detection-events", auth_1.authenticateAIServiceOrUser, (0, validate_1.validateBody)(aiCtrl.detectionEventSchema), aiCtrl.ingestDetectionEvent);
router.post("/ai/gesture-events", auth_1.authenticateAIServiceOrUser, (0, validate_1.validateBody)(aiCtrl.gestureEventSchema), aiCtrl.ingestGestureEvent);
router.post("/ai/face-match", auth_1.authenticateAIServiceOrUser, (0, validate_1.validateBody)(aiCtrl.faceMatchSchema), aiCtrl.matchFace);
router.post("/ai/face-detect-or-save", auth_1.authenticateAIServiceOrUser, (0, validate_1.validateBody)(aiCtrl.faceDetectOrSaveSchema), aiCtrl.detectOrSaveFace);
router.post("/ai/face-detect-or-save-batch", auth_1.authenticateAIServiceOrUser, (0, validate_1.validateBody)(aiCtrl.faceDetectOrSaveBatchSchema), aiCtrl.detectOrSaveFacesBatch);
router.get("/ai/detections", auth_1.authenticate, aiCtrl.getRecentDetections);
// Notifications
router.get("/notifications", auth_1.authenticate, notifCtrl.listNotifications);
router.put("/notifications/read-all", auth_1.authenticate, notifCtrl.markAllRead);
router.put("/notifications/:id/read", auth_1.authenticate, notifCtrl.markAsRead);
// Settings
router.get("/settings", auth_1.authenticate, settingsCtrl.getSettings);
router.put("/settings", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), settingsCtrl.updateSettings);
// Demo Simulator Controller
router.post("/demo/arrival", auth_1.authenticate, demoCtrl.simulateCustomerArrival);
router.post("/demo/order", auth_1.authenticate, demoCtrl.simulateFullOrderFlow);
router.post("/demo/gesture", auth_1.authenticate, demoCtrl.simulateGestureAlert);
// Branches (Multi-Restaurant Chain)
router.get("/branches", auth_1.authenticate, branchCtrl.listBranches);
router.post("/branches", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), (0, validate_1.validateBody)(branchCtrl.createBranchSchema), branchCtrl.createBranch);
// Bills & Payments
router.get("/bills", auth_1.authenticate, billCtrl.listBills);
router.post("/bills/generate", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(billCtrl.generateBillSchema), billCtrl.generateBill);
router.put("/bills/:id/pay", auth_1.authenticate, (0, auth_1.authorize)("RECEPTION", "WAITER"), (0, validate_1.validateBody)(billCtrl.payBillSchema), billCtrl.payBill);
// Role & Staff Management
router.get("/roles/staff", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), roleCtrl.listAllStaff);
router.post("/roles/staff", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), (0, validate_1.validateBody)(roleCtrl.createStaffSchema), roleCtrl.createStaff);
router.put("/roles/staff/:id", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), (0, validate_1.validateBody)(roleCtrl.updateStaffSchema), roleCtrl.updateStaff);
// Audit Logs
router.get("/audit-logs", auth_1.authenticate, (0, auth_1.authorize)("SUPER_ADMIN"), auditCtrl.listAuditLogs);
exports.default = router;
