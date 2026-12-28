import { Customer } from "../models/Customer";
import { DetectionEvent } from "../models/DetectionEvent";
import { Order } from "../models/Order";
import { OrderItem } from "../models/OrderItem";
import { ServiceRequest } from "../models/ServiceRequest";
import { Table } from "../models/Table";
import { Visit } from "../models/Visit";

export interface DateRange {
  start: Date;
  end: Date;
}

export function resolveDateRange(range?: string, from?: string, to?: string): DateRange {
  const now = new Date();
  const end = to ? new Date(to) : new Date(now);
  end.setHours(23, 59, 59, 999);

  if (from) {
    const start = new Date(from);
    start.setHours(0, 0, 0, 0);
    return { start, end };
  }

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  switch (range) {
    case "yesterday": {
      start.setDate(start.getDate() - 1);
      const yEnd = new Date(start);
      yEnd.setHours(23, 59, 59, 999);
      return { start, end: yEnd };
    }
    case "7d":
      start.setDate(start.getDate() - 6);
      return { start, end };
    case "30d":
      start.setDate(start.getDate() - 29);
      return { start, end };
    case "today":
    default:
      return { start, end };
  }
}

export async function getOverviewAnalytics(dateRange: DateRange) {
  const { start, end } = dateRange;

  const [
    entryCount,
    exitCount,
    tables,
    orders,
    visits,
    serviceRequests,
    returningCustomersCount,
  ] = await Promise.all([
    DetectionEvent.countDocuments({
      eventType: "PERSON_ENTRY",
      detectedAt: { $gte: start, $lte: end },
    }),
    DetectionEvent.countDocuments({
      eventType: "PERSON_EXIT",
      detectedAt: { $gte: start, $lte: end },
    }),
    Table.find().select("status").lean(),
    Order.find({
      createdAt: { $gte: start, $lte: end },
      status: { $ne: "CANCELLED" },
    })
      .select("status total prepDurationMinutes")
      .lean(),
    Visit.find({
      arrivalTime: { $gte: start, $lte: end },
    })
      .select("isReturning waitTimeMinutes durationMinutes status")
      .lean(),
    ServiceRequest.find({
      detectedAt: { $gte: start, $lte: end },
      responseTimeSeconds: { $exists: true, $ne: null },
    })
      .select("responseTimeSeconds")
      .lean(),
    Customer.countDocuments({ totalVisits: { $gte: 2 } }),
  ]);

  const activeTables = tables.filter((t) => t.status === "OCCUPIED").length;
  const availableTables = tables.filter((t) => t.status === "AVAILABLE").length;

  const totalRevenue = orders.reduce((acc, o) => acc + (o.total || 0), 0);
  const totalOrders = orders.length;
  const pendingOrders = orders.filter((o) =>
    ["PENDING", "CONFIRMED", "PREPARING", "READY"].includes(o.status)
  ).length;
  const completedOrders = orders.filter((o) =>
    ["SERVED", "COMPLETED"].includes(o.status)
  ).length;
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  const waitTimes = visits
    .map((v) => v.waitTimeMinutes)
    .filter((w): w is number => typeof w === "number");
  const avgWaitTimeMinutes = waitTimes.length
    ? waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length
    : 0;

  const responseTimes = serviceRequests
    .map((s) => s.responseTimeSeconds)
    .filter((r): r is number => typeof r === "number");
  const avgServiceResponseSeconds = responseTimes.length
    ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
    : 0;

  const prepTimes = orders
    .map((o) => o.prepDurationMinutes)
    .filter((p): p is number => typeof p === "number");
  const avgPrepTimeMinutes = prepTimes.length
    ? prepTimes.reduce((a, b) => a + b, 0) / prepTimes.length
    : 0;

  const activeVisitsCount = await Visit.countDocuments({
    status: { $in: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT"] },
  });

  const currentOccupancy = Math.max(0, Math.max(entryCount - exitCount, activeVisitsCount * 2));
  const totalVisitors = Math.max(entryCount, visits.length);

  const returningVisits = visits.filter((v) => v.isReturning).length;

  return {
    totalVisitors,
    incomingCount: entryCount,
    outgoingCount: exitCount,
    currentOccupancy,
    totalTables: tables.length,
    activeTables,
    availableTables,
    totalOrders,
    pendingOrders,
    completedOrders,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    avgOrderValue: Number(avgOrderValue.toFixed(2)),
    returningCustomers: returningCustomersCount,
    returningVisits,
    newVisits: Math.max(0, visits.length - returningVisits),
    avgWaitTimeMinutes: Number(avgWaitTimeMinutes.toFixed(1)),
    avgServiceResponseSeconds: Number(avgServiceResponseSeconds.toFixed(0)),
    avgPrepTimeMinutes: Number(avgPrepTimeMinutes.toFixed(1)),
  };
}

export async function getRevenueAndTrafficAnalytics(dateRange: DateRange) {
  const { start, end } = dateRange;

  const [dailyRevenue, hourlyTraffic, categoryStats, occupancyByZone] = await Promise.all([
    Order.aggregate([
      {
        $match: {
          createdAt: { $gte: start, $lte: end },
          status: { $ne: "CANCELLED" },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          revenue: { $sum: "$total" },
          orders: { $sum: 1 },
          avgPrepTime: { $avg: "$prepDurationMinutes" },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          date: "$_id",
          revenue: { $round: ["$revenue", 2] },
          orders: 1,
          avgPrepTime: { $round: [{ $ifNull: ["$avgPrepTime", 0] }, 1] },
          _id: 0,
        },
      },
    ]),
    DetectionEvent.aggregate([
      {
        $match: {
          eventType: "PERSON_ENTRY",
          detectedAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: { $hour: "$detectedAt" },
          visitors: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          hour: "$_id",
          label: {
            $concat: [{ $toString: "$_id" }, ":00"],
          },
          visitors: 1,
          _id: 0,
        },
      },
    ]),
    OrderItem.aggregate([
      {
        $match: {
          createdAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: "$categoryName",
          quantity: { $sum: "$quantity" },
          revenue: { $sum: "$lineTotal" },
        },
      },
      { $sort: { revenue: -1 } },
      {
        $project: {
          category: "$_id",
          quantity: 1,
          revenue: { $round: ["$revenue", 2] },
          _id: 0,
        },
      },
    ]),
    Table.aggregate([
      {
        $group: {
          _id: "$zone",
          total: { $sum: 1 },
          occupied: {
            $sum: { $cond: [{ $eq: ["$status", "OCCUPIED"] }, 1, 0] },
          },
          available: {
            $sum: { $cond: [{ $eq: ["$status", "AVAILABLE"] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          zone: "$_id",
          total: 1,
          occupied: 1,
          available: 1,
          _id: 0,
        },
      },
      { $sort: { zone: 1 } },
    ]),
  ]);

  return {
    dailyRevenue,
    hourlyTraffic,
    categoryStats,
    occupancyByZone,
  };
}

export async function getPopularDishesAnalytics(dateRange: DateRange, limit = 10) {
  const { start, end } = dateRange;

  const dishes = await OrderItem.aggregate([
    {
      $match: {
        createdAt: { $gte: start, $lte: end },
      },
    },
    {
      $group: {
        _id: "$name",
        itemId: { $first: "$itemId" },
        categoryName: { $first: "$categoryName" },
        totalQuantity: { $sum: "$quantity" },
        totalRevenue: { $sum: "$lineTotal" },
      },
    },
    { $sort: { totalQuantity: -1, totalRevenue: -1 } },
    { $limit: limit },
    {
      $project: {
        name: "$_id",
        itemId: 1,
        categoryName: 1,
        totalQuantity: 1,
        totalRevenue: { $round: ["$totalRevenue", 2] },
        _id: 0,
      },
    },
  ]);

  return dishes.map((d, index) => ({ ...d, rank: index + 1 }));
}

export async function getCustomerInsightsAnalytics(dateRange: DateRange) {
  const { start, end } = dateRange;

  const [newVsReturning, topCustomers, consentBreakdown] = await Promise.all([
    Visit.aggregate([
      { $match: { arrivalTime: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: "$isReturning",
          count: { $sum: 1 },
        },
      },
    ]),
    Customer.find()
      .sort({ totalSpending: -1 })
      .limit(8)
      .select("customerId name totalVisits totalSpending favouriteDishes lastVisitDate isVip")
      .lean(),
    Customer.aggregate([
      {
        $group: {
          _id: "$consentStatus",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const returningCount = newVsReturning.find((x) => x._id === true)?.count || 0;
  const newCount = newVsReturning.find((x) => x._id === false)?.count || 0;

  return {
    newVsReturning: [
      { name: "Returning Customers", value: returningCount },
      { name: "New Customers", value: newCount },
    ],
    topCustomers,
    consentBreakdown: consentBreakdown.map((c) => ({
      status: c._id,
      count: c.count,
    })),
  };
}
