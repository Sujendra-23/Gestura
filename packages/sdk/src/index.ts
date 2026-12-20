export * from "./schema";
export * from "./parser";
import {
  applyOperations,
  destructive,
  intentSchema,
  type Intent,
  type Operation,
  type SceneState,
} from "./schema";
import { parseLocal } from "./parser";
export interface GestureEvent {
  gesture: string;
  confidence: number;
  timestamp: number;
  position: { x: number; y: number };
  motion?: { travel: number; speed: number; pinched: boolean };
  phase: "start" | "hold" | "end";
  handedness?: string;
}
export interface EventMap {
  gesture: GestureEvent;
  handDetected: { timestamp: number };
  handLost: { timestamp: number };
  voiceStarted: { timestamp: number };
  voiceTranscript: { text: string; final: boolean; timestamp: number };
  intentDetected: Intent;
  actionStarted: { operations: Operation[] };
  actionCompleted: { operations: Operation[] };
  actionFailed: { message: string };
  objectSelected: { id: string };
  objectDeselected: { id: string };
  lifecycle: { running: boolean };
}
export class EventBus {
  private listeners = new Map<keyof EventMap, Set<(event: never) => void>>();
  on<K extends keyof EventMap>(type: K, fn: (event: EventMap[K]) => void) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn as (event: never) => void);
    return () => this.off(type, fn);
  }
  off<K extends keyof EventMap>(type: K, fn: (event: EventMap[K]) => void) {
    this.listeners.get(type)?.delete(fn as (event: never) => void);
  }
  emit<K extends keyof EventMap>(type: K, event: EventMap[K]) {
    this.listeners.get(type)?.forEach((fn) => fn(event as never));
  }
  clear() {
    this.listeners.clear();
  }
}
export interface SceneAdapter {
  getState(): SceneState;
  setState(state: SceneState): void;
}
export interface GesturaPlugin {
  name: string;
  start(sdk: Gestura): void | Promise<void>;
  stop(): void | Promise<void>;
}
export interface GesturaOptions {
  gestures?: { enabled: boolean };
  voice?: { enabled: boolean };
  intent?: { mode: "local" | "auto" | "openai" };
  plugins?: GesturaPlugin[];
}
export class FusionEngine {
  private point: { id: string; timestamp: number; confidence: number } | null =
    null;
  constructor(private ttl = 2500) {}
  pointAt(id: string | null, confidence = 1, timestamp = Date.now()) {
    this.point = id ? { id, timestamp, confidence } : null;
  }
  context(scene: SceneState, now = Date.now()): SceneState {
    return {
      ...scene,
      selectedId:
        scene.selectedId ??
        (this.point &&
        now - this.point.timestamp <= this.ttl &&
        now >= this.point.timestamp &&
        this.point.confidence >= 0.7 &&
        scene.objects.some((o) => o.id === this.point!.id)
          ? this.point.id
          : null),
    };
  }
  interpret(text: string, scene: SceneState, now = Date.now()) {
    return parseLocal(text, this.context(scene, now));
  }
  clear() {
    this.point = null;
  }
}
export class Gestura {
  readonly events = new EventBus();
  readonly fusion = new FusionEngine();
  private adapter?: SceneAdapter;
  private running = false;
  private actions = new Map<
    string,
    (payload: unknown) => unknown | Promise<unknown>
  >();
  private history: SceneState[] = [];
  private future: SceneState[] = [];
  constructor(private options: GesturaOptions = {}) {}
  on = this.events.on.bind(this.events);
  off = this.events.off.bind(this.events);
  async start() {
    if (this.running) return;
    this.running = true;
    try {
      for (const p of this.options.plugins ?? []) await p.start(this);
      this.events.emit("lifecycle", { running: true });
    } catch (e) {
      await this.stop();
      throw e;
    }
  }
  async stop() {
    for (const p of [...(this.options.plugins ?? [])].reverse()) await p.stop();
    this.running = false;
    this.fusion.clear();
    this.events.emit("lifecycle", { running: false });
  }
  setSceneAdapter(adapter: SceneAdapter) {
    this.adapter = adapter;
    this.history = [];
    this.future = [];
  }
  getState() {
    return {
      running: this.running,
      scene: structuredClone(
        this.adapter?.getState() ?? { objects: [], selectedId: null },
      ),
      canUndo: this.history.length > 0,
      canRedo: this.future.length > 0,
    };
  }
  registerAction(
    name: string,
    handler: (payload: unknown) => unknown | Promise<unknown>,
  ) {
    if (!name || this.actions.has(name))
      throw new Error("Action already registered or unnamed");
    this.actions.set(name, handler);
  }
  unregisterAction(name: string) {
    this.actions.delete(name);
  }
  async executeCustom(name: string, payload: unknown) {
    const handler = this.actions.get(name);
    if (!handler) throw new Error("Unknown custom action");
    return handler(payload);
  }
  interpret(text: string) {
    const intent = this.fusion.interpret(text, this.getState().scene);
    this.events.emit("intentDetected", intent);
    return intent;
  }
  async execute(
    raw: Operation[] | Intent,
    options: { confirmed?: boolean; record?: boolean } = {},
  ) {
    try {
      if (!this.adapter) throw new Error("No scene adapter configured");
      const operations = Array.isArray(raw)
        ? raw
        : intentSchema.parse(raw).operations;
      if (destructive(operations) && !options.confirmed)
        throw new Error("Explicit confirmation required");
      const previous = structuredClone(this.adapter.getState());
      const next = applyOperations(previous, operations);
      this.events.emit("actionStarted", { operations });
      if (options.record !== false) {
        this.history.push(previous);
        if (this.history.length > 100) this.history.shift();
        this.future = [];
      }
      this.adapter.setState(next);
      if (next.selectedId !== previous.selectedId) {
        if (previous.selectedId)
          this.events.emit("objectDeselected", { id: previous.selectedId });
        if (next.selectedId)
          this.events.emit("objectSelected", { id: next.selectedId });
      }
      this.events.emit("actionCompleted", { operations });
    } catch (e) {
      this.events.emit("actionFailed", {
        message: e instanceof Error ? e.message : String(e),
      });
      throw e;
    }
  }
  undo() {
    if (!this.adapter) return;
    const state = this.history.pop();
    if (state) {
      this.future.push(structuredClone(this.adapter.getState()));
      this.adapter.setState(state);
    }
  }
  redo() {
    if (!this.adapter) return;
    const state = this.future.pop();
    if (state) {
      this.history.push(structuredClone(this.adapter.getState()));
      this.adapter.setState(state);
    }
  }
}
export function createGestura(options: GesturaOptions = {}) {
  return new Gestura(options);
}
