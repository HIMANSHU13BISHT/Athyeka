import { Request, Response } from "express";
import {
  getCustomerInsightsAnalytics,
  getOverviewAnalytics,
  getPopularDishesAnalytics,
  getRevenueAndTrafficAnalytics,
  resolveDateRange,
} from "../services/analyticsService";
import { asyncHandler } from "../middleware/errorHandler";

export const getOverview = asyncHandler(async (req: Request, res: Response) => {
  const dateRange = resolveDateRange(
    req.query.range as string,
    req.query.from as string,
    req.query.to as string
  );
  const data = await getOverviewAnalytics(dateRange);
  res.json({ success: true, data, range: dateRange });
});

export const getRevenue = asyncHandler(async (req: Request, res: Response) => {
  const dateRange = resolveDateRange(
    req.query.range as string,
    req.query.from as string,
    req.query.to as string
  );
  const data = await getRevenueAndTrafficAnalytics(dateRange);
  res.json({ success: true, data, range: dateRange });
});

export const getPopularDishes = asyncHandler(async (req: Request, res: Response) => {
  const dateRange = resolveDateRange(
    req.query.range as string,
    req.query.from as string,
    req.query.to as string
  );
  const limit = Number(req.query.limit || 10);
  const data = await getPopularDishesAnalytics(dateRange, limit);
  res.json({ success: true, data, range: dateRange });
});

export const getCustomerInsights = asyncHandler(async (req: Request, res: Response) => {
  const dateRange = resolveDateRange(
    req.query.range as string,
    req.query.from as string,
    req.query.to as string
  );
  const data = await getCustomerInsightsAnalytics(dateRange);
  res.json({ success: true, data, range: dateRange });
});
