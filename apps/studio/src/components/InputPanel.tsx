import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  Camera,
  Hand,
  Mic,
  ArrowUpRight,
  ShieldCheck,
  VideoOff,
} from "lucide-react";
import {
  HandTracker,
  connections,
  type HandFrame,
} from "@gestura/vision-mediapipe";
import { WebVoice } from "@gestura/voice-web";
import type { GestureEvent } from "@gestura/sdk";
import { sdk, log, useGestureMode, setGestureMode } from "../state/studio";
export function InputPanel({
  bridge,
  onVoice,
}: {
  bridge: MutableRefObject<GestureEvent | null>;
  onVoice: (text: string) => void;
}) {
  const gestureMode = useGestureMode();
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    tracker = useRef(new HandTracker()),
    voice = useRef(new WebVoice());
  const [camera, setCamera] = useState(false),
    [loading, setLoading] = useState(false),
    [listening, setListening] = useState(false),
    [error, setError] = useState(""),
    [transcript, setTranscript] = useState(""),
    [frame, setFrame] = useState<HandFrame | null>(null);
  const detected = useRef(false),
    lastUI = useRef(0),
    voiceHandler = useRef(onVoice);
  voiceHandler.current = onVoice;
  useEffect(
    () => () => {
      tracker.current.stop();
      voice.current.stop();
      bridge.current = null;
    },
    [bridge],
  );
  const onFrame = (next: HandFrame) => {
    bridge.current = { ...next.classification, handedness: next.handedness[0] };
    sdk.events.emit("gesture", bridge.current);
    if (next.classification.phase === "start") log("gesture", bridge.current);
    if (Boolean(next.hands.length) !== detected.current) {
      detected.current = Boolean(next.hands.length);
      sdk.events.emit(detected.current ? "handDetected" : "handLost", {
        timestamp: Date.now(),
      });
    }
    const context = canvas.current?.getContext("2d");
    if (context) {
      context.clearRect(0, 0, 640, 480);
      for (const hand of next.hands) {
        context.strokeStyle = "#a7c8ae";
        context.lineWidth = 3;
        for (const [a, b] of connections) {
          context.beginPath();
          context.moveTo((1 - hand[a].x) * 640, hand[a].y * 480);
          context.lineTo((1 - hand[b].x) * 640, hand[b].y * 480);
          context.stroke();
        }
        for (const p of hand) {
          context.fillStyle = "#ecf8ed";
          context.beginPath();
          context.arc((1 - p.x) * 640, p.y * 480, 4, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    if (performance.now() - lastUI.current > 160) {
      setFrame(next);
      lastUI.current = performance.now();
    }
  };
  async function toggleCamera() {
    setError("");
    if (camera) {
      tracker.current.stop();
      bridge.current = null;
      setCamera(false);
      setFrame(null);
      detected.current = false;
      sdk.events.emit("handLost", { timestamp: Date.now() });
      return;
    }
    setLoading(true);
    setCamera(true);
    await tracker.current.start(video.current!, onFrame, (error) => {
      setError(error.message);
      setCamera(false);
      setFrame(null);
      bridge.current = null;
    });
    setLoading(false);
  }
  function toggleVoice() {
    if (listening) {
      voice.current.stop();
      setListening(false);
      return;
    }
    setError("");
    setListening(true);
    voice.current.start(
      (text, final) => {
        setTranscript(text);
        sdk.events.emit("voiceTranscript", {
          text,
          final,
          timestamp: Date.now(),
        });
        if (final) voiceHandler.current(text);
      },
      (message) => {
        setError(message);
        setListening(false);
      },
      () => setListening(false),
    );
    sdk.events.emit("voiceStarted", { timestamp: Date.now() });
  }
  return (
    <aside className="input-panel">
      <div className="panel-title">
        <span>INPUT SOURCES</span>
        <span className="tiny-tag">LIVE</span>
      </div>
      <div className="source-heading">
        <Camera size={15} />
        <strong>Hand tracking</strong>
        <span className={`dot ${camera ? "online" : ""}`} />
      </div>
      <div className={`camera-preview ${camera ? "enabled" : ""}`}>
        <video ref={video} muted playsInline />
        <canvas ref={canvas} width={640} height={480} />
        {!camera && (
          <div className="camera-empty">
            <div className="camera-icon">
              <Hand size={32} strokeWidth={1.2} />
            </div>
            <strong>Your hands. Your interface.</strong>
            <p>
              Enable your camera to interact
              <br />
              with the spatial workspace.
            </p>
          </div>
        )}
        {loading && <div className="camera-loading">Loading hand model…</div>}
        <span className="preview-label">
          {camera ? "LOCAL CAMERA" : "CAMERA OFF"}
        </span>
      </div>
      <button
        className={`wide-button ${camera ? "" : "primary"}`}
        disabled={loading}
        onClick={() => void toggleCamera()}
      >
        {camera ? <VideoOff size={14} /> : <Camera size={14} />}{" "}
        {camera ? "Disable camera" : "Enable camera"}
        <ArrowUpRight size={14} />
      </button>
      <label className="gesture-mode-label">
        Gesture mode
        <select
          aria-label="Gesture mode"
          value={gestureMode}
          onChange={(e) => setGestureMode(e.target.value as "grab" | "swipe")}
        >
          <option value="grab">Grab &amp; release</option>
          <option value="swipe">Swipe rotation</option>
        </select>
      </label>
      <div className="tracking-stats">
        <div>
          <span>Gesture</span>
          <strong>
            {frame?.classification.gesture.replaceAll("_", " ") ??
              "Waiting for input"}
          </strong>
        </div>
        <div>
          <span>Confidence</span>
          <strong className="mono">
            {frame?.hands.length
              ? `${Math.round(frame.classification.confidence * 100)}%`
              : "—"}
          </strong>
        </div>
        <div>
          <span>Inference round trip</span>
          <strong className="mono" data-testid="inference-time">
            {frame ? `${frame.inferenceMs.toFixed(0)} ms` : "—"}
          </strong>
        </div>
        <div>
          <span>Detected hands</span>
          <strong className="mono">
            {frame?.hands.length
              ? `${frame.hands.length} · ${frame.handedness.join(", ")}`
              : "—"}
          </strong>
        </div>
      </div>
      <div className="confidence-track">
        <i
          style={{ width: `${(frame?.classification.confidence ?? 0) * 100}%` }}
        />
      </div>
      <div className="section-divider" />
      <div className="source-heading">
        <Mic size={15} />
        <strong>Voice input</strong>
        <span className={`dot ${listening ? "online" : ""}`} />
      </div>
      <div className="voice-meter" aria-hidden="true">
        {Array.from({ length: 32 }, (_, i) => (
          <i
            key={i}
            className={listening ? "listening" : ""}
            style={{
              height: listening ? `${8 + ((i * 17) % 26)}px` : "3px",
              animationDelay: `${i * 0.08}s`,
            }}
          />
        ))}
      </div>
      <button className="wide-button" onClick={toggleVoice}>
        <Mic size={14} />
        {listening ? "Stop listening" : "Start listening"}
        <span className="shortcut">MIC</span>
      </button>
      <p className="subtle small">
        {transcript || "Speak naturally, or type a command below."}
      </p>
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
      <div className="section-divider" />
      <div className="panel-title">
        <span>GESTURE QUICK GUIDE</span>
      </div>
      <div className="gesture-guide">
        {[
          ["Point", "Aim at an object"],
          ["Pinch & hold", "Select and drag"],
          ["Open palm", "Release selection"],
          ["Swipe", "Rotate selection"],
        ].map(([title, description], i) => (
          <div key={title}>
            <span className="guide-number">0{i + 1}</span>
            <div>
              <strong>{title}</strong>
              <span>{description}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="privacy-note">
        <ShieldCheck size={16} />
        <span>
          Vision stays on your device.
          <br />
          No camera footage is uploaded.
        </span>
      </div>
    </aside>
  );
}
