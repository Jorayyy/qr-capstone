"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Card, CardHeader, Input, Button, Badge, Select, buttonClass } from "@/components/ui";
import { checkInAction, checkOutAction, undoCheckOutAction, addVisitStopAction, checkInStopAction, checkOutStopAction } from "@/lib/actions/visitors";
import { PH_TZ } from "@/lib/ph-time";
import type { Portal } from "@/lib/portal";
import { QrCode, Search, CheckCircle, XCircle, LogIn, LogOut, Camera, X, Keyboard, MapPin, Plus, Upload, Undo2, ChevronRight } from "lucide-react";
import { CameraViewport, type CameraState } from "@/components/camera-viewport";

type VisitStopInfo = {
  id: string;
  departmentId?: string;
  department?: { name: string } | null;
  building?: string | null;
  queueNumber?: number | null;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
};

type VisitResult = {
  id: string;
  status?: string;
  purpose?: string;
  purposeOther?: string | null;
  hostName?: string | null;
  actualArrival?: string | null;
  actualDeparture?: string | null;
  qrCode?: string;
  viewerDepartmentId?: string | null;
  viewerDepartmentName?: string | null;
  visitor?: {
    firstName?: string;
    lastName?: string;
    photoUrl?: string | null;
    idPhotoUrl?: string | null;
  } | null;
  department?: { name?: string } | null;
  stops?: VisitStopInfo[];
};

function formatDate(d?: Date | string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: PH_TZ,
  });
}

const UNDO_WINDOW_MS = 10 * 60 * 1000;

const STATUS_BADGE: Record<string, { tone: "brand" | "green" | "red" | "gray" }> = {
  PENDING: { tone: "brand" },
  CHECKED_IN: { tone: "green" },
  CHECKED_OUT: { tone: "gray" },
  CANCELLED: { tone: "red" },
};

type Decoder = (data: Uint8ClampedArray, width: number, height: number) => { data?: string } | null;

/** Decodes a QR code out of an uploaded image file (screenshot, photo, download). */
async function decodeQrFromImage(file: File): Promise<string | null> {
  const mod = await import("jsqr");
  const jsQr = (((mod as { default?: unknown }).default ?? mod) as unknown) as Decoder;
  if (typeof jsQr !== "function") return null;

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not load image"));
      img.src = url;
    });

    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, width, height);
    const frame = ctx.getImageData(0, 0, width, height);
    return jsQr(frame.data, frame.width, frame.height)?.data?.trim() || null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ScannerPage({ portal }: { portal: Portal }) {
  const [mode, setMode] = useState<"camera" | "manual" | "upload">("camera");
  const [qrInput, setQrInput] = useState("");
  const [result, setResult] = useState<VisitResult | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [uploading, setUploading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [cameraOn, setCameraOn] = useState(true);
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [departments, setDepartments] = useState<Array<{ id: string; name: string; building: string | null }>>([]);
  const [stopDept, setStopDept] = useState("");
  const [stopBuilding, setStopBuilding] = useState("");
  const [autoBusy, setAutoBusy] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [undoDeadline, setUndoDeadline] = useState<number | null>(null);
  const [exitMode, setExitMode] = useState(false);
  const [step, setStep] = useState(1);
  const autoScanRef = useRef<string | null>(null);
  const scannedRef = useRef("");
  const [gateCheckedIn, setGateCheckedIn] = useState(false);

  useEffect(() => {
    if (undoDeadline === null) return;
    const timer = setTimeout(() => {
      setCanUndo(false);
      setUndoDeadline(null);
    }, Math.max(0, undoDeadline - Date.now()));
    return () => clearTimeout(timer);
  }, [undoDeadline]);

  /**
   * Staff portal: scanning at the office IS the check-in. Flip a PENDING visit
   * to CHECKED_IN and mark this staff member's own office stop, then confirm.
   */
  const autoCheckIn = useCallback(async (visit: VisitResult): Promise<VisitResult> => {
    if (visit.status !== "PENDING" && visit.status !== "CHECKED_IN") return visit;
    if (autoScanRef.current === visit.id) return visit;

    if (visit.status === "PENDING") {
      autoScanRef.current = visit.id;
      return visit;
    }

    const departmentId = visit.viewerDepartmentId;
    const atOffice = visit.viewerDepartmentName ? ` at ${visit.viewerDepartmentName}` : "";
    let note = `Serving visitor${atOffice}.`;

    if (departmentId) {
      const stop = await addVisitStopAction(visit.id, departmentId);
      if (!stop.success) {
        note = /already/i.test(stop.message)
          ? `Already serving this visitor${atOffice}.`
          : `Could not start service${atOffice}. ${stop.message}`;
      }
    }
    autoScanRef.current = visit.id;
    setFeedback(note);

    try {
      const fresh = await fetch(
        `/api/visits/lookup?qr=${encodeURIComponent(visit.qrCode ?? "")}`
      ).then((r) => r.json());
      return fresh as VisitResult;
    } catch {
      return visit;
    }
  }, []);

  const lookupVisit = useCallback(
    async (qrCode: string) => {
      setCameraOn(false);
      setError("");
      setResult(null);
      setFeedback("");
      autoScanRef.current = null;
      setGateCheckedIn(false);
      setCanUndo(false);
      setUndoDeadline(null);
      const value = qrCode.trim();
      scannedRef.current = value;
      try {
        const res = await fetch(`/api/visits/lookup?qr=${encodeURIComponent(value)}`);
        if (!res.ok) {
          setError("No visit found with this QR code.");
          return;
        }
        const data = (await res.json()) as VisitResult;
        setResult(data);
        fetch("/api/departments").then((r) => r.json()).then(setDepartments);
        setStep(4);
      } catch {
        setError("Failed to look up QR code.");
      }
    },
    []
  );

  async function handleManualLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!qrInput.trim()) {
      setError("Please enter a QR code.");
      return;
    }
    lookupVisit(qrInput.trim());
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const code = await decodeQrFromImage(file);
      if (!code) {
        setError("No QR code found in that image. Try a clearer screenshot or photo.");
        return;
      }
      await lookupVisit(code);
    } catch {
      setError("Could not read that image file.");
    } finally {
      setUploading(false);
    }
  }

  async function handleCheckIn() {
    if (!result) return;
    setFeedback("");
    startTransition(async () => {
      const res = await checkInAction(result.id);
      if (res.success) {
        setFeedback("Checked in successfully!");
        setGateCheckedIn(true);
        setResult({ ...result, status: "CHECKED_IN", actualArrival: new Date().toISOString() });
      } else {
        setFeedback(res.message);
      }
    });
  }

  async function handleServe() {
    if (!result) return;
    setFeedback("");
    setAutoBusy(true);
    try {
      const updated = await autoCheckIn(result);
      setResult(updated);
    } finally {
      setAutoBusy(false);
    }
  }

  async function handleCheckOut() {
    if (!result) return;
    setFeedback("");
    startTransition(async () => {
      const res = await checkOutAction(result.id, scannedRef.current);
      if (res.success) {
        setFeedback("Checked out successfully!");
        setResult({ ...result, status: "CHECKED_OUT", actualDeparture: new Date().toISOString() });
        setCanUndo(true);
        setUndoDeadline(Date.now() + UNDO_WINDOW_MS);
      } else {
        setFeedback(res.message);
      }
    });
  }

  function resetScan() {
    setResult(null);
    setFeedback("");
    setError("");
    setCanUndo(false);
    setUndoDeadline(null);
    setGateCheckedIn(false);
    autoScanRef.current = null;
    scannedRef.current = "";
  }

  function chooseAction(exit: boolean) {
    resetScan();
    setExitMode(exit);
    setStep(2);
    setMode("camera");
    setCameraOn(false);
  }

  function chooseMethod(next: "camera" | "upload" | "manual") {
    resetScan();
    setMode(next);
    setStep(3);
    setCameraOn(next === "camera");
  }

  function stepBack() {
    resetScan();
    setCameraOn(false);
    setStep(step === 4 ? 3 : step === 3 ? 2 : 1);
  }

  function startOver() {
    resetScan();
    setExitMode(false);
    setMode("camera");
    setCameraOn(false);
    setStep(1);
  }

  async function handleUndoCheckOut() {
    if (!result) return;
    setFeedback("");
    startTransition(async () => {
      const res = await undoCheckOutAction(result.id);
      if (res.success) {
        const updated = await fetch(
          `/api/visits/lookup?qr=${encodeURIComponent(result.qrCode ?? "")}`
        ).then((r) => r.json());
        setResult(updated);
        setCanUndo(false);
        setUndoDeadline(null);
        setFeedback("Check-out undone. Visitor is checked in again.");
      } else {
        setFeedback(res.message);
      }
    });
  }

  async function handleAddStop() {
    if (!result || !stopDept) return;
    setFeedback("");
    startTransition(async () => {
      const res = await addVisitStopAction(result.id, stopDept, stopBuilding || undefined);
      if (res.success) {
        const updated = await fetch(`/api/visits/lookup?qr=${encodeURIComponent(result.qrCode ?? "")}`).then((r) => r.json());
        setResult(updated);
        setStopDept("");
        setStopBuilding("");
        setFeedback(res.message);
      } else {
        setFeedback(res.message);
      }
    });
  }

  async function handleCheckInStop(stopId: string) {
    if (!result) return;
    setFeedback("");
    startTransition(async () => {
      const res = await checkInStopAction(stopId);
      if (res.success) {
        const updated = await fetch(`/api/visits/lookup?qr=${encodeURIComponent(result.qrCode ?? "")}`).then((r) => r.json());
        setResult(updated);
        setFeedback("Stop marked as visited.");
      } else {
        setFeedback(res.message);
      }
    });
  }

  async function handleCheckoutStop(stopId: string) {
    if (!result) return;
    startTransition(async () => {
      const res = await checkOutStopAction(stopId);
      if (res.success) {
        const updated = await fetch(`/api/visits/lookup?qr=${encodeURIComponent(result.qrCode ?? "")}`).then((r) => r.json());
        setResult(updated);
        setFeedback(res.message);
      } else {
        setFeedback(res.message);
      }
    });
  }

  const actionLabel =
    portal === "staff"
      ? exitMode
        ? "Check out visitor"
        : "Serve visitor"
      : portal === "guard"
        ? exitMode
          ? "Check out at gate"
          : "Check in at gate"
        : exitMode
          ? "Check out"
          : "Check in";

  const actionTile =
    "group flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]";

  const methodOptions = [
    { mode: "camera", icon: Camera, label: "Camera scan", description: "Use the camera to read the QR code." },
    { mode: "upload", icon: Upload, label: "Upload QR image", description: "Pick a screenshot or photo of the QR code." },
    { mode: "manual", icon: Keyboard, label: "Manual entry", description: "Type or paste the QR code text." },
  ] as const;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">QR Code Scanner</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Scan a visitor&apos;s QR code step by step.
        </p>
      </div>

      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {["Action", "Method", "Scan", "Confirm"].map((label, i) => {
          const n = i + 1;
          const done = step > n;
          const active = step === n;
          return (
            <li key={label} className="flex items-center gap-2">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${
                  active
                    ? "bg-[var(--brand)] text-white"
                    : done
                      ? "bg-[var(--success-soft)] text-[var(--success)]"
                      : "bg-[var(--surface-muted)] text-[var(--muted)]"
                }`}
              >
                {done ? "✓" : n}
              </span>
              <span className={active ? "font-semibold" : "text-[var(--muted)]"}>{label}</span>
              {n < 4 && <span className="text-[var(--muted)]">›</span>}
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <Card>
          <CardHeader title="Step 1 · Choose action" subtitle="Pick what you are doing, then scan the pass." />
          <div className="grid gap-3 p-5">
            <button
              type="button"
              onClick={() => chooseAction(false)}
              className={`${actionTile} hover:border-[var(--success)]/40 hover:bg-[var(--success-soft)]/50 focus-visible:ring-[var(--success)]/30`}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[var(--success-soft)] text-[var(--success)]">
                <LogIn className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">
                  {portal === "staff" ? "Serve visitor" : portal === "guard" ? "Entry" : "Check in"}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--muted)]">
                  {portal === "guard"
                    ? "Check a visitor in at the gate."
                    : portal === "staff"
                      ? "Check a visitor in at this office."
                      : "Check a visitor in."}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => chooseAction(true)}
              className={`${actionTile} hover:border-[var(--danger)]/40 hover:bg-[var(--danger-soft)]/50 focus-visible:ring-[var(--danger)]/30`}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[var(--danger-soft)] text-[var(--danger)]">
                <LogOut className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{portal === "guard" ? "Exit" : "Check out"}</span>
                <span className="mt-0.5 block text-xs text-[var(--muted)]">
                  {portal === "guard" ? "Check a visitor out at the gate." : "Check a visitor out."}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader title="Step 2 · Choose method" subtitle={actionLabel} />
          <div className="grid gap-3 p-5">
            {methodOptions.map(({ mode: next, icon: Icon, label, description }) => (
              <button
                key={next}
                type="button"
                onClick={() => chooseMethod(next)}
                className={`${actionTile} hover:border-[var(--brand)]/40 hover:bg-[var(--brand-soft)]/50 focus-visible:ring-[var(--brand)]/30`}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-0.5 block text-xs text-[var(--muted)]">{description}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
          <div className="px-5 pb-5">
            <Button variant="ghost" onClick={() => setStep(1)} className="w-full">
              Back
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && mode === "camera" && (
        <Card>
          <CardHeader
            title="Step 3 · Camera scan"
            subtitle={
              cameraState === "ready"
                ? "Point camera at a QR code"
                : cameraState === "error"
                  ? "Camera unavailable — try again or use manual entry"
                  : cameraState === "idle"
                    ? "Camera is off"
                    : "Starting camera…"
            }
            action={
              cameraOn ? (
                <Button variant="ghost" onClick={() => setCameraOn(false)}>
                  <X className="h-4 w-4" />
                </Button>
              ) : undefined
            }
          />
          <div className="p-5">
            <CameraViewport
              active={cameraOn}
              onScan={(text) => lookupVisit(text)}
              onStateChange={setCameraState}
              className="rounded-lg"
            />
            {!cameraOn && (
              <Button onClick={() => setCameraOn(true)} className="mt-3 w-full">
                <Camera className="h-4 w-4" />
                Start Camera
              </Button>
            )}
          </div>
        </Card>
      )}

      {step === 3 && mode === "upload" && (
        <Card>
          <CardHeader title="Step 3 · Upload QR" subtitle="Pick a screenshot or photo of the visitor's QR code" />
          <div className="space-y-3 p-5">
            <label
              className={buttonClass(
                "secondary",
                `w-full cursor-pointer ${uploading ? "pointer-events-none opacity-50" : ""}`
              )}
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Reading image…" : "Choose image"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUpload}
                disabled={uploading}
              />
            </label>
            <p className="text-xs text-[var(--muted)]">
              Works with the QR image downloaded from a visitor&apos;s profile, a screenshot, or a photo of a printed pass.
            </p>
          </div>
        </Card>
      )}

      {step === 3 && mode === "manual" && (
        <Card>
          <CardHeader title="Step 3 · Manual entry" subtitle="Type or paste the QR code string" />
          <form onSubmit={handleManualLookup} className="space-y-4 p-5">
            <div className="relative">
              <QrCode className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <Input
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="e.g. VMS-1234567890-ABCDEF12"
                className="pl-9 font-mono"
                autoFocus
              />
            </div>
            <Button type="submit" className="w-full">
              <Search className="h-4 w-4" />
              Look Up Visit
            </Button>
          </form>
        </Card>
      )}

      {step === 3 && (
        <Button variant="ghost" onClick={stepBack} className="w-full">
          Back
        </Button>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--danger)]/20 bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]">
          <XCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {step === 4 && result && (
        <Card>
          <CardHeader title="Step 4 · Review & confirm" subtitle={actionLabel} />
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-[var(--muted)]">Visitor:</span>
                <p className="font-medium">
                  {result.visitor?.firstName} {result.visitor?.lastName}
                </p>
              </div>
              <div>
                <span className="text-[var(--muted)]">Department:</span>
                <p className="font-medium">{result.department?.name}</p>
              </div>
              <div>
                <span className="text-[var(--muted)]">Purpose:</span>
                <p className="font-medium">
                  {result.purpose === "OTHER" && result.purposeOther
                    ? result.purposeOther
                    : result.purpose?.replace("_", " ")}
                </p>
              </div>
              <div>
                <span className="text-[var(--muted)]">Status:</span>
                <p>
                  <Badge tone={STATUS_BADGE[result.status ?? ""]?.tone}>
                    {result.status?.replace("_", " ")}
                  </Badge>
                </p>
              </div>
              {result.hostName && (
                <div>
                  <span className="text-[var(--muted)]">Host:</span>
                  <p className="font-medium">{result.hostName}</p>
                </div>
              )}
              {result.actualArrival && (
                <div>
                  <span className="text-[var(--muted)]">Checked In:</span>
                  <p className="font-medium">{formatDate(result.actualArrival)}</p>
                </div>
              )}
              {result.actualDeparture && (
                <div>
                  <span className="text-[var(--muted)]">Checked Out:</span>
                  <p className="font-medium">{formatDate(result.actualDeparture)}</p>
                </div>
              )}
            </div>

            {portal !== "staff" && !exitMode && result.status === "CHECKED_IN" && !gateCheckedIn && (
              <p className="rounded-lg border border-[var(--success)]/20 bg-[var(--success-soft)] p-3 text-sm font-medium text-[var(--success)]">
                Already inside since {formatDate(result.actualArrival)}.
              </p>
            )}

            {(result.visitor?.photoUrl || result.visitor?.idPhotoUrl) && (
              <div className="grid grid-cols-2 gap-3">
                {result.visitor?.photoUrl && (
                  <div>
                    <p className="text-xs text-[var(--muted)]">Visitor Photo</p>
                    <img
                      src={`/api/visitor-photo?path=${encodeURIComponent(result.visitor.photoUrl)}`}
                      alt="Visitor"
                      className="mt-1 h-40 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] object-cover"
                    />
                  </div>
                )}
                {result.visitor?.idPhotoUrl && (
                  <div>
                    <p className="text-xs text-[var(--muted)]">ID Photo</p>
                    <img
                      src={`/api/visitor-photo?path=${encodeURIComponent(result.visitor.idPhotoUrl)}`}
                      alt="ID"
                      className="mt-1 h-40 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] object-contain"
                    />
                  </div>
                )}
              </div>
            )}

            {autoBusy && (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--muted)]">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--muted)]/30 border-t-[var(--muted)]" />
                {exitMode
                  ? "Recording exit…"
                  : portal === "staff"
                    ? "Serving at your office…"
                    : "Checking in at gate…"}
              </div>
            )}

            {feedback && (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--success)]/20 bg-[var(--success-soft)] p-3 text-sm text-[var(--success)]">
                <CheckCircle className="h-4 w-4" />
                {feedback}
              </div>
            )}

            {result.status === "PENDING" &&
              (exitMode ? (
                <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--muted)]">
                  This visitor is not checked in yet, so there is nothing to check out.
                </p>
              ) : portal === "staff" ? (
                <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--muted)]">
                  Gate check-in is required before this office can serve the visitor.
                </p>
              ) : (
                <Button onClick={handleCheckIn} disabled={isPending || autoBusy} className="w-full">
                  <LogIn className="h-4 w-4" />
                  {isPending ? "Processing..." : "Confirm check-in at gate"}
                </Button>
              ))}

            {result.status === "CHECKED_IN" && (
              <>
                <div className="rounded-lg border border-[var(--border)] p-4 space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">Visit Stops</p>
                  {result.stops && result.stops.length > 0 ? (
                    <div className="space-y-2">
                      {result.stops.map((stop) => (
                        <div key={stop.id} className="flex items-center justify-between rounded-md bg-[var(--surface-muted)] px-3 py-2 text-sm">
                          <div className="flex items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 text-[var(--muted)]" />
                            <span className="font-medium">{stop.department?.name || "Unknown"}</span>
                            {stop.queueNumber != null && <Badge tone="brand">#{stop.queueNumber}</Badge>}
                            {stop.building && <span className="text-xs text-[var(--muted)]">({stop.building})</span>}
                            {stop.checkedInAt && (
                              <span className="text-xs text-[var(--muted)]">{formatDate(stop.checkedInAt)}</span>
                            )}
                          </div>
                          {!stop.checkedInAt ? (
                            <button
                              onClick={() => handleCheckInStop(stop.id)}
                              disabled={isPending || autoBusy}
                              className="text-xs font-medium text-[var(--success)] hover:underline disabled:opacity-50"
                            >
                              Check In
                            </button>
                          ) : !stop.checkedOutAt ? (
                            <button onClick={() => handleCheckoutStop(stop.id)} className="text-xs text-[var(--danger)] hover:underline">
                              Check Out
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--success)]">Left {formatDate(stop.checkedOutAt)}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--muted)]">No stops logged yet.</p>
                  )}
                  <p className="text-xs text-[var(--muted)]">
                    Planned offices are listed above. Use the dropdown only for an unplanned stop.
                  </p>
                  <div className="flex gap-2">
                    <Select value={stopDept} onChange={(e) => setStopDept(e.target.value)}>
                      <option value="">Select department</option>
                      {departments
                        .filter(
                          (d) =>
                            !result.stops?.some(
                              (stop) => stop.departmentId === d.id && !stop.checkedOutAt
                            )
                        )
                        .map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                    </Select>
                    <Input value={stopBuilding} onChange={(e) => setStopBuilding(e.target.value)} placeholder="Building (optional)" className="flex-1" />
                    <Button onClick={handleAddStop} disabled={!stopDept || isPending}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {exitMode ? (
                  <Button variant="danger" onClick={handleCheckOut} disabled={isPending} className="w-full">
                    <LogOut className="h-4 w-4" />
                    {isPending ? "Processing..." : "Confirm check-out"}
                  </Button>
                ) : portal === "staff" ? (
                  <Button onClick={handleServe} disabled={isPending || autoBusy} className="w-full">
                    <CheckCircle className="h-4 w-4" />
                    {autoBusy ? "Serving…" : "Confirm serve at this office"}
                  </Button>
                ) : (
                  <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--muted)]">
                    Use Exit to check this visitor out.
                  </p>
                )}
              </>
            )}

            {(result.status === "CHECKED_OUT" || result.status === "CANCELLED") && (
              <p className="text-center text-sm text-[var(--muted)]">
                This visit has already been {result.status.toLowerCase().replace("_", " ")}.
              </p>
            )}

            {result.status === "CHECKED_OUT" && canUndo && portal === "guard" && (
              <Button variant="secondary" onClick={handleUndoCheckOut} disabled={isPending} className="w-full">
                <Undo2 className="h-4 w-4" />
                {isPending ? "Undoing..." : "Undo check-out"}
              </Button>
            )}

            <div className="flex gap-2">
              <Button variant="secondary" onClick={stepBack} className="flex-1">
                Rescan
              </Button>
              <Button variant="ghost" onClick={startOver} className="flex-1">
                Start over
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
