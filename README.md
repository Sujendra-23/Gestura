# GESTURA

A local-first spatial interaction studio and a renderer-independent TypeScript SDK. Create and manipulate a 3D scene with text, browser speech recognition, mouse controls, or MediaPipe hand tracking. OpenAI interpretation is optional and always runs through the Python backend.

![Actual Studio browser test capture](docs/studio-desktop.png)

## Run locally

Requirements: Node 22.12+ (tested with Node 26.8.1), pnpm 10.32.1, Python 3.11+ (tested with 3.13). Camera access requires localhost or HTTPS. No API key is needed for the Studio.

```sh
npm install -g pnpm@10.32.1
pnpm install --frozen-lockfile
pnpm setup:vision
pnpm dev
```

Open http://127.0.0.1:5173. The setup script downloads the hand model directly from Google's official MediaPipe storage and copies WASM from the installed package. It requires network access once. Camera inference and local commands work without external services afterward. The downloaded assets are intentionally ignored by Git.

Optional Python API, in a second terminal:

```sh
python3 -m venv apps/api/.venv
apps/api/.venv/bin/python -m pip install -r apps/api/requirements.lock
cp apps/api/.env.example apps/api/.env
# Set OPENAI_API_KEY in apps/api/.env if you want OpenAI.
cd apps/api
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The backend loads only `apps/api/.env`, never the pre-existing root `.env`. `OPENAI_MODEL` defaults to `gpt-5.4-mini`, verified against [OpenAI's model documentation](https://developers.openai.com/api/docs/models/gpt-5.4-mini). Override it for a model available to your account. The API key stays on the backend. The live request and SDK execution passed; see [verification evidence](docs/LIVE_VERIFICATION.md). Automated provider tests remain mocked.

## Use the Studio

- Click an object, then edit its properties. Press G, R, or S to show move, rotate, or scale controls; V returns to selection. Drag the background to orbit, scroll to zoom.
- Press `/` to focus the command box. Try **Create three cubes in a row**, **Select the first cube**, then **Move it left and make it twice as big**.
- Other commands: **Create a red sphere**, **Move it forward**, **Reduce its size**, **Rotate it 45 degrees**, **Change its color to blue**, **Duplicate this object**, **Delete this object**, **Reset the scene**.
- Delete and reset always open a confirmation dialog. ⌘/Ctrl Z undoes; Shift ⌘/Ctrl Z redoes. Export scene downloads JSON. Scene/history are session-only.
- Enable camera deliberately. In **Grab & release** mode, point to aim, pinch and hold to select and drag, and open your palm to deselect. Choose **Swipe rotation** to keep an object selected while moving an open hand to rotate it. Keep your primary hand visible, facing the camera, in even lighting. The live preview shows all detected hands with landmark overlays.
- Start listening to use browser speech recognition. Grant microphone access if asked. Browser/vendor support varies and recognition may use a remote browser-vendor service. Typed commands are always available.
- The Device checks panel offers guided open-palm, swipe and lighting trials with explicit pass/fail/not-run results; see [device-check guide](docs/DEVICE_CHECKS.md).
- The developer console shows real session SDK events with expandable JSON. Its SDK tab and the top navigation offer quick documentation.

Processing modes: **Local** always uses deterministic parsing. **Auto** uses local parsing first and sends unsupported/ambiguous commands to the API. **OpenAI** requests API interpretation first. Both remote paths fall back to local parsing on failure; the UI reports the actual interpreter. Only command text, object context, and bounded recent context can go to the backend. Camera frames are never uploaded.

## Architecture and repository

```mermaid
flowchart LR
  Camera --> Worker[MediaPipe worker]
  Worker --> Gestures[Independent gesture classifier]
  Gestures --> Fusion
  Speech[Web Speech / typed command] --> Fusion
  Selection[Selected / pointed object + timestamps] --> Fusion
  Fusion --> Local[Local intent parser]
  Fusion --> API[FastAPI → OpenAI structured output]
  Local --> Validation[Zod action validation]
  API --> Pydantic --> Validation
  Validation --> SDK[SDK event bus + atomic reducer + history]
  SDK --> Adapter[SceneAdapter]
  Adapter --> Scene[React Three Fiber Studio]
```

| Location                    | Responsibility                                                            |
| --------------------------- | ------------------------------------------------------------------------- |
| `apps/studio`               | React/Vite/Tailwind UI, Three Fiber viewport, inspector, input controls   |
| `apps/api`                  | FastAPI, Pydantic, official OpenAI SDK, bounded interpretation API        |
| `packages/sdk`              | Types, validation, parser, fusion, event bus, lifecycle, plugins, history |
| `packages/vision-mediapipe` | Real MediaPipe worker, smoothing, classification, camera cleanup          |
| `packages/voice-web`        | Browser speech lifecycle, transcripts, unsupported/error handling         |
| `packages/three-adapter`    | State adapter, ray selection, offset-preserving plane dragging            |
| `examples`                  | Compiled-by-typecheck vanilla, custom adapter/action, React integrations  |
| `tests`                     | Playwright browser workflows, including synthetic camera input            |
| `docs`                      | Engineering guides, real screenshots, verification report                 |

The SDK does not import React, Three.js, MediaPipe, browser voice APIs, or the backend. Transform actions use bounded world-space coordinates, radians, and multiplicative scale. All batches are validated against a cloned scene before commit. Custom actions are explicitly registered by trusted host code and cannot be invoked by model output.

## SDK

Packages are local workspace packages; none have been published. Build distributable ESM and declaration files using `pnpm build:sdk`. For another local monorepo, add the packages as workspace/file dependencies or create local tarballs with `pnpm pack` in each package after building.

```ts
import { createGestura, initialScene, type SceneState } from "@gestura/sdk";

let scene: SceneState = initialScene();
const gestura = createGestura();
gestura.setSceneAdapter({
  getState: () => scene,
  setState: (next) => {
    scene = next;
  },
});
gestura.on("actionCompleted", ({ operations }) => console.log(operations));
await gestura.start();
await gestura.execute(gestura.interpret("Create a blue cube"));
await gestura.stop();
```

See [SDK guide](docs/SDK_GUIDE.md), [API reference](docs/API_REFERENCE.md), [architecture](docs/ARCHITECTURE.md), [fusion](docs/MULTIMODAL_FUSION.md), [gesture guide](docs/GESTURE_GUIDE.md), and [contributing](docs/CONTRIBUTING.md).

## Live OpenAI check

Save `OPENAI_API_KEY` in `apps/api/.env` and restart `pnpm dev:api`. Select **OpenAI** in the Studio to force cloud interpretation. Account API access and billing must be enabled. To test a real structured response and its execution through the SDK without accepting local fallback:

```sh
pnpm build:sdk
node scripts/verify-live-openai.mjs
```

The script writes `docs/live-openai-result.json` only after all assertions pass. A missing key or provider error is a blocked/failed live check, never a simulated success. Automated tests use mocks and never spend API credits.

## Build and verify

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
cd apps/api
.venv/bin/python -m pytest -q
```

`PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e` optionally uses an installed Chrome. Playwright starts Vite automatically, uses synthetic media for its camera initialization test, and writes actual screenshots to `docs/`. Unit gesture fixtures are synthetic landmarks. Backend provider success/failure tests use mocked SDK responses. See [engineering report](docs/ENGINEERING_REPORT.md) for executed checks and limits.

## Limits and next steps

Physical camera capture, landmark overlays, pinch recognition, selection and dragging have been manually observed with a human hand in Chrome; see [live verification](docs/LIVE_VERIFICATION.md). Real spoken directional commands have also been transcribed and executed through the SDK. A real OpenAI structured response has also been validated and executed through the SDK. Lighting tolerance and the full gesture sequence remain unverified. Gesture confidence is a heuristic score, not calibrated probability. The primary detected hand controls selection; additional hands are visualized. SpeechRecognition is not supported consistently across browsers and is not an offline guarantee.

The local parser intentionally supports a bounded English command grammar; ambiguous references request selection. A create-and-edit compound is supported locally, while the remote interpreter is instructed not to invent newly created IDs. Commands are serialized; a second spoken command during interpretation is ignored. Undo/redo restores scene snapshots; camera dragging is grouped with its initial selection, and the console is an ephemeral event stream rather than a durable audit log.

Immersive VR rendering and session controls are implemented with `@react-three/xr`; stereo entry/rendering/exit pass under explicitly labeled development emulation. Physical VR hardware is unverified. See [XR guide](docs/XR_GUIDE.md). No collaboration, persistence/import UI, object-level multi-user authorization, deployment, or registry publishing is included. The backend is a local development service with restricted CORS, body and request limits; authentication and a distributed rate limiter are needed before exposing it publicly. Three.js remains a large vendor chunk. A future release should add calibrated gesture datasets, multiple-hand identity tracking, full XR adapters, richer parsing, persistence, and device benchmarks.

Existing `.env`, RocketRide configuration, and other workspace files were preserved. No packages were published. GitHub publication is performed only when explicitly requested by the owner.
