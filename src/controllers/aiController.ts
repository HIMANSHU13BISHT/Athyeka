import crypto from "crypto";
import { Request, Response } from "express";
import { z } from "zod";
import { DetectionEvent } from "../models/DetectionEvent";
import { Customer } from "../models/Customer";
import { CustomerBiometric } from "../models/CustomerBiometric";
import { ServiceRequest } from "../models/ServiceRequest";
import { Table } from "../models/Table";
import { Visit } from "../models/Visit";
import { cacheExists, cacheSet } from "../config/redis";
import {
  cosineSimilarity,
  decryptEmbedding,
  encryptEmbedding,
  euclideanDistance,
} from "../services/biometricCrypto";
import { generateCustomerId, generateRequestId, generateVisitId } from "../services/idGenerator";
import { Order } from "../models/Order";
import { OrderItem } from "../models/OrderItem";
import { createAndEmitNotification } from "../services/notificationService";
import { emitToAllStaff, emitToRoles } from "../sockets";
import { asyncHandler } from "../middleware/errorHandler";

export const detectionEventSchema = z.object({
  eventType: z.enum(["PERSON_ENTRY", "PERSON_EXIT"]),
  trackingId: z.string().min(1),
  cameraId: z.string().default("CAM-ENTRANCE-01"),
  cameraZone: z.string().default("Entrance"),
  confidence: z.number().min(0).max(1).default(0.9),
  isSimulated: z.boolean().default(false),
  metadata: z.record(z.unknown()).optional(),
});

export const gestureEventSchema = z.object({
  gestureType: z.enum(["WAVING", "RAISED_HAND", "THUMBS_UP"]),
  tableId: z.string().default("T-05"),
  cameraId: z.string().default("CAM-FLOOR-01"),
  confidence: z.number().min(0).max(1).default(0.88),
  confirmedFrames: z.number().int().min(1).default(4),
  isSimulated: z.boolean().default(false),
  customerId: z.string().optional(),
});

export const faceMatchSchema = z.object({
  embedding: z.array(z.number()).optional(),
  customerIdHint: z.string().optional(), // Used in consented demo mode
  isSimulated: z.boolean().default(false),
  consentVerified: z.boolean().default(true),
});

export const faceDetectOrSaveSchema = z.object({
  embedding: z.array(z.number()).min(8),
  name: z.string().trim().optional(),
  cameraId: z.string().default("CAM-ENTRANCE-01"),
  cameraZone: z.string().default("Webcam"),
  threshold: z.number().min(0.5).max(0.99).default(0.72),
  isAutoScan: z.boolean().default(false),
  allowNewEnroll: z.boolean().default(true),
  isSimulated: z.boolean().default(false),
});

export const faceDetectOrSaveBatchSchema = z.object({
  faces: z
    .array(
      z.object({
        embedding: z.array(z.number()).min(8),
        name: z.string().trim().optional(),
        boxIndex: z.number().int().min(0).optional(),
        snapshotUrl: z.string().optional(),
      })
    )
    .min(1)
    .max(6),
  cameraId: z.string().default("CAM-ENTRANCE-01"),
  cameraZone: z.string().default("Webcam"),
  branchId: z.string().default("BR-01"),
  branchName: z.string().default("SmartServe Flagship"),
  threshold: z.number().min(0.5).max(0.99).default(0.72),
  isAutoScan: z.boolean().default(false),
  allowNewEnroll: z.boolean().default(true),
  isSimulated: z.boolean().default(false),
});

export const ingestDetectionEvent = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof detectionEventSchema>;

  // Prevent duplicate counting of same tracking ID per direction
  const dedupKey = `track:${body.cameraId}:${body.eventType}:${body.trackingId}`;
  if (await cacheExists(dedupKey)) {
    res.json({
      success: true,
      duplicate: true,
      message: `Tracking ID ${body.trackingId} already counted for ${body.eventType}`,
    });
    return;
  }
  await cacheSet(dedupKey, "1", 300);

  const event = await DetectionEvent.create({
    eventType: body.eventType,
    trackingId: body.trackingId,
    cameraId: body.cameraId,
    cameraZone: body.cameraZone,
    confidence: body.confidence,
    direction: body.eventType === "PERSON_ENTRY" ? "IN" : "OUT",
    isSimulated: body.isSimulated,
    metadata: body.metadata,
    detectedAt: new Date(),
  });

  emitToAllStaff("camera:event", event);
  emitToAllStaff("analytics:refresh", { reason: "detection_event" });

  if (body.eventType === "PERSON_ENTRY") {
    await createAndEmitNotification({
      title: body.isSimulated ? "Customer Arrival (Simulated)" : "Customer Arrival Detected",
      message: `Person ${body.trackingId} entered via ${body.cameraZone} (${Math.round(
        body.confidence * 100
      )}% confidence)`,
      category: "CUSTOMER_ARRIVAL",
      severity: "info",
      targetRoles: ["RECEPTION"],
      dedupKey: `arrival:${body.trackingId}`,
      isSimulated: body.isSimulated,
      payload: { trackingId: body.trackingId, cameraId: body.cameraId },
    });
  }

  res.status(201).json({ success: true, data: event });
});

export const ingestGestureEvent = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof gestureEventSchema>;

  // Cooldown check to prevent repeated alerts from same table + gesture
  const cooldownKey = `gesture:cooldown:${body.tableId}:${body.gestureType}`;
  if (await cacheExists(cooldownKey)) {
    res.json({
      success: true,
      cooldown: true,
      message: `Gesture ${body.gestureType} on ${body.tableId} suppressed by cooldown`,
    });
    return;
  }
  await cacheSet(cooldownKey, "1", 15);

  const table = await Table.findOne({ tableId: body.tableId });
  const visit = table?.currentVisit ? await Visit.findById(table.currentVisit) : null;
  const customer = body.customerId
    ? await Customer.findOne({ customerId: body.customerId })
    : visit?.customer
      ? await Customer.findById(visit.customer)
      : null;

  const event = await DetectionEvent.create({
    eventType: "GESTURE_DETECTED",
    cameraId: body.cameraId,
    cameraZone: table?.zone || "Main Hall",
    confidence: body.confidence,
    gestureType: body.gestureType,
    matchedCustomerId: customer?.customerId,
    isSimulated: body.isSimulated,
    metadata: { tableId: body.tableId, confirmedFrames: body.confirmedFrames },
    detectedAt: new Date(),
  });

  const requestId = await generateRequestId();
  const serviceRequest = await ServiceRequest.create({
    requestId,
    table: table?._id || null,
    tableId: body.tableId,
    visit: visit?._id || null,
    visitId: visit?.visitId,
    customer: customer?._id || null,
    customerId: customer?.customerId || body.customerId,
    gestureType: body.gestureType,
    confidence: body.confidence,
    source: body.isSimulated ? "DEMO" : "AI_CAMERA",
    status: "PENDING",
    detectedAt: new Date(),
  });

  emitToAllStaff("camera:event", event);
  emitToAllStaff("service-request:new", serviceRequest);

  await createAndEmitNotification({
    title: body.isSimulated
      ? `Gesture Alert: ${body.gestureType.replace("_", " ")} (Demo)`
      : `CUSTOMER NEEDS ASSISTANCE — ${body.tableId}`,
    message: `Table ${body.tableId}${
      serviceRequest.customerId ? ` • Customer ${serviceRequest.customerId}` : ""
    } • Gesture: ${body.gestureType.replace("_", " ")} (${Math.round(body.confidence * 100)}%)`,
    category: "SERVICE_REQUEST",
    severity: body.gestureType === "THUMBS_UP" ? "success" : "urgent",
    targetRoles: ["WAITER", "RECEPTION"],
    isSimulated: body.isSimulated,
    payload: {
      requestId: serviceRequest.requestId,
      tableId: body.tableId,
      customerId: serviceRequest.customerId,
      gestureType: body.gestureType,
    },
  });

  res.status(201).json({ success: true, data: { event, serviceRequest } });
});

export const matchFace = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof faceMatchSchema>;

  if (!body.consentVerified) {
    res.status(403).json({
      success: false,
      message: "Explicit customer consent is required before facial matching.",
    });
    return;
  }

  let matchedCustomer = null;
  let confidence = 0;

  if (body.customerIdHint) {
    const candidate = await Customer.findOne({
      customerId: body.customerIdHint,
      consentStatus: "GRANTED",
    }).lean();
    if (candidate) {
      matchedCustomer = candidate;
      confidence = 0.94;
    }
  } else if (body.embedding && body.embedding.length > 0) {
    const biometrics = await CustomerBiometric.find({ active: true })
      .select("+encryptedTemplate +iv +authTag")
      .lean();

    let bestScore = 0;
    let bestCustomerId: string | null = null;
    for (const bio of biometrics) {
      try {
        const stored = decryptEmbedding(bio.encryptedTemplate, bio.iv, bio.authTag);
        const score = cosineSimilarity(body.embedding, stored);
        if (score > bestScore) {
          bestScore = score;
          bestCustomerId = bio.customerId;
        }
      } catch {
        // skip corrupted template
      }
    }

    if (bestCustomerId && bestScore >= 0.78) {
      const candidate = await Customer.findOne({
        customerId: bestCustomerId,
        consentStatus: "GRANTED",
      }).lean();
      if (candidate) {
        matchedCustomer = candidate;
        confidence = Number(bestScore.toFixed(3));
      }
    }
  }

  if (matchedCustomer) {
    const suggestedTable = await Table.findOne({ status: "AVAILABLE" }).sort({ tableId: 1 }).lean();

    await DetectionEvent.create({
      eventType: "FACE_MATCH",
      cameraId: "CAM-RECEPTION-01",
      cameraZone: "Reception",
      confidence,
      matchedCustomerId: matchedCustomer.customerId,
      isSimulated: body.isSimulated,
      detectedAt: new Date(),
    });

    emitToRoles(["RECEPTION"], "customer:arrival", {
      customer: matchedCustomer,
      suggestedTable,
      confidence,
      isReturning: true,
      isSimulated: body.isSimulated,
      detectedAt: new Date().toISOString(),
    });

    await createAndEmitNotification({
      title: `Returning Customer: ${matchedCustomer.name || matchedCustomer.customerId}`,
      message: `${matchedCustomer.customerId} • ${matchedCustomer.totalVisits} past visits • Fav: ${
        matchedCustomer.favouriteDishes?.[0] || "N/A"
      }`,
      category: "RETURNING_CUSTOMER",
      severity: "success",
      targetRoles: ["RECEPTION"],
      isSimulated: body.isSimulated,
      payload: {
        customerId: matchedCustomer.customerId,
        suggestedTableId: suggestedTable?.tableId,
      },
    });

    res.json({
      success: true,
      matched: true,
      confidence,
      data: {
        customer: matchedCustomer,
        suggestedTable,
      },
    });
    return;
  }

  res.json({
    success: true,
    matched: false,
    message: "No consented biometric match found. Create a new profile or use QR/Customer ID.",
  });
});

async function getActiveSeatedVisit(customerObjId: unknown) {
  return Visit.findOne({
    customer: customerObjId,
    status: { $in: ["SEATED", "ORDERING", "DINING", "CHECKOUT"] },
    tableId: { $exists: true, $nin: [null, ""] },
  }).lean();
}

async function getCustomerRecentOrders(customerObjId: unknown, limit = 3) {
  const orders = await Order.find({ customer: customerObjId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  if (!orders.length) return [];
  const orderIds = orders.map((o) => o._id);
  const items = await OrderItem.find({ order: { $in: orderIds } }).lean();
  const map = new Map<string, string[]>();
  for (const it of items) {
    const k = it.order.toString();
    map.set(k, [...(map.get(k) || []), `${it.quantity}× ${it.name}`]);
  }
  return orders.map((o) => ({
    orderId: o.orderId,
    branchName: o.branchName || "SmartServe Flagship",
    createdAt: o.createdAt,
    total: o.total,
    items: map.get(o._id.toString()) || [],
  }));
}

async function ensureWaitingVisitAndHistory(params: {
  customer: { _id: unknown; customerId: string; name?: string; totalVisits: number; lastBranchName?: string; favouriteDishes?: string[]; snapshotUrl?: string };
  isReturning: boolean;
  isSimulated: boolean;
  branchId?: string;
  branchName?: string;
}) {
  const { customer, isReturning, isSimulated, branchId = "BR-01", branchName = "SmartServe Flagship" } = params;

  // Check if customer already has an active (waiting or seated) visit
  let visit = await Visit.findOne({
    customer: customer._id,
    status: { $in: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT"] },
  });

  let createdNewWaiting = false;
  if (!visit) {
    const visitId = await generateVisitId();
    visit = await Visit.create({
      visitId,
      customer: customer._id,
      customerId: customer.customerId,
      guestName: customer.name || `Visitor ${customer.customerId}`,
      partySize: 2,
      status: "WAITING",
      source: isSimulated ? "DEMO" : "AI_CAMERA",
      isReturning,
      branchId,
      branchName,
      arrivalTime: new Date(),
    });
    createdNewWaiting = true;
    emitToAllStaff("visit:updated", visit);
  }

  let previousOrders: Array<{ orderId: string; branchName?: string; createdAt: Date; total: number; items: string[] }> = [];
  if (isReturning && visit.status === "WAITING") {
    const orders = await Order.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(2).lean();
    const orderIds = orders.map((o) => o._id);
    const items = await OrderItem.find({ order: { $in: orderIds } }).lean();
    const map = new Map<string, string[]>();
    for (const it of items) {
      const k = it.order.toString();
      map.set(k, [...(map.get(k) || []), `${it.quantity}× ${it.name}`]);
    }
    previousOrders = orders.map((o) => ({
      orderId: o.orderId,
      branchName: o.branchName || "SmartServe Flagship",
      createdAt: o.createdAt,
      total: o.total,
      items: map.get(o._id.toString()) || [],
    }));
  }

  if (createdNewWaiting && visit.status === "WAITING") {
    emitToAllStaff("staff:waiting-arrival", {
      visitId: visit.visitId,
      customerId: customer.customerId,
      guestName: customer.name || `Visitor ${customer.customerId}`,
      snapshotUrl: customer.snapshotUrl,
      isReturning,
      totalVisits: customer.totalVisits,
      lastBranchName: customer.lastBranchName || branchName,
      favouriteDishes: customer.favouriteDishes || [],
      previousOrders,
      arrivalTime: visit.arrivalTime,
    });
  }

  return { visit, previousOrders };
}

export const detectOrSaveFace = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof faceDetectOrSaveSchema>;
  const now = new Date();

  const biometrics = await CustomerBiometric.find({ active: true })
    .select("+encryptedTemplate +iv +authTag")
    .lean();

  let bestScore = 0;
  let bestCustomerId: string | null = null;
  let bestStoredEmbedding: number[] | null = null;
  let bestBioId: unknown = null;
  for (const bio of biometrics) {
    try {
      const stored = decryptEmbedding(bio.encryptedTemplate, bio.iv, bio.authTag);
      if (stored.length !== body.embedding.length) continue;
      const score = cosineSimilarity(body.embedding, stored);
      if (score > bestScore) {
        bestScore = score;
        bestCustomerId = bio.customerId;
        bestStoredEmbedding = stored;
        bestBioId = bio._id;
      }
    } catch {
      // skip invalid or incompatible template
    }
  }

  if (bestCustomerId && bestScore >= body.threshold) {
    const customer = await Customer.findOne({ customerId: bestCustomerId });
    if (customer) {
      const confidence = Number(bestScore.toFixed(3));
      const previousOrders = await getCustomerRecentOrders(customer._id, 3);

      // If this customer already has a table assigned, skip face capturing/logging/popup
      const seatedVisit = await getActiveSeatedVisit(customer._id);
      if (seatedVisit) {
        res.json({
          success: true,
          status: "ALREADY_SEATED",
          matched: true,
          skipped: true,
          confidence,
          data: {
            customer: customer.toObject(),
            tableId: seatedVisit.tableId,
            visitId: seatedVisit.visitId,
            firstDetectedAt: customer.createdAt,
            previousDetectedAt: customer.lastVisitDate || customer.createdAt,
            currentDetectedAt: now,
            previousOrders,
          },
        });
        return;
      }

      // Capture previous sighting before recording the new one
      const previousEvent = await DetectionEvent.findOne({
        eventType: "FACE_MATCH",
        matchedCustomerId: customer.customerId,
      })
        .sort({ detectedAt: -1 })
        .lean();

      const previousDetectedAt =
        previousEvent?.detectedAt || customer.lastVisitDate || customer.createdAt;
      const previousVisitDate = customer.lastVisitDate || customer.createdAt;

      // Blend stored template slightly toward new sighting for lighting/angle stability
      if (bestStoredEmbedding && bestBioId && bestScore >= 0.85) {
        const blended = bestStoredEmbedding.map((v, i) =>
          Number((0.85 * v + 0.15 * body.embedding[i]).toFixed(4))
        );
        const reEncrypted = encryptEmbedding(blended);
        await CustomerBiometric.findByIdAndUpdate(bestBioId, reEncrypted);
      }

      // Throttle DB writes for the same face standing continuously in front of the webcam
      const cooldownKey = `face:sighting:${customer.customerId}`;
      const isCoolingDown = await cacheExists(cooldownKey);

      if (!isCoolingDown) {
        await cacheSet(cooldownKey, "1", 45);

        const event = await DetectionEvent.create({
          eventType: "FACE_MATCH",
          trackingId: customer.customerId, // Keep ref ID identical to permanent Customer ID
          cameraId: body.cameraId,
          cameraZone: body.cameraZone,
          confidence,
          matchedCustomerId: customer.customerId,
          isSimulated: body.isSimulated,
          metadata: {
            isNewFace: false,
            customerName: customer.name,
            previousDetectedAt,
            firstDetectedAt: customer.createdAt,
          },
          detectedAt: now,
        });

        customer.totalVisits += 1;
        customer.lastVisitDate = now;
        await customer.save();

        emitToAllStaff("camera:event", event);
        emitToRoles(["RECEPTION"], "customer:arrival", {
          customer: customer.toObject(),
          confidence,
          isReturning: true,
          isSimulated: body.isSimulated,
          detectedAt: now.toISOString(),
        });
      }

      const waitingInfo = await ensureWaitingVisitAndHistory({
        customer: customer.toObject(),
        isReturning: true,
        isSimulated: body.isSimulated,
      });

      res.json({
        success: true,
        status: "MATCHED",
        matched: true,
        confidence,
        data: {
          customer: customer.toObject(),
          firstDetectedAt: customer.createdAt,
          previousDetectedAt,
          previousVisitDate,
          currentDetectedAt: now,
          deduplicated: isCoolingDown,
          waitingVisitId: waitingInfo.visit.visitId,
          previousOrders: previousOrders.length ? previousOrders : waitingInfo.previousOrders,
        },
      });
      return;
    }
  }

  // New face detected — create permanent Customer profile + encrypted biometric template
  const customerId = await generateCustomerId();
  const qrCodeToken = `QR-${customerId}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  const newCustomer = await Customer.create({
    customerId,
    name: body.name || `Visitor ${customerId}`,
    consentStatus: "GRANTED",
    consentUpdatedAt: now,
    biometricEnrolled: true,
    qrCodeToken,
    totalVisits: 1,
    totalSpending: 0,
    favouriteDishes: [],
    lastVisitDate: now,
    isVip: false,
  });

  const encrypted = encryptEmbedding(body.embedding);
  await CustomerBiometric.create({
    customer: newCustomer._id,
    customerId: newCustomer.customerId,
    ...encrypted,
    modelVersion: "webcam-patch-v1",
    consentTimestamp: now,
    active: true,
  });

  const event = await DetectionEvent.create({
    eventType: "FACE_MATCH",
    trackingId: newCustomer.customerId, // Permanent Customer ID as consistent ref ID
    cameraId: body.cameraId,
    cameraZone: body.cameraZone,
    confidence: 1,
    matchedCustomerId: newCustomer.customerId,
    isSimulated: body.isSimulated,
    metadata: {
      isNewFace: true,
      customerName: newCustomer.name,
    },
    detectedAt: now,
  });

  await cacheSet(`face:sighting:${newCustomer.customerId}`, "1", 30);
  emitToAllStaff("camera:event", event);

  const waitingNew = await ensureWaitingVisitAndHistory({
    customer: newCustomer.toObject(),
    isReturning: false,
    isSimulated: body.isSimulated,
  });

  res.status(201).json({
    success: true,
    status: "NEW_SAVED",
    matched: false,
    confidence: 1,
    data: {
      customer: newCustomer.toObject(),
      firstDetectedAt: now,
      previousDetectedAt: null,
      currentDetectedAt: now,
      waitingVisitId: waitingNew.visit.visitId,
      previousOrders: [],
    },
  });
});

export const detectOrSaveFacesBatch = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof faceDetectOrSaveBatchSchema>;
  const now = new Date();

  const biometrics = await CustomerBiometric.find({ active: true })
    .select("+encryptedTemplate +iv +authTag")
    .lean();

  // Keep decrypted templates in memory for this single batch call
  const decodedPool: Array<{
    bioId: unknown;
    customerId: string;
    embedding: number[];
  }> = [];

  for (const bio of biometrics) {
    try {
      const stored = decryptEmbedding(bio.encryptedTemplate, bio.iv, bio.authTag);
      decodedPool.push({ bioId: bio._id, customerId: bio.customerId, embedding: stored });
    } catch {
      // skip invalid template
    }
  }

  // Ensure two distinct faces in the same frame do not collide onto the same customerId
  const claimedInBatch = new Set<string>();
  const results = [];

  for (let i = 0; i < body.faces.length; i++) {
    const face = body.faces[i];
    const boxIndex = face.boxIndex ?? i;
    const isML128D = face.embedding.length === 128;

    let bestScore = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    let bestCandidate: (typeof decodedPool)[number] | null = null;

    for (const candidate of decodedPool) {
      if (claimedInBatch.has(candidate.customerId)) continue;
      if (candidate.embedding.length !== face.embedding.length) continue;

      if (isML128D) {
        // Industry-standard Euclidean distance for ResNet-128D face descriptors
        const dist = euclideanDistance(face.embedding, candidate.embedding);
        if (dist < bestDistance) {
          bestDistance = dist;
          bestScore = Number(Math.max(0, Math.min(1, 1 - dist / 1.1)).toFixed(3));
          bestCandidate = candidate;
        }
      } else {
        const score = cosineSimilarity(face.embedding, candidate.embedding);
        if (score > bestScore) {
          bestScore = score;
          bestCandidate = candidate;
        }
      }
    }

    const maxDistance = body.isAutoScan ? 0.56 : 0.53;
    const effectiveThreshold = body.isAutoScan ? Math.max(0.66, body.threshold - 0.06) : body.threshold;
    const isMatched = isML128D
      ? Boolean(bestCandidate && bestDistance <= maxDistance)
      : Boolean(bestCandidate && bestScore >= effectiveThreshold);

    console.log(
      isML128D
        ? `[FaceScan ML-128D] box=${boxIndex} best=${bestCandidate?.customerId || "none"} dist=${bestDistance === Number.POSITIVE_INFINITY ? "inf" : bestDistance.toFixed(3)} maxDist=${maxDistance} matched=${isMatched}`
        : `[FaceScan] box=${boxIndex} dim=${face.embedding.length} best=${bestCandidate?.customerId || "none"} score=${bestScore.toFixed(3)} thr=${effectiveThreshold.toFixed(2)}`
    );

    if (isMatched && bestCandidate) {
      claimedInBatch.add(bestCandidate.customerId);
      const customer = await Customer.findOne({ customerId: bestCandidate.customerId });
      if (customer) {
        const confidence = Number(bestScore.toFixed(3));
        const previousOrders = await getCustomerRecentOrders(customer._id, 3);

        // If this customer already has a table assigned, skip face capturing/logging/popup completely!
        const seatedVisit = await getActiveSeatedVisit(customer._id);
        if (seatedVisit) {
          results.push({
            boxIndex,
            status: "ALREADY_SEATED" as const,
            matched: true,
            skipped: true,
            confidence,
            customer: customer.toObject(),
            tableId: seatedVisit.tableId,
            visitId: seatedVisit.visitId,
            firstDetectedAt: customer.createdAt,
            previousDetectedAt: customer.lastVisitDate || customer.createdAt,
            currentDetectedAt: now,
            deduplicated: true,
            previousOrders,
          });
          continue;
        }

        const previousEvent = await DetectionEvent.findOne({
          eventType: "FACE_MATCH",
          matchedCustomerId: customer.customerId,
        })
          .sort({ detectedAt: -1 })
          .lean();

        const previousDetectedAt =
          previousEvent?.detectedAt || customer.lastVisitDate || customer.createdAt;
        const previousVisitDate = customer.lastVisitDate || customer.createdAt;

        const shouldBlend = isML128D ? bestDistance <= 0.42 : bestScore >= 0.8;
        if (shouldBlend) {
          const blended = bestCandidate.embedding.map((v, idx) =>
            Number((0.85 * v + 0.15 * face.embedding[idx]).toFixed(5))
          );
          const reEncrypted = encryptEmbedding(blended);
          await CustomerBiometric.findByIdAndUpdate(bestCandidate.bioId, reEncrypted);
          bestCandidate.embedding = blended;
        }

        const cooldownKey = `face:sighting:${customer.customerId}`;
        const isCoolingDown = await cacheExists(cooldownKey);

        if (!isCoolingDown) {
          await cacheSet(cooldownKey, "1", 45);

          const event = await DetectionEvent.create({
            eventType: "FACE_MATCH",
            trackingId: customer.customerId,
            cameraId: body.cameraId,
            cameraZone: body.cameraZone,
            confidence,
            matchedCustomerId: customer.customerId,
            isSimulated: body.isSimulated,
            metadata: {
              isNewFace: false,
              customerName: customer.name,
              previousDetectedAt,
              firstDetectedAt: customer.createdAt,
              batchCount: body.faces.length,
            },
            detectedAt: now,
          });

          customer.totalVisits += 1;
          customer.lastVisitDate = now;
          customer.lastBranchId = body.branchId;
          customer.lastBranchName = body.branchName;
          if (face.snapshotUrl) customer.snapshotUrl = face.snapshotUrl;
          await customer.save();

          emitToAllStaff("camera:event", event);
          emitToRoles(["RECEPTION"], "customer:arrival", {
            customer: customer.toObject(),
            confidence,
            isReturning: true,
            isSimulated: body.isSimulated,
            detectedAt: now.toISOString(),
          });
        }

        const waitingInfo = await ensureWaitingVisitAndHistory({
          customer: customer.toObject(),
          isReturning: true,
          isSimulated: body.isSimulated,
          branchId: body.branchId,
          branchName: body.branchName,
        });

        results.push({
          boxIndex,
          status: "MATCHED" as const,
          matched: true,
          confidence,
          customer: customer.toObject(),
          firstDetectedAt: customer.createdAt,
          previousDetectedAt,
          previousVisitDate,
          currentDetectedAt: now,
          deduplicated: isCoolingDown,
          waitingVisitId: waitingInfo.visit.visitId,
          previousOrders: previousOrders.length ? previousOrders : waitingInfo.previousOrders,
        });
        continue;
      }
    }

    // Auto-enroll cooldown prevents spamming duplicate new IDs when the same person moves slightly
    const autoEnrollLockKey = `face:new-enroll:${body.cameraId}`;
    const recentlyEnrolled = body.isAutoScan && (await cacheExists(autoEnrollLockKey));
    if (recentlyEnrolled || !body.allowNewEnroll) {
      continue;
    }

    // New distinct face in this frame — save as new Customer + encrypted biometric
    const customerId = await generateCustomerId();
    const qrCodeToken = `QR-${customerId}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const newCustomer = await Customer.create({
      customerId,
      name: face.name || `Visitor ${customerId}`,
      consentStatus: "GRANTED",
      consentUpdatedAt: now,
      biometricEnrolled: true,
      qrCodeToken,
      totalVisits: 1,
      totalSpending: 0,
      favouriteDishes: [],
      lastVisitDate: now,
      lastBranchId: body.branchId,
      lastBranchName: body.branchName,
      snapshotUrl: face.snapshotUrl,
      isVip: false,
    });

    const encrypted = encryptEmbedding(face.embedding);
    const createdBio = await CustomerBiometric.create({
      customer: newCustomer._id,
      customerId: newCustomer.customerId,
      ...encrypted,
      modelVersion:
        face.embedding.length === 128
          ? "faceapi-resnet-128d"
          : face.embedding.length === 60
            ? "webcam-oval-v2"
            : "webcam-patch-v1",
      consentTimestamp: now,
      active: true,
    });

    decodedPool.push({
      bioId: createdBio._id,
      customerId: newCustomer.customerId,
      embedding: face.embedding,
    });
    claimedInBatch.add(newCustomer.customerId);

    const event = await DetectionEvent.create({
      eventType: "FACE_MATCH",
      trackingId: newCustomer.customerId,
      cameraId: body.cameraId,
      cameraZone: body.cameraZone,
      confidence: 1,
      matchedCustomerId: newCustomer.customerId,
      isSimulated: body.isSimulated,
      metadata: {
        isNewFace: true,
        customerName: newCustomer.name,
        batchCount: body.faces.length,
      },
      detectedAt: now,
    });

    await cacheSet(`face:sighting:${newCustomer.customerId}`, "1", 45);
    await cacheSet(`face:new-enroll:${body.cameraId}`, "1", 20);
    emitToAllStaff("camera:event", event);

    const waitingNew = await ensureWaitingVisitAndHistory({
      customer: newCustomer.toObject(),
      isReturning: false,
      isSimulated: body.isSimulated,
      branchId: body.branchId,
      branchName: body.branchName,
    });

    results.push({
      boxIndex,
      status: "NEW_SAVED" as const,
      matched: false,
      confidence: 1,
      customer: newCustomer.toObject(),
      firstDetectedAt: now,
      previousDetectedAt: null,
      currentDetectedAt: now,
      deduplicated: false,
      waitingVisitId: waitingNew.visit.visitId,
      previousOrders: [],
    });
  }

  res.status(200).json({
    success: true,
    count: results.length,
    data: results,
  });
});

export const getRecentDetections = asyncHandler(async (_req: Request, res: Response) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [events, entryToday, exitToday] = await Promise.all([
    DetectionEvent.find().sort({ detectedAt: -1 }).limit(30).lean(),
    DetectionEvent.countDocuments({
      eventType: "PERSON_ENTRY",
      detectedAt: { $gte: startOfDay },
    }),
    DetectionEvent.countDocuments({
      eventType: "PERSON_EXIT",
      detectedAt: { $gte: startOfDay },
    }),
  ]);

  res.json({
    success: true,
    data: {
      events,
      stats: {
        totalIncoming: entryToday,
        totalOutgoing: exitToday,
        currentOccupancy: Math.max(0, entryToday - exitToday),
      },
    },
  });
});
