import {
  createGestura,
  initialScene,
  type SceneState,
  type Operation,
  type Intent,
  type EventMap,
  intentSchema,
} from "@gestura/sdk";
import { ThreeSceneAdapter } from "@gestura/three-adapter";
import { useSyncExternalStore } from "react";
let scene = initialScene();
const listeners = new Set<() => void>();
export const sdk = createGestura({ intent: { mode: "auto" } });
sdk.setSceneAdapter(
  new ThreeSceneAdapter(
    () => scene,
    (next) => {
      scene = next;
      listeners.forEach((f) => f());
    },
  ),
);
export const useScene = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => scene,
  );
export const getScene = () => scene;
export interface Log {
  id: number;
  time: string;
  type: string;
  data: unknown;
}
let logs: Log[] = [];
let nextId = 1;
const logListeners = new Set<() => void>();
export function log(type: string, data: unknown) {
  logs = [
    {
      id: nextId++,
      time: new Date().toLocaleTimeString("en-US", { hour12: false }),
      type,
      data,
    },
    ...logs,
  ].slice(0, 80);
  logListeners.forEach((f) => f());
}
export const useLogs = () =>
  useSyncExternalStore(
    (fn) => {
      logListeners.add(fn);
      return () => logListeners.delete(fn);
    },
    () => logs,
  );
export function clearLogs() {
  logs = [];
  logListeners.forEach((f) => f());
}
const eventTypes: (keyof EventMap)[] = [
  "lifecycle",
  "handDetected",
  "handLost",
  "voiceStarted",
  "voiceTranscript",
  "intentDetected",
  "actionStarted",
  "actionCompleted",
  "actionFailed",
  "objectSelected",
  "objectDeselected",
];
eventTypes.forEach((type) => sdk.on(type, (event) => log(type, event)));
export const perform = (
  operations: Operation[],
  confirmed = false,
  record = true,
) =>
  sdk.execute(operations, { confirmed, record }).catch((e) => {
    log("error", { message: e.message });
    throw e;
  });
export async function interpret(
  text: string,
  mode: "local" | "auto" | "openai",
  signal?: AbortSignal,
): Promise<Intent> {
  const local = sdk.fusion.interpret(text, scene);
  if (mode === "local" || (mode === "auto" && !local.clarification))
    return local;
  try {
    const context = sdk.fusion.context(scene);
    const response = await fetch("/api/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcript: text,
        scene: context,
        recentContext: [],
      }),
      signal: signal ?? AbortSignal.timeout(18000),
    });
    if (!response.ok)
      throw new Error(
        `OpenAI unavailable (${response.status}); using local parser.`,
      );
    return intentSchema.parse(await response.json());
  } catch (e) {
    log("fallback", {
      message: e instanceof Error ? e.message : "OpenAI unavailable",
    });
    return local;
  }
}
export function exportScene(): SceneState {
  return structuredClone(scene);
}

let gestureMode: import("../services/gesture-actions").GestureMode = "grab";
const modeListeners = new Set<() => void>();
export function setGestureMode(
  mode: import("../services/gesture-actions").GestureMode,
) {
  gestureMode = mode;
  modeListeners.forEach((fn) => fn());
  log("interactionMode", { mode });
}
export const useGestureMode = () =>
  useSyncExternalStore(
    (fn) => {
      modeListeners.add(fn);
      return () => modeListeners.delete(fn);
    },
    () => gestureMode,
  );
