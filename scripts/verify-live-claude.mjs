/** Explicit opt-in live check: calls the running local API, never reads/prints a key. */
import { writeFile } from "node:fs/promises";
import {
  createGestura,
  initialScene,
  intentSchema,
} from "../packages/sdk/dist/index.js";
const base = process.env.GESTURA_API_URL ?? "http://127.0.0.1:8000";
const health = await fetch(`${base}/api/health`).then((response) =>
  response.json(),
);
if (!health.claudeConfigured) {
  console.error(
    "Live Claude check blocked: configure apps/api/.env and restart pnpm dev:api.",
  );
  process.exitCode = 2;
} else {
  let scene = initialScene();
  scene.selectedId = "cube-1";
  const sdk = createGestura();
  sdk.setSceneAdapter({
    getState: () => scene,
    setState: (next) => {
      scene = next;
    },
  });
  const transcript =
    "Change the selected object color to #739bc9 and move it one unit left. Return exactly one color and one move operation.";
  const started = performance.now();
  const response = await fetch(`${base}/api/interpret`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript, scene, recentContext: [] }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw new Error(
      `Live API returned HTTP ${response.status}. No local fallback is accepted by this check.`,
    );
  const intent = intentSchema.parse(await response.json());
  if (
    intent.engine !== "claude" ||
    intent.clarification ||
    intent.requiresConfirmation
  )
    throw new Error("Provider did not return an executable Claude plan.");
  if (
    intent.operations.length !== 2 ||
    !intent.operations.every(
      (operation) =>
        ["color", "move"].includes(operation.type) &&
        operation.targetId === "cube-1",
    )
  )
    throw new Error("Unexpected live interpretation.");
  await sdk.execute(intent);
  const cube = scene.objects.find((object) => object.id === "cube-1");
  if (
    cube.color !== "#739bc9" ||
    cube.position[0] !== -3 ||
    cube.position[1] !== 0.65 ||
    cube.position[2] !== 0
  )
    throw new Error("Live plan failed scene assertions.");
  const result = {
    testedAt: new Date().toISOString(),
    test: "live-anthropic-through-fastapi-and-sdk",
    status: "passed",
    engine: intent.engine,
    durationMs: Math.round(performance.now() - started),
    operationTypes: intent.operations.map((operation) => operation.type),
    targetId: "cube-1",
    verified: { color: cube.color, position: cube.position },
    limitations: "One real provider request; no general reliability claim.",
  };
  await writeFile(
    new URL("../docs/live-claude-result.json", import.meta.url),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result, null, 2));
}
