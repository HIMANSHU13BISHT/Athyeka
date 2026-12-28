"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRecentDetections = exports.detectOrSaveFacesBatch = exports.detectOrSaveFace = exports.matchFace = exports.ingestGestureEvent = exports.ingestDetectionEvent = exports.faceDetectOrSaveBatchSchema = exports.faceDetectOrSaveSchema = exports.faceMatchSchema = exports.gestureEventSchema = exports.detectionEventSchema = void 0;
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const DetectionEvent_1 = require("../models/DetectionEvent");
const Customer_1 = require("../models/Customer");
const CustomerBiometric_1 = require("../models/CustomerBiometric");
const ServiceRequest_1 = require("../models/ServiceRequest");
const Table_1 = require("../models/Table");
const Visit_1 = require("../models/Visit");
const redis_1 = require("../config/redis");
const biometricCrypto_1 = require("../services/biometricCrypto");
const idGenerator_1 = require("../services/idGenerator");
const Order_1 = require("../models/Order");
const OrderItem_1 = require("../models/OrderItem");
const notificationService_1 = require("../services/notificationService");
const sockets_1 = require("../sockets");
const errorHandler_1 = require("../middleware/errorHandler");
exports.detectionEventSchema = zod_1.z.object({
    eventType: zod_1.z.enum(["PERSON_ENTRY", "PERSON_EXIT"]),
    trackingId: zod_1.z.string().min(1),
    cameraId: zod_1.z.string().default("CAM-ENTRANCE-01"),
    cameraZone: zod_1.z.string().default("Entrance"),
    confidence: zod_1.z.number().min(0).max(1).default(0.9),
    isSimulated: zod_1.z.boolean().default(false),
    metadata: zod_1.z.record(zod_1.z.unknown()).optional(),
});
exports.gestureEventSchema = zod_1.z.object({
    gestureType: zod_1.z.enum(["WAVING", "RAISED_HAND", "THUMBS_UP"]),
    tableId: zod_1.z.string().default("T-05"),
    cameraId: zod_1.z.string().default("CAM-FLOOR-01"),
    confidence: zod_1.z.number().min(0).max(1).default(0.88),
    confirmedFrames: zod_1.z.number().int().min(1).default(4),
    isSimulated: zod_1.z.boolean().default(false),
    customerId: zod_1.z.string().optional(),
});
exports.faceMatchSchema = zod_1.z.object({
    embedding: zod_1.z.array(zod_1.z.number()).optional(),
    customerIdHint: zod_1.z.string().optional(), // Used in consented demo mode
    isSimulated: zod_1.z.boolean().default(false),
    consentVerified: zod_1.z.boolean().default(true),
});
exports.faceDetectOrSaveSchema = zod_1.z.object({
    embedding: zod_1.z.array(zod_1.z.number()).min(8),
    name: zod_1.z.string().trim().optional(),
    cameraId: zod_1.z.string().default("CAM-ENTRANCE-01"),
    cameraZone: zod_1.z.string().default("Webcam"),
    threshold: zod_1.z.number().min(0.5).max(0.99).default(0.72),
    isAutoScan: zod_1.z.boolean().default(false),
    allowNewEnroll: zod_1.z.boolean().default(true),
    isSimulated: zod_1.z.boolean().default(false),
});
exports.faceDetectOrSaveBatchSchema = zod_1.z.object({
    faces: zod_1.z
        .array(zod_1.z.object({
        embedding: zod_1.z.array(zod_1.z.number()).min(8),
        name: zod_1.z.string().trim().optional(),
        boxIndex: zod_1.z.number().int().min(0).optional(),
        snapshotUrl: zod_1.z.string().optional(),
    }))
        .min(1)
        .max(6),
    cameraId: zod_1.z.string().default("CAM-ENTRANCE-01"),
    cameraZone: zod_1.z.string().default("Webcam"),
    branchId: zod_1.z.string().default("BR-01"),
    branchName: zod_1.z.string().default("SmartServe Flagship"),
    threshold: zod_1.z.number().min(0.5).max(0.99).default(0.72),
    isAutoScan: zod_1.z.boolean().default(false),
    allowNewEnroll: zod_1.z.boolean().default(true),
    isSimulated: zod_1.z.boolean().default(false),
});
exports.ingestDetectionEvent = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    // Prevent duplicate counting of same tracking ID per direction
    const dedupKey = `track:${body.cameraId}:${body.eventType}:${body.trackingId}`;
    if (await (0, redis_1.cacheExists)(dedupKey)) {
        res.json({
            success: true,
            duplicate: true,
            message: `Tracking ID ${body.trackingId} already counted for ${body.eventType}`,
        });
        return;
    }
    await (0, redis_1.cacheSet)(dedupKey, "1", 300);
    const event = await DetectionEvent_1.DetectionEvent.create({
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
    (0, sockets_1.emitToAllStaff)("camera:event", event);
    (0, sockets_1.emitToAllStaff)("analytics:refresh", { reason: "detection_event" });
    if (body.eventType === "PERSON_ENTRY") {
        await (0, notificationService_1.createAndEmitNotification)({
            title: body.isSimulated ? "Customer Arrival (Simulated)" : "Customer Arrival Detected",
            message: `Person ${body.trackingId} entered via ${body.cameraZone} (${Math.round(body.confidence * 100)}% confidence)`,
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
exports.ingestGestureEvent = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    // Cooldown check to prevent repeated alerts from same table + gesture
    const cooldownKey = `gesture:cooldown:${body.tableId}:${body.gestureType}`;
    if (await (0, redis_1.cacheExists)(cooldownKey)) {
        res.json({
            success: true,
            cooldown: true,
            message: `Gesture ${body.gestureType} on ${body.tableId} suppressed by cooldown`,
        });
        return;
    }
    await (0, redis_1.cacheSet)(cooldownKey, "1", 15);
    const table = await Table_1.Table.findOne({ tableId: body.tableId });
    const visit = table?.currentVisit ? await Visit_1.Visit.findById(table.currentVisit) : null;
    const customer = body.customerId
        ? await Customer_1.Customer.findOne({ customerId: body.customerId })
        : visit?.customer
            ? await Customer_1.Customer.findById(visit.customer)
            : null;
    const event = await DetectionEvent_1.DetectionEvent.create({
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
    const requestId = await (0, idGenerator_1.generateRequestId)();
    const serviceRequest = await ServiceRequest_1.ServiceRequest.create({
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
    (0, sockets_1.emitToAllStaff)("camera:event", event);
    (0, sockets_1.emitToAllStaff)("service-request:new", serviceRequest);
    await (0, notificationService_1.createAndEmitNotification)({
        title: body.isSimulated
            ? `Gesture Alert: ${body.gestureType.replace("_", " ")} (Demo)`
            : `CUSTOMER NEEDS ASSISTANCE — ${body.tableId}`,
        message: `Table ${body.tableId}${serviceRequest.customerId ? ` • Customer ${serviceRequest.customerId}` : ""} • Gesture: ${body.gestureType.replace("_", " ")} (${Math.round(body.confidence * 100)}%)`,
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
exports.matchFace = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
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
        const candidate = await Customer_1.Customer.findOne({
            customerId: body.customerIdHint,
            consentStatus: "GRANTED",
        }).lean();
        if (candidate) {
            matchedCustomer = candidate;
            confidence = 0.94;
        }
    }
    else if (body.embedding && body.embedding.length > 0) {
        const biometrics = await CustomerBiometric_1.CustomerBiometric.find({ active: true })
            .select("+encryptedTemplate +iv +authTag")
            .lean();
        let bestScore = 0;
        let bestCustomerId = null;
        for (const bio of biometrics) {
            try {
                const stored = (0, biometricCrypto_1.decryptEmbedding)(bio.encryptedTemplate, bio.iv, bio.authTag);
                const score = (0, biometricCrypto_1.cosineSimilarity)(body.embedding, stored);
                if (score > bestScore) {
                    bestScore = score;
                    bestCustomerId = bio.customerId;
                }
            }
            catch {
                // skip corrupted template
            }
        }
        if (bestCustomerId && bestScore >= 0.78) {
            const candidate = await Customer_1.Customer.findOne({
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
        const suggestedTable = await Table_1.Table.findOne({ status: "AVAILABLE" }).sort({ tableId: 1 }).lean();
        await DetectionEvent_1.DetectionEvent.create({
            eventType: "FACE_MATCH",
            cameraId: "CAM-RECEPTION-01",
            cameraZone: "Reception",
            confidence,
            matchedCustomerId: matchedCustomer.customerId,
            isSimulated: body.isSimulated,
            detectedAt: new Date(),
        });
        (0, sockets_1.emitToRoles)(["RECEPTION"], "customer:arrival", {
            customer: matchedCustomer,
            suggestedTable,
            confidence,
            isReturning: true,
            isSimulated: body.isSimulated,
            detectedAt: new Date().toISOString(),
        });
        await (0, notificationService_1.createAndEmitNotification)({
            title: `Returning Customer: ${matchedCustomer.name || matchedCustomer.customerId}`,
            message: `${matchedCustomer.customerId} • ${matchedCustomer.totalVisits} past visits • Fav: ${matchedCustomer.favouriteDishes?.[0] || "N/A"}`,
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
async function getActiveSeatedVisit(customerObjId) {
    return Visit_1.Visit.findOne({
        customer: customerObjId,
        status: { $in: ["SEATED", "ORDERING", "DINING", "CHECKOUT"] },
        tableId: { $exists: true, $nin: [null, ""] },
    }).lean();
}
async function getCustomerRecentOrders(customerObjId, limit = 3) {
    const orders = await Order_1.Order.find({ customer: customerObjId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
    if (!orders.length)
        return [];
    const orderIds = orders.map((o) => o._id);
    const items = await OrderItem_1.OrderItem.find({ order: { $in: orderIds } }).lean();
    const map = new Map();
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
async function ensureWaitingVisitAndHistory(params) {
    const { customer, isReturning, isSimulated, branchId = "BR-01", branchName = "SmartServe Flagship" } = params;
    // Check if customer already has an active (waiting or seated) visit
    let visit = await Visit_1.Visit.findOne({
        customer: customer._id,
        status: { $in: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT"] },
    });
    let createdNewWaiting = false;
    if (!visit) {
        const visitId = await (0, idGenerator_1.generateVisitId)();
        visit = await Visit_1.Visit.create({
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
        (0, sockets_1.emitToAllStaff)("visit:updated", visit);
    }
    let previousOrders = [];
    if (isReturning && visit.status === "WAITING") {
        const orders = await Order_1.Order.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(2).lean();
        const orderIds = orders.map((o) => o._id);
        const items = await OrderItem_1.OrderItem.find({ order: { $in: orderIds } }).lean();
        const map = new Map();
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
        (0, sockets_1.emitToAllStaff)("staff:waiting-arrival", {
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
exports.detectOrSaveFace = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const now = new Date();
    const biometrics = await CustomerBiometric_1.CustomerBiometric.find({ active: true })
        .select("+encryptedTemplate +iv +authTag")
        .lean();
    let bestScore = 0;
    let bestCustomerId = null;
    let bestStoredEmbedding = null;
    let bestBioId = null;
    for (const bio of biometrics) {
        try {
            const stored = (0, biometricCrypto_1.decryptEmbedding)(bio.encryptedTemplate, bio.iv, bio.authTag);
            if (stored.length !== body.embedding.length)
                continue;
            const score = (0, biometricCrypto_1.cosineSimilarity)(body.embedding, stored);
            if (score > bestScore) {
                bestScore = score;
                bestCustomerId = bio.customerId;
                bestStoredEmbedding = stored;
                bestBioId = bio._id;
            }
        }
        catch {
            // skip invalid or incompatible template
        }
    }
    if (bestCustomerId && bestScore >= body.threshold) {
        const customer = await Customer_1.Customer.findOne({ customerId: bestCustomerId });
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
            const previousEvent = await DetectionEvent_1.DetectionEvent.findOne({
                eventType: "FACE_MATCH",
                matchedCustomerId: customer.customerId,
            })
                .sort({ detectedAt: -1 })
                .lean();
            const previousDetectedAt = previousEvent?.detectedAt || customer.lastVisitDate || customer.createdAt;
            const previousVisitDate = customer.lastVisitDate || customer.createdAt;
            // Blend stored template slightly toward new sighting for lighting/angle stability
            if (bestStoredEmbedding && bestBioId && bestScore >= 0.85) {
                const blended = bestStoredEmbedding.map((v, i) => Number((0.85 * v + 0.15 * body.embedding[i]).toFixed(4)));
                const reEncrypted = (0, biometricCrypto_1.encryptEmbedding)(blended);
                await CustomerBiometric_1.CustomerBiometric.findByIdAndUpdate(bestBioId, reEncrypted);
            }
            // Throttle DB writes for the same face standing continuously in front of the webcam
            const cooldownKey = `face:sighting:${customer.customerId}`;
            const isCoolingDown = await (0, redis_1.cacheExists)(cooldownKey);
            if (!isCoolingDown) {
                await (0, redis_1.cacheSet)(cooldownKey, "1", 45);
                const event = await DetectionEvent_1.DetectionEvent.create({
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
                (0, sockets_1.emitToAllStaff)("camera:event", event);
                (0, sockets_1.emitToRoles)(["RECEPTION"], "customer:arrival", {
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
    const customerId = await (0, idGenerator_1.generateCustomerId)();
    const qrCodeToken = `QR-${customerId}-${crypto_1.default.randomBytes(4).toString("hex").toUpperCase()}`;
    const newCustomer = await Customer_1.Customer.create({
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
    const encrypted = (0, biometricCrypto_1.encryptEmbedding)(body.embedding);
    await CustomerBiometric_1.CustomerBiometric.create({
        customer: newCustomer._id,
        customerId: newCustomer.customerId,
        ...encrypted,
        modelVersion: "webcam-patch-v1",
        consentTimestamp: now,
        active: true,
    });
    const event = await DetectionEvent_1.DetectionEvent.create({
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
    await (0, redis_1.cacheSet)(`face:sighting:${newCustomer.customerId}`, "1", 30);
    (0, sockets_1.emitToAllStaff)("camera:event", event);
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
exports.detectOrSaveFacesBatch = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const now = new Date();
    const biometrics = await CustomerBiometric_1.CustomerBiometric.find({ active: true })
        .select("+encryptedTemplate +iv +authTag")
        .lean();
    // Keep decrypted templates in memory for this single batch call
    const decodedPool = [];
    for (const bio of biometrics) {
        try {
            const stored = (0, biometricCrypto_1.decryptEmbedding)(bio.encryptedTemplate, bio.iv, bio.authTag);
            decodedPool.push({ bioId: bio._id, customerId: bio.customerId, embedding: stored });
        }
        catch {
            // skip invalid template
        }
    }
    // Ensure two distinct faces in the same frame do not collide onto the same customerId
    const claimedInBatch = new Set();
    const results = [];
    for (let i = 0; i < body.faces.length; i++) {
        const face = body.faces[i];
        const boxIndex = face.boxIndex ?? i;
        const isML128D = face.embedding.length === 128;
        let bestScore = 0;
        let bestDistance = Number.POSITIVE_INFINITY;
        let bestCandidate = null;
        for (const candidate of decodedPool) {
            if (claimedInBatch.has(candidate.customerId))
                continue;
            if (candidate.embedding.length !== face.embedding.length)
                continue;
            if (isML128D) {
                // Industry-standard Euclidean distance for ResNet-128D face descriptors
                const dist = (0, biometricCrypto_1.euclideanDistance)(face.embedding, candidate.embedding);
                if (dist < bestDistance) {
                    bestDistance = dist;
                    bestScore = Number(Math.max(0, Math.min(1, 1 - dist / 1.1)).toFixed(3));
                    bestCandidate = candidate;
                }
            }
            else {
                const score = (0, biometricCrypto_1.cosineSimilarity)(face.embedding, candidate.embedding);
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
        console.log(isML128D
            ? `[FaceScan ML-128D] box=${boxIndex} best=${bestCandidate?.customerId || "none"} dist=${bestDistance === Number.POSITIVE_INFINITY ? "inf" : bestDistance.toFixed(3)} maxDist=${maxDistance} matched=${isMatched}`
            : `[FaceScan] box=${boxIndex} dim=${face.embedding.length} best=${bestCandidate?.customerId || "none"} score=${bestScore.toFixed(3)} thr=${effectiveThreshold.toFixed(2)}`);
        if (isMatched && bestCandidate) {
            claimedInBatch.add(bestCandidate.customerId);
            const customer = await Customer_1.Customer.findOne({ customerId: bestCandidate.customerId });
            if (customer) {
                const confidence = Number(bestScore.toFixed(3));
                const previousOrders = await getCustomerRecentOrders(customer._id, 3);
                // If this customer already has a table assigned, skip face capturing/logging/popup completely!
                const seatedVisit = await getActiveSeatedVisit(customer._id);
                if (seatedVisit) {
                    results.push({
                        boxIndex,
                        status: "ALREADY_SEATED",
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
                const previousEvent = await DetectionEvent_1.DetectionEvent.findOne({
                    eventType: "FACE_MATCH",
                    matchedCustomerId: customer.customerId,
                })
                    .sort({ detectedAt: -1 })
                    .lean();
                const previousDetectedAt = previousEvent?.detectedAt || customer.lastVisitDate || customer.createdAt;
                const previousVisitDate = customer.lastVisitDate || customer.createdAt;
                const shouldBlend = isML128D ? bestDistance <= 0.42 : bestScore >= 0.8;
                if (shouldBlend) {
                    const blended = bestCandidate.embedding.map((v, idx) => Number((0.85 * v + 0.15 * face.embedding[idx]).toFixed(5)));
                    const reEncrypted = (0, biometricCrypto_1.encryptEmbedding)(blended);
                    await CustomerBiometric_1.CustomerBiometric.findByIdAndUpdate(bestCandidate.bioId, reEncrypted);
                    bestCandidate.embedding = blended;
                }
                const cooldownKey = `face:sighting:${customer.customerId}`;
                const isCoolingDown = await (0, redis_1.cacheExists)(cooldownKey);
                if (!isCoolingDown) {
                    await (0, redis_1.cacheSet)(cooldownKey, "1", 45);
                    const event = await DetectionEvent_1.DetectionEvent.create({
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
                    if (face.snapshotUrl)
                        customer.snapshotUrl = face.snapshotUrl;
                    await customer.save();
                    (0, sockets_1.emitToAllStaff)("camera:event", event);
                    (0, sockets_1.emitToRoles)(["RECEPTION"], "customer:arrival", {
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
                    status: "MATCHED",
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
        const recentlyEnrolled = body.isAutoScan && (await (0, redis_1.cacheExists)(autoEnrollLockKey));
        if (recentlyEnrolled || !body.allowNewEnroll) {
            continue;
        }
        // New distinct face in this frame — save as new Customer + encrypted biometric
        const customerId = await (0, idGenerator_1.generateCustomerId)();
        const qrCodeToken = `QR-${customerId}-${crypto_1.default.randomBytes(4).toString("hex").toUpperCase()}`;
        const newCustomer = await Customer_1.Customer.create({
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
        const encrypted = (0, biometricCrypto_1.encryptEmbedding)(face.embedding);
        const createdBio = await CustomerBiometric_1.CustomerBiometric.create({
            customer: newCustomer._id,
            customerId: newCustomer.customerId,
            ...encrypted,
            modelVersion: face.embedding.length === 128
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
        const event = await DetectionEvent_1.DetectionEvent.create({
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
        await (0, redis_1.cacheSet)(`face:sighting:${newCustomer.customerId}`, "1", 45);
        await (0, redis_1.cacheSet)(`face:new-enroll:${body.cameraId}`, "1", 20);
        (0, sockets_1.emitToAllStaff)("camera:event", event);
        const waitingNew = await ensureWaitingVisitAndHistory({
            customer: newCustomer.toObject(),
            isReturning: false,
            isSimulated: body.isSimulated,
            branchId: body.branchId,
            branchName: body.branchName,
        });
        results.push({
            boxIndex,
            status: "NEW_SAVED",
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
exports.getRecentDetections = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const [events, entryToday, exitToday] = await Promise.all([
        DetectionEvent_1.DetectionEvent.find().sort({ detectedAt: -1 }).limit(30).lean(),
        DetectionEvent_1.DetectionEvent.countDocuments({
            eventType: "PERSON_ENTRY",
            detectedAt: { $gte: startOfDay },
        }),
        DetectionEvent_1.DetectionEvent.countDocuments({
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
