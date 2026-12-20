import { useEffect, useRef, useState } from "react";
import type { GestureEvent, Operation } from "@gestura/sdk";
import { sdk, perform, getScene, setGestureMode } from "../state/studio";
const steps = [
  {
    id: "palm",
    title: "Open-palm release",
    gesture: "OPEN_PALM",
    instruction:
      "Keep your hand closed, press Start, then face a flat open palm toward the camera. The selected cube must deselect.",
  },
  ...(["LEFT", "RIGHT", "UP", "DOWN"] as const).map((direction) => ({
    id: `swipe-${direction.toLowerCase()}`,
    title: `Swipe ${direction.toLowerCase()}`,
    gesture: `SWIPE_${direction}`,
    instruction: `Spread your fingers and keep your thumb out. Press Start, then move your whole hand briskly ${direction.toLowerCase()} across the mirrored preview. Return slowly. The cube must rotate 45 degrees.`,
  })),
  ...["typical", "brighter", "dimmer"].map((condition) => ({
    id: `lighting-${condition}`,
    title: `${condition[0].toUpperCase() + condition.slice(1)} lighting`,
    gesture: "LIGHTING",
    instruction: `Set ${condition} room lighting, press Start, then hold one hand in view for 8 seconds. Conditions are self-reported; no lux measurement is made.`,
  })),
];
interface Result {
  id: string;
  status: "passed" | "failed";
  observedAt: string;
  frames: number;
  recognizedFrames: number;
  trackingFraction: number;
  elapsedMs: number;
  note: string;
}
interface Capture {
  step: (typeof steps)[number];
  started: number;
  frames: number;
  recognized: number;
  sawGesture: boolean;
  gestureAt: number;
  finished: boolean;
  observed: string[];
  maxTravel: number;
  maxSpeed: number;
  lastDisplay: number;
}
export function DeviceChecks() {
  const [open, setOpen] = useState(false),
    [active, setActive] = useState<string | null>(null),
    [results, setResults] = useState<Result[]>([]),
    [progress, setProgress] = useState(
      "Enable the physical camera before starting.",
    );
  const capture = useRef<Capture | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function finish(passed: boolean, note: string) {
    const c = capture.current;
    if (!c || c.finished) return;
    c.finished = true;
    clearTimeout(timer.current);
    capture.current = null;
    const result: Result = {
      id: c.step.id,
      status: passed ? "passed" : "failed",
      observedAt: new Date().toISOString(),
      frames: c.frames,
      recognizedFrames: c.recognized,
      trackingFraction: c.frames
        ? Number((c.recognized / c.frames).toFixed(3))
        : 0,
      elapsedMs: Date.now() - c.started,
      note,
    };
    setResults((previous) => [
      ...previous.filter((r) => r.id !== result.id),
      result,
    ]);
    setActive(null);
    setProgress(`${c.step.title}: ${passed ? "PASS" : "FAIL"} · ${note}`);
  }
  useEffect(() => {
    const offGesture = sdk.on("gesture", (event: GestureEvent) => {
      const c = capture.current;
      if (!c) return;
      c.frames++;
      if (event.confidence >= 0.7 && event.gesture !== "NONE") c.recognized++;
      if (event.phase === "start" && !c.observed.includes(event.gesture))
        c.observed.push(event.gesture);
      if (event.motion) {
        c.maxTravel = Math.max(c.maxTravel, event.motion.travel);
        c.maxSpeed = Math.max(c.maxSpeed, event.motion.speed);
      }
      if (event.phase === "start" || Date.now() - c.lastDisplay > 250) {
        c.lastDisplay = Date.now();
        setProgress(
          `Waiting for ${c.step.gesture} → scene action. Last pose: ${event.gesture}. Cube ${getScene().selectedId === "cube-1" ? "selected" : "not selected"}. ${event.motion ? `Wrist travel ${(event.motion.travel * 100).toFixed(0)}% (needs 14%); speed ${event.motion.speed.toFixed(2)} (needs 0.35). ${event.motion.pinched ? "Open your thumb and fingers: pinch blocks swipes." : ""}` : ""}`,
        );
      }
      if (event.gesture === c.step.gesture && event.phase === "start") {
        c.sawGesture = true;
        c.gestureAt = Date.now();
      }
    });
    const offAction = sdk.on("actionCompleted", ({ operations }) => {
      const c = capture.current;
      if (!c || !c.sawGesture || Date.now() - c.gestureAt > 1500) return;
      const expected = c.step.gesture;
      const matches = operations.some((op: Operation) =>
        expected === "OPEN_PALM"
          ? op.type === "select" && op.targetId === null
          : op.type === "rotate" &&
            op.targetId === "cube-1" &&
            JSON.stringify(op.delta) ===
              JSON.stringify(
                expected === "SWIPE_LEFT"
                  ? [0, -Math.PI / 4, 0]
                  : expected === "SWIPE_RIGHT"
                    ? [0, Math.PI / 4, 0]
                    : expected === "SWIPE_UP"
                      ? [-Math.PI / 4, 0, 0]
                      : [Math.PI / 4, 0, 0],
              ),
      );
      if (matches)
        finish(
          true,
          `Observed ${expected} followed by the expected SDK scene action.`,
        );
    });
    return () => {
      offGesture();
      offAction();
      clearTimeout(timer.current);
      capture.current = null;
    };
  }, []);
  async function start(step: (typeof steps)[number]) {
    if (!getScene().objects.some((o) => o.id === "cube-1")) {
      setProgress("Create or reset a cube-1 before testing.");
      return;
    }
    setGestureMode(step.gesture.startsWith("SWIPE_") ? "swipe" : "grab");
    await perform([{ type: "select", targetId: "cube-1" }]);
    capture.current = {
      step,
      started: Date.now(),
      frames: 0,
      recognized: 0,
      sawGesture: false,
      gestureAt: 0,
      finished: false,
      observed: [],
      maxTravel: 0,
      maxSpeed: 0,
      lastDisplay: 0,
    };
    setActive(step.id);
    setProgress(step.instruction);
    timer.current = setTimeout(
      () => {
        const c = capture.current;
        if (!c) return;
        if (step.gesture === "LIGHTING") {
          const ratio = c.frames ? c.recognized / c.frames : 0;
          finish(
            c.frames >= 20 && ratio >= 0.8,
            `${c.recognized}/${c.frames} frames recognized a hand pose in this self-reported condition; criterion ≥20 frames and ≥80%.`,
          );
        } else
          finish(
            false,
            `No matching gesture plus scene action within 20 seconds (${c.frames} frames). Saw: ${c.observed.join(", ") || "no transitions"}. ${c.sawGesture ? "The requested gesture was recognized, but its scene action was missing." : "The requested gesture was not recognized."} Max wrist travel ${(c.maxTravel * 100).toFixed(0)}%, max speed ${c.maxSpeed.toFixed(2)}.`,
          );
      },
      step.gesture === "LIGHTING" ? 8000 : 20000,
    );
  }
  function download() {
    const data = {
      kind: "guided-live-device-checks",
      capturedAt: new Date().toISOString(),
      source: "user-operated camera; lighting labels self-reported",
      criteria:
        "Gesture transitions must be followed by matching SDK actions; lighting ≥20 samples and ≥80% recognized frames over 8s. No lux/accuracy benchmark.",
      results,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "gestura-device-checks.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="device-checks">
      <button className="secondary-button" onClick={() => setOpen(!open)}>
        {open ? "Hide device checks" : "Device checks"}
      </button>
      {open && (
        <div className="device-check-body">
          <h2>Live camera checks</h2>
          <p>
            Use your physical webcam. Press each Start button only after
            changing to the instructed pose or lighting. These checks record
            event counts and scene actions, never images or audio.
          </p>
          <p aria-live="polite" className="device-check-progress">
            {progress}
          </p>
          <p>
            {results.filter((r) => r.status === "passed").length} passed ·{" "}
            {results.filter((r) => r.status === "failed").length} failed ·{" "}
            {steps.length - results.length} not run
          </p>
          <ol>
            {steps.map((step) => {
              const result = results.find((r) => r.id === step.id);
              return (
                <li key={step.id}>
                  <div>
                    <strong>{step.title}</strong>
                    <span>{step.instruction}</span>
                    {!result && <span>NOT RUN</span>}
                    {result && (
                      <output aria-label={`${step.title} result`}>
                        {result.status.toUpperCase()} · {result.note}
                      </output>
                    )}
                  </div>
                  <button
                    className="secondary-button"
                    disabled={Boolean(active)}
                    onClick={() => void start(step)}
                  >
                    {active === step.id
                      ? "Recording…"
                      : `Start ${step.title.toLowerCase()}`}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="modal-actions">
            {active && (
              <button
                className="secondary-button"
                onClick={() => finish(false, "Stopped by the operator.")}
              >
                Stop check
              </button>
            )}
            <button
              className="secondary-button"
              disabled={!results.length}
              onClick={download}
            >
              Export device results
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
