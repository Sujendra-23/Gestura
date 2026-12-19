import { z } from "zod";
export const colors = {
  sage: "#a7c8ae",
  blue: "#739bc9",
  red: "#ce7c72",
  orange: "#d5a574",
  purple: "#a291c2",
  white: "#e4e5e7",
  green: "#8bb89b",
  yellow: "#d8c477",
  pink: "#cf92b1",
  black: "#34383e",
} as const;
export const vecSchema = z.tuple([
  z.number().finite().min(-50).max(50),
  z.number().finite().min(-50).max(50),
  z.number().finite().min(-50).max(50),
]);
export type Vec3 = z.infer<typeof vecSchema>;
export const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const objectSchema = z
  .object({
    id: z.string().min(1).max(80),
    name: z.string().min(1).max(80),
    kind: z.enum(["cube", "sphere", "cylinder"]),
    position: vecSchema,
    rotation: vecSchema,
    scale: z.tuple([
      z.number().min(0.1).max(10),
      z.number().min(0.1).max(10),
      z.number().min(0.1).max(10),
    ]),
    color: colorSchema,
  })
  .strict();
export type SceneObject = z.infer<typeof objectSchema>;
export interface SceneState {
  objects: SceneObject[];
  selectedId: string | null;
}
const target = z.string().min(1).max(80);
export const operationSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("create"),
      kind: z.enum(["cube", "sphere", "cylinder"]),
      color: colorSchema.optional(),
      count: z.number().int().min(1).max(10).optional(),
    })
    .strict(),
  z.object({ type: z.literal("select"), targetId: target.nullable() }).strict(),
  z
    .object({ type: z.literal("move"), targetId: target, delta: vecSchema })
    .strict(),
  z
    .object({ type: z.literal("rotate"), targetId: target, delta: vecSchema })
    .strict(),
  z
    .object({
      type: z.literal("scale"),
      targetId: target,
      factor: z.number().finite().min(0.1).max(10),
    })
    .strict(),
  z
    .object({ type: z.literal("color"), targetId: target, color: colorSchema })
    .strict(),
  z.object({ type: z.literal("duplicate"), targetId: target }).strict(),
  z.object({ type: z.literal("delete"), targetId: target }).strict(),
  z.object({ type: z.literal("reset") }).strict(),
  z
    .object({
      type: z.literal("update"),
      targetId: target,
      changes: objectSchema.omit({ id: true, kind: true }).partial(),
    })
    .strict(),
]);
export type Operation = z.infer<typeof operationSchema>;
export const intentSchema = z
  .object({
    operations: z.array(operationSchema).max(30),
    confidence: z.number().min(0).max(1),
    clarification: z.string().max(500).nullable(),
    requiresConfirmation: z.boolean(),
    engine: z.enum(["local", "claude"]),
  })
  .strict();
export type Intent = z.infer<typeof intentSchema>;
export const destructive = (operations: Operation[]) =>
  operations.some((o) => o.type === "delete" || o.type === "reset");
export function initialScene(): SceneState {
  return {
    selectedId: null,
    objects: [
      {
        id: "cube-1",
        name: "Cube 01",
        kind: "cube",
        position: [-2, 0.65, 0],
        rotation: [0, 0.25, 0],
        scale: [1, 1, 1],
        color: colors.sage,
      },
      {
        id: "sphere-1",
        name: "Sphere 01",
        kind: "sphere",
        position: [0, 0.7, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: colors.orange,
      },
      {
        id: "cylinder-1",
        name: "Cylinder 01",
        kind: "cylinder",
        position: [2, 0.75, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: colors.blue,
      },
    ],
  };
}
/** Pure, atomic reducer. Validate the complete batch before committing it to an adapter. */
export function applyOperations(input: SceneState, raw: unknown): SceneState {
  const operations = z.array(operationSchema).max(30).parse(raw);
  const state: SceneState = structuredClone(input);
  for (const op of operations) {
    const object =
      "targetId" in op
        ? state.objects.find((o) => o.id === op.targetId)
        : undefined;
    if ("targetId" in op && op.targetId !== null && !object)
      throw new Error(`Object does not exist: ${op.targetId}`);
    if (op.type === "reset") {
      Object.assign(state, initialScene());
      continue;
    }
    if (op.type === "create" || op.type === "duplicate") {
      if (
        state.objects.length + (op.type === "create" ? (op.count ?? 1) : 1) >
        100
      )
        throw new Error("Scene limit: 100 objects");
      for (let i = 0; i < (op.type === "create" ? (op.count ?? 1) : 1); i++) {
        const kind = op.type === "create" ? op.kind : object!.kind;
        let n = 1;
        while (state.objects.some((o) => o.id === `${kind}-${n}`)) n++;
        const next: SceneObject =
          op.type === "duplicate"
            ? {
                ...structuredClone(object!),
                id: `${kind}-${n}`,
                name: `${kind[0].toUpperCase() + kind.slice(1)} ${String(n).padStart(2, "0")}`,
                position: [
                  object!.position[0] + 1.5,
                  object!.position[1],
                  object!.position[2],
                ],
              }
            : {
                id: `${kind}-${n}`,
                name: `${kind[0].toUpperCase() + kind.slice(1)} ${String(n).padStart(2, "0")}`,
                kind,
                position: [i * 1.6, 0.75, 2],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
                color: op.color ?? colors.sage,
              };
        state.objects.push(objectSchema.parse(next));
        state.selectedId = next.id;
      }
      continue;
    }
    if (op.type === "select") {
      state.selectedId = op.targetId;
      continue;
    }
    if (op.type === "delete") {
      state.objects = state.objects.filter((o) => o.id !== op.targetId);
      if (state.selectedId === op.targetId) state.selectedId = null;
      continue;
    }
    if (!object) throw new Error("Missing target");
    switch (op.type) {
      case "move":
        object.position = object.position.map(
          (v, i) => v + op.delta[i],
        ) as Vec3;
        break;
      case "rotate":
        object.rotation = object.rotation.map(
          (v, i) => v + op.delta[i],
        ) as Vec3;
        break;
      case "scale":
        object.scale = object.scale.map((v) => v * op.factor) as Vec3;
        break;
      case "color":
        object.color = op.color;
        break;
      case "update":
        Object.assign(object, op.changes);
        break;
    }
    objectSchema.parse(object);
  }
  return state;
}
