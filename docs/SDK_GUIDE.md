# SDK integration

`@gestura/sdk` is pure TypeScript with Zod at its trust boundary. Build with `pnpm build:sdk`; ESM, declarations, and source maps land in each package's `dist/`. The `development` export points at source for Vite workspace development. The vision package includes its bundled worker. Serve the model and matching WASM at `/models/hand_landmarker.task` and `/wasm` on your host; `scripts/setup-vision.mjs` shows the official source.

The [vanilla example](../examples/vanilla-sdk/index.ts) implements a custom `SceneAdapter`, registers a custom export action, subscribes to events, executes a command, and stops. The [React example](../examples/react-integration/GesturaExample.tsx) demonstrates a state bridge and lifecycle cleanup. Both are included in strict root typechecking.

1. Create `createGestura(options?)`.
2. Install an adapter with `getState(): SceneState` and `setState(next): void`. The host owns rendering and disposal. Adapters must commit synchronously. Replacing an adapter clears undo/redo.
3. Register plugins or custom actions from trusted application code.
4. Start the SDK, subscribe with `on`, and feed `interpret(text)` results into `execute(intent)` after checking clarification.
5. For delete/reset, show a real user confirmation then call `execute(intent, { confirmed: true })`.
6. Unsubscribe, stop inputs and the SDK on teardown. `on` returns an unsubscribe function. `off` accepts the same callback.

`getState()` returns a cloned snapshot, running status, and history availability. Start is idempotent. `undo` and `redo` restore snapshots. `execute(operations, { record: false })` can stream intermediate drag updates after an initial recorded selection.

`registerAction(name, handler)` registers a trusted host extension. Run it with `executeCustom(name, payload)` and remove it with `unregisterAction(name)`. These actions are outside the model's schema and cannot be selected by AI. Validate plugin-specific payloads in the handler.

Plugins implement `{ name, start(sdk), stop() }`. Register them in `createGestura({ plugins: [...] })`. The `gestures`, `voice` and `intent` options describe host preferences; the core does not request devices or contact a provider by itself. Studio connects the concrete input packages and backend. Plugin stop must release owned resources.

Events: gesture, handDetected, handLost, voiceStarted, voiceTranscript, intentDetected, actionStarted, actionCompleted, actionFailed, objectSelected, objectDeselected, lifecycle. Payload types are exported through `EventMap`. Gesture events carry gesture, confidence, wall-clock timestamp, normalized mirrored position and transition phase. Subscribers should not throw and should do little synchronous work.

For pointing, use `sdk.fusion.pointAt(id, confidence, Date.now())`. The default TTL is 2.5 seconds. Core `interpret` uses that context, prioritizes explicit names/selection, and emits `intentDetected`. For a remote interpreter, validate its result with `intentSchema.parse`, and still call `execute` to enforce target/bounds/confirmation checks.

Three.js hosts may use `ThreeSceneAdapter(read, write)` and `SpatialInteraction`. The latter exposes `pick`, `begin`, `drag`, and `end`. Pass normalized top-left-origin screen coordinates; it maps them to raycaster NDC. Drag captures a camera-facing plane and offset, preserving the initial grab point.
