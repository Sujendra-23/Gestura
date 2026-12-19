import { describe, it, expect, vi } from "vitest";
import {
  applyOperations,
  createGestura,
  EventBus,
  FusionEngine,
  initialScene,
  intentSchema,
  parseLocal,
  type SceneState,
} from "../src";
const selected = () => ({ ...initialScene(), selectedId: "cube-1" });
describe("local interpretation", () => {
  it.each([
    "Create a cube.",
    "Create a red sphere.",
    "Create three cubes in a row.",
    "Select the first cube.",
    "Move this object to the left.",
    "Move the object forward.",
    "Make it twice as big.",
    "Reduce its size.",
    "Rotate it 45 degrees.",
    "Change its color to blue.",
    "Duplicate this object.",
    "Delete this object.",
    "Reset the scene.",
    "Move the selected cube left and make it twice as big.",
  ])("supports %s", (text) => {
    const intent = parseLocal(text, selected());
    expect(intent.clarification).toBeNull();
    expect(intent.operations.length).toBeGreaterThan(0);
    expect(intentSchema.safeParse(intent).success).toBe(true);
  });
  it("creates a row and chains operations on newly created objects", () => {
    const result = parseLocal(
      "Create three blue cubes and make it twice as big",
      initialScene(),
    );
    const next = applyOperations(initialScene(), result.operations);
    expect(next.objects).toHaveLength(6);
    expect(next.objects.at(-1)?.scale).toEqual([2, 2, 2]);
    expect(next.objects.at(-1)?.color).toBe("#739bc9");
  });
  it("resolves object names and ordinals", () => {
    const scene = applyOperations(initialScene(), [
      { type: "create", kind: "cube" },
    ]);
    expect(parseLocal("select the second cube", scene).operations).toEqual([
      { type: "select", targetId: "cube-2" },
    ]);
    expect(parseLocal("paint Cube 01 blue", scene).operations[0]).toMatchObject(
      { targetId: "cube-1" },
    );
  });
  it("does not silently run a partial compound", () => {
    expect(
      parseLocal("move it left and fly to mars", selected()).operations,
    ).toEqual([]);
  });
  it("requires a referent", () =>
    expect(parseLocal("move it left", initialScene()).clarification).toContain(
      "Which object",
    ));
  it("preserves decimals", () =>
    expect(
      parseLocal("move it left 1.5", selected()).operations[0],
    ).toMatchObject({ delta: [-1.5, 0, 0] }));
  it("detects ambiguity", () => {
    const scene = applyOperations(initialScene(), [
      { type: "create", kind: "cube" },
    ]);
    scene.selectedId = null;
    expect(parseLocal("move cube left", scene).clarification).toContain(
      "Which cube",
    );
  });
  it.each([
    "open a website",
    "move it 999 units left",
    "scale it 0",
    "rotate it 999999 degrees",
    "create 99 cubes",
  ])("rejects unsupported or unbounded %s", (text) =>
    expect(parseLocal(text, selected()).operations).toEqual([]),
  );
  it("requires confirmation for destructive operations", () => {
    expect(parseLocal("delete it", selected()).requiresConfirmation).toBe(true);
  });
});
describe("validation", () => {
  it("rejects invented IDs, extra fields, invalid colors, nonfinite and invalid scale", () => {
    const scene = initialScene();
    for (const op of [
      { type: "delete", targetId: "fake" },
      { type: "create", kind: "cube", code: "alert(1)" },
      { type: "color", targetId: "cube-1", color: "url(evil)" },
      { type: "move", targetId: "cube-1", delta: [Infinity, 0, 0] },
      { type: "scale", targetId: "cube-1", factor: 0 },
    ])
      expect(() => applyOperations(scene, [op])).toThrow();
  });
  it("rejects out-of-bound resulting transforms atomically", () => {
    const scene = selected();
    expect(() =>
      applyOperations(scene, [
        { type: "move", targetId: "cube-1", delta: [1, 0, 0] },
        { type: "scale", targetId: "cube-1", factor: 10 },
        { type: "scale", targetId: "cube-1", factor: 10 },
      ]),
    ).toThrow();
    expect(scene.objects[0].position[0]).toBe(-2);
  });
  it("caps total objects", () => {
    let scene = initialScene();
    for (let i = 0; i < 9; i++)
      scene = applyOperations(scene, [
        { type: "create", kind: "cube", count: 10 },
      ]);
    expect(() =>
      applyOperations(scene, [{ type: "create", kind: "cube", count: 10 }]),
    ).toThrow();
  });
});
describe("fusion", () => {
  it("resolves a recent pointed referent and expires it", () => {
    const fusion = new FusionEngine();
    fusion.pointAt("sphere-1", 0.95, 1000);
    expect(
      fusion.interpret("duplicate that", initialScene(), 2000).operations[0],
    ).toMatchObject({ targetId: "sphere-1" });
    expect(
      fusion.interpret("duplicate that", initialScene(), 4000).clarification,
    ).not.toBeNull();
  });
  it("prefers selected object; rejects weak, missing and future points", () => {
    const fusion = new FusionEngine();
    fusion.pointAt("sphere-1", 0.95, 1000);
    expect(fusion.context(selected(), 2000).selectedId).toBe("cube-1");
    fusion.pointAt("sphere-1", 0.1, 1000);
    expect(fusion.context(initialScene(), 2000).selectedId).toBeNull();
    fusion.pointAt("unknown", 1, 1000);
    expect(fusion.context(initialScene(), 2000).selectedId).toBeNull();
    fusion.pointAt("sphere-1", 1, 9000);
    expect(fusion.context(initialScene(), 2000).selectedId).toBeNull();
  });
});
describe("SDK", () => {
  const setup = () => {
    let scene: SceneState = initialScene();
    const sdk = createGestura();
    sdk.setSceneAdapter({
      getState: () => scene,
      setState: (next) => {
        scene = next;
      },
    });
    return sdk;
  };
  it("has typed subscriptions and unsubscribe", () => {
    const bus = new EventBus(),
      fn = vi.fn();
    const off = bus.on("handLost", fn);
    bus.emit("handLost", { timestamp: 1 });
    off();
    bus.emit("handLost", { timestamp: 2 });
    expect(fn).toHaveBeenCalledOnce();
  });
  it("manages lifecycle and plugins idempotently", async () => {
    const plugin = { name: "test", start: vi.fn(), stop: vi.fn() };
    const sdk = createGestura({ plugins: [plugin] });
    await sdk.start();
    await sdk.start();
    expect(plugin.start).toHaveBeenCalledOnce();
    expect(sdk.getState().running).toBe(true);
    await sdk.stop();
    expect(plugin.stop).toHaveBeenCalledOnce();
  });
  it("executes, emits, selects, undo and redo", async () => {
    const sdk = setup(),
      done = vi.fn();
    sdk.on("actionCompleted", done);
    await sdk.execute(sdk.interpret("create a blue cube"));
    expect(done).toHaveBeenCalledOnce();
    expect(sdk.getState().scene.objects).toHaveLength(4);
    sdk.undo();
    expect(sdk.getState().scene.objects).toHaveLength(3);
    sdk.redo();
    expect(sdk.getState().scene.objects).toHaveLength(4);
  });
  it("enforces confirmation at the execution boundary", async () => {
    const sdk = setup();
    await expect(sdk.execute([{ type: "reset" }])).rejects.toThrow(
      "confirmation",
    );
    await sdk.execute([{ type: "reset" }], { confirmed: true });
  });
  it("does not let a caller mutate state", () => {
    const sdk = setup();
    sdk.getState().scene.objects.length = 0;
    expect(sdk.getState().scene.objects).toHaveLength(3);
  });
  it("registers custom actions independently of untrusted intents", async () => {
    const sdk = setup();
    sdk.registerAction("export", async (p) => p);
    expect(await sdk.executeCustom("export", "ok")).toBe("ok");
    sdk.unregisterAction("export");
    await expect(sdk.executeCustom("export", {})).rejects.toThrow();
  });
});
