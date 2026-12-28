"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  Camera,
  CameraOff,
  Activity,
  Users,
  LogIn,
  LogOut,
  Sparkles,
  Hand,
  ScanFace,
  UserCheck,
  UserPlus,
  Clock,
} from "lucide-react";
import { AI_SERVICE_URL, apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { Customer, DetectionEvent } from "@/lib/types";
import { formatCurrency, timeAgo } from "@/lib/utils";

interface PrevOrderSummary {
  orderId: string;
  branchName?: string;
  createdAt: string;
  total: number;
  items: string[];
}

interface FaceScanResult {
  boxIndex?: number;
  status: "NEW_SAVED" | "MATCHED" | "ALREADY_SEATED";
  confidence: number;
  customer: Customer;
  tableId?: string;
  visitId?: string;
  firstDetectedAt?: string | null;
  previousDetectedAt: string | null;
  previousVisitDate?: string | null;
  currentDetectedAt: string;
  previousOrders?: PrevOrderSummary[];
}

interface DetectedBox {
  x: number;
  y: number;
  width: number;
  height: number;
  landmarks?: Array<{ x: number; y: number }>;
}

type FaceApiModule = typeof import("@vladmandic/face-api");

function captureFaceThumbnail(video: HTMLVideoElement, box: DetectedBox): string | undefined {
  try {
    const off = document.createElement("canvas");
    off.width = 96;
    off.height = 96;
    const ctx = off.getContext("2d");
    if (!ctx) return undefined;
    const padX = box.width * 0.15;
    const padY = box.height * 0.15;
    const sx = Math.max(0, box.x - padX);
    const sy = Math.max(0, box.y - padY);
    const sw = Math.min((video.videoWidth || 640) - sx, box.width + padX * 2);
    const sh = Math.min((video.videoHeight || 360) - sy, box.height + padY * 2);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 96, 96);
    return off.toDataURL("image/jpeg", 0.72);
  } catch {
    return undefined;
  }
}

function formatDateTime(input?: string | Date | null): string {
  if (!input) return "—";
  const d = new Date(input);
  return d.toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * Validates that a bounding box contains a complete human face (not background/wall/half-face)
 * using frame-margin bounds, aspect ratio, inner-oval contrast, and YCbCr skin-tone ratio.
 */
function checkFullFaceQuality(
  video: HTMLVideoElement,
  box: DetectedBox
): { ok: boolean; reason?: string } {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 360;

  if (box.width < 80 || box.height < 80) {
    return { ok: false, reason: "Face too far/small — move closer." };
  }

  // Reject half/clipped faces touching frame borders
  const marginX = vw * 0.03;
  const marginY = vh * 0.03;
  if (
    box.x < marginX ||
    box.y < marginY ||
    box.x + box.width > vw - marginX ||
    box.y + box.height > vh - marginY
  ) {
    return { ok: false, reason: "Partial/half face detected — keep full face inside frame." };
  }

  // Reject strongly skewed or half-cut aspect ratios
  const ratio = box.width / box.height;
  if (ratio < 0.6 || ratio > 1.45) {
    return { ok: false, reason: "Partial face angle — look straight at camera." };
  }

  // Sample inner face oval to reject walls, ceilings, empty chairs, or dark frames
  const size = 24;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const ctx = off.getContext("2d");
  if (!ctx) return { ok: false, reason: "Canvas unavailable." };

  const sx = box.x + box.width * 0.16;
  const sy = box.y + box.height * 0.12;
  const sw = box.width * 0.68;
  const sh = box.height * 0.74;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  let ovalCount = 0;
  let skinCount = 0;
  const lumas: number[] = [];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size - 0.5;
      const ny = (y + 0.5) / size - 0.5;
      if ((nx / 0.42) ** 2 + (ny / 0.48) ** 2 > 1) continue; // Ignore background corners

      const idx = (y * size + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      ovalCount++;
      lumas.push(yVal);
      // Relaxed YCbCr bounds for indoor cool LED / backlit webcams while still rejecting walls & ceilings
      if (yVal > 35 && cb >= 70 && cb <= 135 && cr >= 128 && cr <= 182) {
        skinCount++;
      }
    }
  }

  if (ovalCount === 0) return { ok: false, reason: "No face region found." };
  const mean = lumas.reduce((a, b) => a + b, 0) / lumas.length;
  const std = Math.sqrt(lumas.reduce((a, b) => a + (b - mean) ** 2, 0) / lumas.length);
  const skinRatio = skinCount / ovalCount;

  if (std < 10) {
    return { ok: false, reason: "Flat background detected — no human face found." };
  }
  if (skinRatio < 0.14) {
    return { ok: false, reason: "Only background/object detected — center your full face." };
  }
  return { ok: true };
}

/**
 * Extracts a shift-invariant, illumination-normalized 60D inner-face-only descriptor (webcam-oval-v2).
 * Uses area-averaged downsampling + 3x3 smoothing + elliptical face mask so small head movements,
 * glasses shifts, and background changes do NOT flip the Customer ID.
 * Components: 6x6 blurred oval luminance (36) + 6 row profile + 6 col profile + 2x2 RGB means (12) = 60.
 */
function extractFaceEmbedding(video: HTMLVideoElement, box: DetectedBox): number[] {
  const workSize = 24;
  const off = document.createElement("canvas");
  off.width = workSize;
  off.height = workSize;
  const ctx = off.getContext("2d");
  if (!ctx) return [];

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Tight inner face crop (excludes ceiling, wall, chair, and outer hair)
  const sx = box.x + box.width * 0.17;
  const sy = box.y + box.height * 0.14;
  const sw = box.width * 0.66;
  const sh = box.height * 0.72;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, workSize, workSize);
  const img = ctx.getImageData(0, 0, workSize, workSize).data;

  // Build luminance & RGB arrays
  const lum = new Float32Array(workSize * workSize);
  for (let i = 0; i < workSize * workSize; i++) {
    const p = i * 4;
    lum[i] = 0.299 * img[p] + 0.587 * img[p + 1] + 0.114 * img[p + 2];
  }

  // Fast 3x3 box blur for tolerance to slight 1-3px head/box shifts
  const blurred = new Float32Array(workSize * workSize);
  for (let y = 0; y < workSize; y++) {
    for (let x = 0; x < workSize; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ny = y + dy;
          const nx = x + dx;
          if (ny >= 0 && ny < workSize && nx >= 0 && nx < workSize) {
            sum += lum[ny * workSize + nx];
            count++;
          }
        }
      }
      blurred[y * workSize + x] = sum / count;
    }
  }

  // Compute inner oval mean & std for lighting-invariant normalization
  const innerLum: number[] = [];
  const insideMask = new Uint8Array(workSize * workSize);
  for (let y = 0; y < workSize; y++) {
    for (let x = 0; x < workSize; x++) {
      const nx = (x + 0.5) / workSize - 0.5;
      const ny = (y + 0.5) / workSize - 0.5;
      if ((nx / 0.44) ** 2 + (ny / 0.48) ** 2 <= 1) {
        const idx = y * workSize + x;
        insideMask[idx] = 1;
        innerLum.push(blurred[idx]);
      }
    }
  }

  const mean = innerLum.reduce((a, b) => a + b, 0) / (innerLum.length || 1);
  const std =
    Math.sqrt(innerLum.reduce((a, b) => a + (b - mean) ** 2, 0) / (innerLum.length || 1)) || 1;

  // 1. 6x6 blurred oval-masked luminance grid (36D)
  const grid = 6;
  const cell = workSize / grid;
  const gridFeatures: number[] = [];
  const rowSums = new Array(grid).fill(0);
  const rowCounts = new Array(grid).fill(0);
  const colSums = new Array(grid).fill(0);
  const colCounts = new Array(grid).fill(0);

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let s = 0;
      let c = 0;
      for (let y = Math.floor(gy * cell); y < Math.floor((gy + 1) * cell); y++) {
        for (let x = Math.floor(gx * cell); x < Math.floor((gx + 1) * cell); x++) {
          const idx = y * workSize + x;
          if (!insideMask[idx]) continue;
          const normVal = (blurred[idx] - mean) / std;
          s += normVal;
          c++;
          rowSums[gy] += normVal;
          rowCounts[gy]++;
          colSums[gx] += normVal;
          colCounts[gx]++;
        }
      }
      gridFeatures.push(c > 0 ? s / c : 0);
    }
  }

  // 2. Horizontal row profile (6D) & vertical column profile (6D)
  const rowProfile = rowSums.map((s, i) => (rowCounts[i] > 0 ? (s / rowCounts[i]) * 1.4 : 0));
  const colProfile = colSums.map((s, i) => (colCounts[i] > 0 ? (s / colCounts[i]) * 1.2 : 0));

  // 3. 2x2 normalized RGB means inside the oval (12D) — invariant to small position shifts
  const rgbFeatures: number[] = [];
  const half = workSize / 2;
  for (let qy = 0; qy < 2; qy++) {
    for (let qx = 0; qx < 2; qx++) {
      let rs = 0, gs = 0, bs = 0, c = 0;
      for (let y = qy * half; y < (qy + 1) * half; y++) {
        for (let x = qx * half; x < (qx + 1) * half; x++) {
          const idx = y * workSize + x;
          if (!insideMask[idx]) continue;
          const p = idx * 4;
          const r = img[p], g = img[p + 1], b = img[p + 2];
          const tot = r + g + b || 1;
          rs += r / tot;
          gs += g / tot;
          bs += b / tot;
          c++;
        }
      }
      if (c > 0) {
        rgbFeatures.push((rs / c - 0.333) * 3, (gs / c - 0.333) * 3, (bs / c - 0.333) * 3);
      } else {
        rgbFeatures.push(0, 0, 0);
      }
    }
  }

  return [...gridFeatures, ...rowProfile, ...colProfile, ...rgbFeatures].map((v) =>
    Number(v.toFixed(4))
  );
}

export default function CameraMonitorPage() {
  const { socket } = useSocket();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [streamActive, setStreamActive] = useState(false);
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [demoMode, setDemoMode] = useState(true);
  const [lineYRatio, setLineYRatio] = useState(0.55);
  const [events, setEvents] = useState<DetectionEvent[]>([]);
  const [stats, setStats] = useState({ totalIncoming: 0, totalOutgoing: 0, currentOccupancy: 0 });
  const [camError, setCamError] = useState("");
  const [autoFaceScan, setAutoFaceScan] = useState(true);
  const [scanningFace, setScanningFace] = useState(false);
  const [newFaceName, setNewFaceName] = useState("");
  const [faceResults, setFaceResults] = useState<FaceScanResult[]>([]);
  const [faceStatusMsg, setFaceStatusMsg] = useState("");
  const [mlStatus, setMlStatus] = useState<"loading" | "ready" | "error">("loading");
  const faceApiRef = useRef<FaceApiModule | null>(null);
  const detectedBoxesRef = useRef<DetectedBox[]>([]);
  const unmatchedStreakRef = useRef(0);

  // Load pre-trained ML models (TinyFaceDetector + 68-Landmarks + ResNet-128D) from /models
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const faceapi = await import("@vladmandic/face-api");
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
          faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
          faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
        ]);
        if (!cancelled) {
          faceApiRef.current = faceapi;
          setMlStatus("ready");
        }
      } catch (err) {
        if (!cancelled) {
          setMlStatus("error");
          setFaceStatusMsg(
            err instanceof Error ? `ML model load failed: ${err.message}` : "ML model load failed"
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadDetections = useCallback(async () => {
    try {
      const res = await apiFetch<{
        data: { events: DetectionEvent[]; stats: typeof stats };
      }>("/ai/detections");
      setEvents(res.data.events);
      setStats(res.data.stats);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadDetections();
    fetch(`${AI_SERVICE_URL}/health`)
      .then((r) => setAiOnline(r.ok))
      .catch(() => setAiOnline(false));
  }, [loadDetections]);

  useEffect(() => {
    if (!socket) return;
    const onEvt = (evt: DetectionEvent) => {
      setEvents((prev) => [evt, ...prev].slice(0, 30));
      loadDetections();
    };
    socket.on("camera:event", onEvt);
    return () => {
      socket.off("camera:event", onEvt);
    };
  }, [socket, loadDetections]);

  const startCamera = async () => {
    setCamError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreamActive(true);
    } catch (err) {
      setCamError(
        err instanceof Error
          ? `${err.message}. You can use Demo Simulation Mode below.`
          : "Camera permission denied."
      );
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Draw virtual entry/exit line overlay + face box
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const id = setInterval(() => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const y = canvas.height * lineYRatio;
      ctx.strokeStyle = "#26C6DA";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#26C6DA";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText("VIRTUAL ENTRY / EXIT LINE", 12, y - 8);

      const boxes = detectedBoxesRef.current;
      if (boxes.length > 0 && streamActive) {
        const video = videoRef.current;
        const scaleX = video?.videoWidth ? canvas.width / video.videoWidth : 1;
        const scaleY = video?.videoHeight ? canvas.height / video.videoHeight : 1;

        boxes.forEach((box, idx) => {
          const result = faceResults.find((r) => r.boxIndex === idx) || faceResults[idx];
          const isSeated = result?.status === "ALREADY_SEATED";
          const isMatched = result?.status === "MATCHED";
          const color = isSeated ? "#F59E0B" : isMatched ? "#16A34A" : "#26C6DA";
          const bx = box.x * scaleX;
          const by = box.y * scaleY;
          const bw = box.width * scaleX;
          const bh = box.height * scaleY;

          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(bx, by, bw, bh);
          ctx.fillStyle = color;
          ctx.font = "bold 11px sans-serif";
          const label = result
            ? isSeated
              ? `#${idx + 1} ${result.customer.customerId} (Seated ${result.tableId || ""})`
              : `#${idx + 1} ${result.customer.customerId} (${isMatched ? "Returned" : "New"})`
            : `FACE #${idx + 1}`;
          ctx.fillText(label, bx, Math.max(14, by - 6));

          // Subtle landmark points confirming real 68-point ML alignment
          if (box.landmarks && box.landmarks.length > 0) {
            ctx.fillStyle = "rgba(38, 198, 218, 0.85)";
            for (const pt of box.landmarks) {
              ctx.fillRect(pt.x * scaleX - 1, pt.y * scaleY - 1, 2, 2);
            }
          }
        });
      }
    }, 200);

    return () => clearInterval(id);
  }, [lineYRatio, streamActive, faceResults]);

  const scanAndProcessFace = useCallback(
    async (manual = false) => {
      const video = videoRef.current;
      const faceapi = faceApiRef.current;
      if (!video || !streamActive || video.readyState < 2 || scanningFace) return;

      if (!faceapi || mlStatus !== "ready") {
        if (manual) setFaceStatusMsg("Pre-trained ML models are still loading, please wait...");
        return;
      }

      setScanningFace(true);
      setFaceStatusMsg("");

      try {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 360;

        // Real pre-trained ML pipeline: TinyFaceDetector -> 68 Landmarks -> ResNet-128D Descriptor
        const rawDetections = await faceapi
          .detectAllFaces(
            video,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
          )
          .withFaceLandmarks()
          .withFaceDescriptors();

        // Filter out clipped/partial faces at frame borders & tiny distant background faces
        const valid = rawDetections
          .filter((d) => {
            const b = d.detection.box;
            if (b.width < 60 || b.height < 60) return false;
            const mx = vw * 0.015;
            const my = vh * 0.015;
            if (b.x < mx || b.y < my || b.x + b.width > vw - mx || b.y + b.height > vh - my) {
              return false;
            }
            return true;
          })
          .sort((a, b) => a.detection.box.x - b.detection.box.x)
          .slice(0, 5);

        if (valid.length === 0) {
          detectedBoxesRef.current = [];
          unmatchedStreakRef.current = 0;
          if (manual) {
            setFaceStatusMsg(
              rawDetections.length > 0
                ? "Partial/clipped face detected — keep your full face inside the frame."
                : "No human face detected — backgrounds and objects are ignored by the ML model."
            );
          }
          setScanningFace(false);
          return;
        }

        const boxes: DetectedBox[] = valid.map((d) => ({
          x: d.detection.box.x,
          y: d.detection.box.y,
          width: d.detection.box.width,
          height: d.detection.box.height,
          landmarks: d.landmarks.positions.map((p) => ({ x: p.x, y: p.y })),
        }));
        detectedBoxesRef.current = boxes;

        const payloadFaces = valid.map((d, idx) => ({
          boxIndex: idx,
          embedding: Array.from(d.descriptor).map((v) => Number(v.toFixed(5))),
          snapshotUrl: captureFaceThumbnail(video, boxes[idx]),
          name: valid.length === 1 && newFaceName.trim() ? newFaceName.trim() : undefined,
        }));

        // Require 2 consecutive ML-confirmed frames on auto-scan before enrolling a brand new customer
        const allowNewEnroll = manual || unmatchedStreakRef.current >= 1;

        const res = await apiFetch<{
          success: boolean;
          count: number;
          data: FaceScanResult[];
        }>("/ai/face-detect-or-save-batch", {
          method: "POST",
          body: JSON.stringify({
            faces: payloadFaces,
            cameraId: "CAM-ENTRANCE-01",
            cameraZone: "Webcam",
            isAutoScan: !manual,
            allowNewEnroll,
          }),
        });

        if (res.data && res.data.length > 0) {
          unmatchedStreakRef.current = 0;
          setFaceResults(res.data);
          if (res.data.some((r) => r.status === "NEW_SAVED")) {
            setNewFaceName("");
          }
          loadDetections();
        } else if (!allowNewEnroll) {
          unmatchedStreakRef.current += 1;
          setFaceStatusMsg("ML face detected — confirming before enrolling new profile (1/2)...");
        }
      } catch (err) {
        setFaceStatusMsg(err instanceof Error ? err.message : "ML face scan failed");
      } finally {
        setScanningFace(false);
      }
    },
    [streamActive, scanningFace, mlStatus, newFaceName, loadDetections]
  );

  // Automatic periodic face scan while webcam is active
  useEffect(() => {
    if (!streamActive || !autoFaceScan) return;
    const id = setInterval(() => {
      scanAndProcessFace(false);
    }, 3500);
    return () => clearInterval(id);
  }, [streamActive, autoFaceScan, scanAndProcessFace]);

  const simulateEvent = async (eventType: "PERSON_ENTRY" | "PERSON_EXIT") => {
    const trackingId = `TRK-${Math.floor(1000 + Math.random() * 9000)}`;
    await apiFetch("/ai/detection-events", {
      method: "POST",
      body: JSON.stringify({
        eventType,
        trackingId,
        cameraId: "CAM-ENTRANCE-01",
        cameraZone: "Main Entrance",
        confidence: 0.93,
        isSimulated: true,
      }),
    });
    loadDetections();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            AI Camera Monitoring
          </h1>
          <p className="text-sm text-slate-500">
            YOLO person tracking, duplicate-free visitor counting & virtual line detection
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              mlStatus === "ready"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : mlStatus === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-blue-200 bg-blue-50 text-[#0D47A1]"
            }`}
          >
            <ScanFace className="h-3.5 w-3.5" />
            {mlStatus === "ready"
              ? "ML Model: Ready (ResNet-128D)"
              : mlStatus === "error"
                ? "ML Model Error"
                : "Loading ML Models..."}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              aiOnline
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            AI Service: {aiOnline ? "Connected" : "Demo Fallback Mode"}
          </span>

          {streamActive ? (
            <button
              onClick={stopCamera}
              className="flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <CameraOff className="h-4 w-4" /> Stop Webcam
            </button>
          ) : (
            <button
              onClick={startCamera}
              className="flex items-center gap-1.5 rounded-xl bg-[#1E88E5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Camera className="h-4 w-4" /> Start Laptop Webcam
            </button>
          )}
        </div>
      </div>

      {/* Live Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Total Incoming Today", value: stats.totalIncoming, icon: LogIn, color: "text-emerald-600 bg-emerald-50" },
          { label: "Total Outgoing Today", value: stats.totalOutgoing, icon: LogOut, color: "text-amber-600 bg-amber-50" },
          { label: "Current Occupancy", value: stats.currentOccupancy, icon: Users, color: "text-[#1E88E5] bg-blue-50" },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <p className="text-xs font-semibold text-slate-400">{s.label}</p>
                <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">{s.value}</p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${s.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Video Feed */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          {camError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {camError}
            </div>
          )}

          <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-950">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
            <canvas
              ref={canvasRef}
              width={640}
              height={360}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            {!streamActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                <Camera className="mb-2 h-10 w-10 opacity-50" />
                <p className="text-sm font-medium">Webcam inactive — Click Start Laptop Webcam</p>
                <p className="text-xs opacity-70">Or trigger simulated camera events below</p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-500">Virtual Line Position:</span>
              <input
                type="range"
                min={0.2}
                max={0.8}
                step={0.05}
                value={lineYRatio}
                onChange={(e) => setLineYRatio(Number(e.target.value))}
                className="w-32 accent-[#1E88E5]"
              />
              <span className="text-xs font-mono font-semibold text-slate-600">
                {Math.round(lineYRatio * 100)}%
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={demoMode}
                onChange={(e) => setDemoMode(e.target.checked)}
                className="rounded accent-[#1E88E5]"
              />
              Show Demo Simulation Controls
            </label>
          </div>

          {/* Face Auto-Save & Returning Recognition Controls */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScanFace className="h-4 w-4 text-[#1E88E5]" />
                <span className="text-xs font-bold text-slate-800 dark:text-white">
                  Face Recognition (Auto-Save New / Show Previous Record)
                </span>
              </div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={autoFaceScan}
                  onChange={(e) => setAutoFaceScan(e.target.checked)}
                  className="rounded accent-[#1E88E5]"
                />
                Auto-Scan Face
              </label>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newFaceName}
                onChange={(e) => setNewFaceName(e.target.value)}
                placeholder="Optional name if new face (e.g. Rahul)"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#1E88E5] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                onClick={() => scanAndProcessFace(true)}
                disabled={!streamActive || scanningFace}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#1E88E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1] disabled:opacity-50"
              >
                <ScanFace className="h-3.5 w-3.5" />
                {scanningFace ? "Scanning..." : "Capture & Identify Face"}
              </button>
            </div>

            {faceStatusMsg && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                {faceStatusMsg}
              </p>
            )}

            {faceResults.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {faceResults.length} Face{faceResults.length > 1 ? "s" : ""} Detected in Frame
                </p>
                <div className={`grid grid-cols-1 gap-3 ${faceResults.length > 1 ? "md:grid-cols-2" : ""}`}>
                  {faceResults.map((faceResult, idx) => {
                    const isSeated = faceResult.status === "ALREADY_SEATED";
                    const isMatched = faceResult.status === "MATCHED";
                    return (
                    <div
                      key={`${faceResult.customer.customerId}-${idx}`}
                      className={`rounded-xl border-2 p-3.5 ${
                        isSeated
                          ? "border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30"
                          : isMatched
                            ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                            : "border-[#26C6DA] bg-cyan-50/70 dark:border-cyan-800 dark:bg-cyan-950/30"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {isSeated || isMatched ? (
                            <UserCheck className={`h-5 w-5 ${isSeated ? "text-amber-600" : "text-emerald-600"}`} />
                          ) : (
                            <UserPlus className="h-5 w-5 text-[#1E88E5]" />
                          )}
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                Face #{(faceResult.boxIndex ?? idx) + 1}
                              </p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  isSeated
                                    ? "bg-amber-200 text-amber-900"
                                    : isMatched
                                      ? "bg-emerald-200 text-emerald-900"
                                      : "bg-cyan-200 text-cyan-900"
                                }`}
                              >
                                {isSeated
                                  ? `Already Seated • ${faceResult.tableId} (Skipped)`
                                  : isMatched
                                    ? "Returned Customer"
                                    : "New Face Saved"}
                              </span>
                            </div>
                            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                              {faceResult.customer.name || faceResult.customer.customerId}{" "}
                              <span className="font-mono text-xs text-[#0D47A1] dark:text-[#26C6DA]">
                                ({faceResult.customer.customerId})
                              </span>
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 shadow-sm">
                          {Math.round(faceResult.confidence * 100)}%
                        </span>
                      </div>

                      {isSeated && (
                        <p className="mt-2 rounded-lg bg-amber-100/80 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                          Table {faceResult.tableId} is currently assigned to this customer — face capture & pop-up skipped.
                        </p>
                      )}

                      <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2 dark:text-slate-200">
                        <div className="flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 sm:col-span-2 dark:bg-slate-900/60">
                          <span>
                            <strong>Permanent Ref ID:</strong>{" "}
                            <span className="font-mono font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                              {faceResult.customer.customerId}
                            </span>
                          </span>
                        </div>
                        {(isMatched || isSeated) && faceResult.firstDetectedAt && (
                          <div className="flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 sm:col-span-2 dark:bg-slate-900/60">
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            <span>
                              <strong>First Enrolled On:</strong>{" "}
                              {formatDateTime(faceResult.firstDetectedAt)}
                            </span>
                          </div>
                        )}
                        {(isMatched || isSeated) && (
                          <div className="flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 dark:bg-slate-900/60">
                            <Clock className="h-3.5 w-3.5 text-emerald-600" />
                            <span>
                              <strong>Previous:</strong>{" "}
                              {formatDateTime(faceResult.previousDetectedAt)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 dark:bg-slate-900/60">
                          <Clock className="h-3.5 w-3.5 text-[#1E88E5]" />
                          <span>
                            <strong>
                              {isMatched || isSeated ? "Current:" : "Saved On:"}
                            </strong>{" "}
                            {formatDateTime(faceResult.currentDetectedAt)}
                          </span>
                        </div>
                        <p>
                          <strong>Visits:</strong> {faceResult.customer.totalVisits}
                        </p>
                        <p>
                          <strong>Spent:</strong> {formatCurrency(faceResult.customer.totalSpending)}
                        </p>
                        {faceResult.customer.lastBranchName && (
                          <p className="sm:col-span-2">
                            <strong>Last Branch:</strong> {faceResult.customer.lastBranchName}
                          </p>
                        )}
                        {faceResult.previousOrders && faceResult.previousOrders.length > 0 && (
                          <div className="rounded-lg bg-white/80 px-2.5 py-2 sm:col-span-2 dark:bg-slate-900/60">
                            <p className="mb-1 text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                              Last Order & History
                            </p>
                            {faceResult.previousOrders.slice(0, 2).map((o) => (
                              <p key={o.orderId} className="text-[11px]">
                                <strong>{o.orderId}</strong> ({o.branchName}) •{" "}
                                {o.items.join(", ")} —{" "}
                                <span className="font-semibold text-emerald-600">
                                  {formatCurrency(o.total)}
                                </span>
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                  })}
                </div>
              </div>
            )}
          </div>

          {demoMode && (
            <div className="flex flex-wrap gap-2 rounded-xl border border-dashed border-[#1E88E5]/40 bg-[#F5F9FF] p-3 dark:bg-slate-800/50">
              <button
                onClick={() => simulateEvent("PERSON_ENTRY")}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Sparkles className="h-3.5 w-3.5" /> Simulate Person Entry
              </button>
              <button
                onClick={() => simulateEvent("PERSON_EXIT")}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
              >
                <LogOut className="h-3.5 w-3.5" /> Simulate Person Exit
              </button>
              <button
                onClick={() =>
                  apiFetch("/demo/gesture", {
                    method: "POST",
                    body: JSON.stringify({ tableId: "T-05", gestureType: "WAVING" }),
                  })
                }
                className="flex items-center gap-1.5 rounded-lg bg-[#1E88E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
              >
                <Hand className="h-3.5 w-3.5" /> Simulate Wave (T-05)
              </button>
            </div>
          )}
        </div>

        {/* Event Log */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            Entry / Exit & Gesture Log
          </h2>
          <div className="scrollbar-thin max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {events.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">No detections recorded yet</p>
            ) : (
              events.map((evt) => {
                const refId = evt.matchedCustomerId || evt.trackingId;
                return (
                  <div
                    key={evt._id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-white">
                        {evt.eventType.replace("_", " ")}
                      </span>
                      <span className="text-[10px] text-slate-400">{timeAgo(evt.detectedAt)}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {refId ? (
                        <>
                          Ref ID:{" "}
                          <span className="font-mono font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                            {refId}
                          </span>{" "}
                          •{" "}
                        </>
                      ) : null}
                      {evt.gestureType ? `Gesture: ${evt.gestureType} • ` : ""}
                      {Math.round((evt.confidence || 0.9) * 100)}%
                      {evt.isSimulated ? " • Simulated" : ""}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
