import { mkdir, writeFile, cp } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
const require = createRequire(
  new URL("../packages/vision-mediapipe/package.json", import.meta.url),
);
const target = new URL("../apps/studio/public/", import.meta.url);
await mkdir(new URL("models/", target), { recursive: true });
const url =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const response = await fetch(url);
if (!response.ok)
  throw new Error(`Official model download failed: ${response.status}`);
await writeFile(
  new URL("models/hand_landmarker.task", target),
  Buffer.from(await response.arrayBuffer()),
);
await cp(
  join(dirname(require.resolve("@mediapipe/tasks-vision")), "wasm"),
  new URL("wasm/", target),
  { recursive: true },
);
console.log(
  "Official hand model and installed-version WASM copied to Studio public assets.",
);
