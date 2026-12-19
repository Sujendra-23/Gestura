# GESTURA engineering report

Implemented in the supplied workspace on December 18, 2026. Existing environment and RocketRide files were preserved. A local Git repository was initialized. The initial implementation handoff did not publish packages, push to a remote, or deploy infrastructure. GitHub publication was subsequently requested explicitly by the owner.

## OpenAI migration follow-up

The owner subsequently chose OpenAI in place of Anthropic. The current backend uses the official OpenAI Python SDK and Responses API structured outputs with `store=False`, configurable `OPENAI_MODEL=gpt-5.4-mini`, and `OPENAI_API_KEY` from the ignored backend environment file. The Studio and SDK now expose `openai` mode/engine and OpenAI privacy text. Current setup is documented in README; the original implementation notes and initial test counts below describe the earlier handoff. Migration checks passed: 50 frontend/package tests, 16 backend tests, five browser tests, lint, strict TypeScript, all package builds and the Studio production build. A real OpenAI API call then returned two validated operations that executed successfully through the SDK in 2,202 ms. Evidence and limitations are recorded in [live verification](LIVE_VERIFICATION.md) and [the machine-readable result](live-openai-result.json).

## Delivered

- Studio: React/TypeScript/Vite/Tailwind interface; real React Three Fiber scene with cube, sphere and cylinder meshes, lighting, grid, orbit and transform controls, labels, selection edges, object hierarchy, numeric properties and color inspector.
- Shared editing: create/select/move/rotate/scale/color/duplicate/delete/reset, atomic compound plans, typed commands, mouse and keyboard controls, undo/redo, scene JSON export and explicit destructive confirmation.
- Four reusable packages: core SDK, MediaPipe vision, Web Speech voice, and Three.js adapter. All build ESM and declarations; vision additionally emits a worker asset. Vanilla/custom action/custom adapter and React examples compile under root strict TypeScript.
- Vision: official downloaded hand model, local matching WASM, worker inference, two-hand landmark overlays, primary-hand classification, palm-relative normalization, smoothing, pinch hysteresis, pose debounce, timestamped swipe detection, mirrored ray cursor, offset-preserving camera-plane drag, lost-hand handling and camera cleanup.
- Voice: supported browser recognition, interim/final transcripts, continuous recognition setting, explicit stop, errors and typed fallback. Physical speech was not tested at the initial handoff; directional speech-to-action checks now pass as documented in the follow-up.
- Intent/fusion: bounded deterministic English parser, selection/name/ordinal resolution, pronouns, compound all-or-nothing validation, expiring pointing evidence, confidence and clarification. Remote modes use the same execution boundary and report the interpreter actually used.
- Backend: FastAPI, official asynchronous Anthropic SDK with structured Pydantic output, secret isolation, request limits, controlled timeouts/retry configuration, restricted development CORS and safe errors. No actual Anthropic call was made.
- Developer console: bounded ephemeral SDK events and JSON, SDK example tab, docs/settings dialogs, privacy copy and WebXR capability detection.
- Quality: ESLint, Prettier, pinned JS lockfile and Python requirements lock, GitHub Actions workflow, automated tests, actual desktop/mobile screenshots and browser timing script.

Repository responsibilities and a Mermaid architecture diagram are in [README](../README.md) and [architecture](ARCHITECTURE.md). Public contracts and integration instructions are in [SDK guide](SDK_GUIDE.md) and [API reference](API_REFERENCE.md).

## Executed verification

| Check                                                         | Observed result                                                                                 |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                              | Passed                                                                                          |
| Isolated fresh manifest/lockfile install with `--offline`     | All 341 packages installed using the existing package cache                                     |
| `pnpm lint`                                                   | Passed                                                                                          |
| `pnpm test`                                                   | 50 tests passed across five files                                                               |
| `pnpm build`                                                  | Strict typecheck including examples, all four package builds and Studio production build passed |
| Built core SDK imported directly in Node                      | Created a row; scene contained six objects                                                      |
| Python pytest                                                 | 13 passed                                                                                       |
| Playwright full suite, with cold Studio Vite dependency cache | Four passed in 11.7 seconds                                                                     |
| Production preview camera/inference timing run                | Real bundled model/worker processed synthetic webcam frames; no uncaught page errors            |
| Live Python service health                                    | `status: ok`, `claudeConfigured: false`                                                         |

Frontend/package tests cover example commands, compound operations, decimals, clarification/ambiguity, bounds and unknown IDs, atomic failure, scene limits, event unsubscribe, SDK lifecycle/plugins, undo/redo, custom actions, context expiration/priority, synthetic gestures and pinch release, swipe trajectories, smoothing, Three.js ray/drag offset geometry, speech wrappers, and actual inspector editing through the SDK.

Backend tests cover missing key, valid mocked provider output, invalid IDs, unsupported actions, invalid structured output, timeout, recomputed destructive confirmation, request validation/size, denied origins, global quota and provider rate limits. These are mocks, not live Claude validation.

Playwright covers real WebGL loading, selection, compound command transforms, creation, inspector values, event delivery, cancelled/confirmed deletion, undo, API failure fallback, camera permission denial, a 390px viewport without horizontal overflow, and real MediaPipe worker inference on browser-generated synthetic video. Desktop/mobile images in this directory are actual test captures. Tests did not feed human-hand video or real speech.

A camera test exposed MediaPipe's classic-loader incompatibility with module workers; selecting its module-compatible WASM resolver fixed it. A subsequent cold run exposed Vite discovering the worker-only dependency late and reloading the page; explicit dependency pre-optimization fixed that cold-start path. The final complete suite passed after clearing the Studio dependency cache. React Strict Mode was removed after Three.js HTML label cleanup produced development warnings.

Build warnings remain for upstream Zod comment annotations and the large Three.js vendor chunk; neither prevents builds. Approximate emitted sizes from the verified build: application JS 144 kB, Three.js/rendering vendor JS 1.20 MB (335 kB gzip), vision worker 126 kB. No real-device frame-rate guarantee is claimed.

The exact measured frame intervals and last visible inference round trip are in [performance.json](performance.json). Those samples use headless Chromium and software WebGL on this machine with synthetic video; they are development evidence, not a hardware benchmark or tracking-accuracy score. `pnpm measure` reruns the script against the running Studio. Set `GESTURA_URL` and `GESTURA_MEASUREMENT_ENV` to describe an alternate server accurately.

## Start and configuration

```sh
pnpm dev             # http://127.0.0.1:5173
pnpm dev:api         # optional API at http://127.0.0.1:8000
pnpm build
pnpm preview         # production preview at http://127.0.0.1:4173
```

Fresh setup requires `pnpm install`, `pnpm setup:vision`, and a backend virtual environment/install if using the API. Full commands are in README. The supplied environment already has dependencies and vision assets installed.

Optional `apps/api/.env`:

```dotenv
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.4-mini
```

No frontend key is used. The existing root `.env` was not read or modified. The API reports missing configuration as 503; the Studio switches to the local parser. To use OpenAI, supply your own key, restart the backend, select OpenAI mode and confirm the UI engine result. Account access/billing can still reject a configured model; the app must then fall back locally.

## Live verification follow-up

Physical camera/landmark detection, pinch selection and dragging have now been observed in the installed Chrome browser with an actual human hand. See [live verification evidence](LIVE_VERIFICATION.md) for timestamps, object positions and the narrower remaining checks. Real speech-to-action was subsequently observed for directional commands with interim/final transcripts and completed SDK operations. The subsequent OpenAI migration includes a successful real provider call and SDK execution; see the migration follow-up above. The earlier automated results above remain unchanged.

## Manual verification still required

1. Open Studio in Chrome on localhost, enable camera and grant permission. Confirm live video, 21 landmarks per detected hand and handedness labels. Test real pointing, pinch selection, dragging without an initial jump, release/open palm, and all swipe directions. Change lighting/hand distance and test camera disconnection. Disable camera and check the device indicator turns off.
2. Start listening in a supported browser and grant microphone access. Try the README commands and compare interim/final transcripts. Stop listening; test denied permissions and an unsupported browser. Browser speech may use the vendor's network service.
3. Configure a personal OpenAI API credential and test an instruction beyond the local grammar. Verify the displayed engine is OpenAI, then remove the key or disconnect the service and confirm local fallback. Confirm no footage is sent.

The initial handoff had no physical-device or live-provider verification. The follow-up live camera observations are documented separately; the full controlled gesture sequence still requires completion. Real spoken directional commands were transcribed and executed during the follow-up, and the replacement OpenAI cloud integration subsequently passed a real request. Automated fixtures do not establish human gesture accuracy.

## Remaining boundaries

This is a local single-user foundation. Immersive VR session rendering and explicit development emulation are now implemented; physical headset validation is still pending. See XR_GUIDE.md. There is no scene persistence/import UI, collaboration or public API authentication. Scene state and an 80-event console stay in memory, with up to 100 history snapshots. Additional hands are visualized; only the primary hand drives control. Gestures use tunable heuristics rather than a calibrated model, and the local parser uses a bounded English grammar. Remote create-and-edit plans are constrained to avoid invented future object IDs. During interpretation, a new command is ignored until the current request finishes.

Before public hosting, add server authentication, distributed quotas and production transport/proxy configuration. Before registry release, review API stability, licensing and packaging in the target host. No paid resources or remote publication were used.
