"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerInsights = exports.getPopularDishes = exports.getRevenue = exports.getOverview = void 0;
const analyticsService_1 = require("../services/analyticsService");
const errorHandler_1 = require("../middleware/errorHandler");
exports.getOverview = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const dateRange = (0, analyticsService_1.resolveDateRange)(req.query.range, req.query.from, req.query.to);
    const data = await (0, analyticsService_1.getOverviewAnalytics)(dateRange);
    res.json({ success: true, data, range: dateRange });
});
exports.getRevenue = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const dateRange = (0, analyticsService_1.resolveDateRange)(req.query.range, req.query.from, req.query.to);
    const data = await (0, analyticsService_1.getRevenueAndTrafficAnalytics)(dateRange);
    res.json({ success: true, data, range: dateRange });
});
exports.getPopularDishes = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const dateRange = (0, analyticsService_1.resolveDateRange)(req.query.range, req.query.from, req.query.to);
    const limit = Number(req.query.limit || 10);
    const data = await (0, analyticsService_1.getPopularDishesAnalytics)(dateRange, limit);
    res.json({ success: true, data, range: dateRange });
});
exports.getCustomerInsights = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const dateRange = (0, analyticsService_1.resolveDateRange)(req.query.range, req.query.from, req.query.to);
    const data = await (0, analyticsService_1.getCustomerInsightsAnalytics)(dateRange);
    res.json({ success: true, data, range: dateRange });
});
