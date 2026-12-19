# Architecture

The Studio owns presentation and input permission controls. SDK state is authoritative; no rendering package implements its own business rules. React observes scene snapshots through `useSyncExternalStore`. ThreeSceneAdapter connects state reads/writes without imposing a React dependency on the adapter package.

Camera capture lives in HandTracker. Video frames are transferred as ImageBitmaps to an ES module worker at a maximum of about 15 requests per second. Only one is in flight. MediaPipe's synchronous inference stays off the UI thread; bitmaps close after inference and workers/tracks terminate on stop, failure or component cleanup. CPU delegation is intentional for worker portability. Initialization is asynchronous and bounded by a timeout. All 21 points and connections are drawn locally; the first detected hand drives smoothed gestures.

GestureClassifier and LandmarkSmoother have no MediaPipe or DOM imports. The classifier uses palm-relative distances, two-frame pose debounce, pinch hysteresis, a timestamped wrist trail, and swipe cooldown. They can be tested with fixtures or reused with another tracker. The voice package has no language-model dependency.

FusionEngine operates on time-limited pointing evidence and scene selection. The parser returns a bounded typed plan or a clarification. Local actions commit atomically to a cloned scene. OpenAI requests carry scene context to FastAPI; Pydantic validates its structured response and known target IDs before Zod and the reducer validate again in the browser. No model response is executable code.

Undo and redo are bounded scene snapshot stacks. Session events are bounded to 80 entries, stored only in memory. The camera has no network frame-upload code. Speech and optional OpenAI privacy differ from local vision and are disclosed in Settings.

The local-development API binds to loopback, restricts development origins, limits bodies to 64 KiB and interpretation requests to 30/minute globally, applies a 15-second outer deadline, and uses one official SDK retry with a 12-second request timeout. It returns controlled error messages and never logs transcripts, prompts or secrets. A public server requires authentication, distributed quotas, transport security and a production deployment design.

```mermaid
flowchart TD
  V[Video frame] --> W[Worker inference]
  W --> L[21 landmarks / handedness]
  L --> S[Smoothing + gesture classifier]
  S --> R[Raycasting + drag plane]
  R --> F[Selection / pointing context]
  T[Text or finalized speech] --> F
  F --> P[Local parser / optional backend]
  P --> A[Allowlisted validated plan]
  A --> C{Destructive?}
  C -->|yes| U[User confirmation]
  C -->|no| E[SDK atomic execution]
  U --> E
  E --> D[Scene adapter]
  D --> UI[Rendered scene + inspector]
  E --> H[History + event console]
```

MediaPipe assets are downloaded from Google's official distribution, with WASM copied from the locked npm dependency to avoid binary/API mismatch. R3F 9 is paired with React 19 according to its [official compatibility guidance](https://r3f.docs.pmnd.rs/getting-started/introduction). The OpenAI integration uses the [documented Responses API `responses.parse` / `text_format` interface](https://developers.openai.com/api/docs/guides/structured-outputs) with `store=False`. A provider wire schema uses nested `anyOf` unions and homogeneous 3-element numeric arrays; the server converts and revalidates it against the SDK action contract. The server supplies `engine: "openai"` and recomputes destructive confirmation. See [MediaPipe documentation](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) for detector semantics.
