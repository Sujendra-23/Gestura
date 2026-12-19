# Live-device verification — December 18, 2026

These observations came from the installed Chrome browser on the user's MacBook Air, using its physical camera. They are separate from Playwright's synthetic camera fixtures. No webcam images or audio were added to the repository.

## Physical hand: partial pass

- Accepted Chrome's one-time camera permission for `http://127.0.0.1:5173`.
- Observed live camera video with actual human hand landmarks and connecting lines.
- Observed primary-hand label `Right`, `handDetected`, and `FIST` and `PINCH` transitions in the live SDK console.
- At 16:22:51 local time, the gesture path selected `cylinder-1`; no mouse object-selection action had been performed by the agent.
- Consecutive gesture-driven `update` operations moved the cylinder from `[2, 0.75, 0]` to `[2.289064182991156, 0.45188503640751243, -0.03933394275779989]` by 16:22:53. Its inspector displayed `[2.29, 0.45, -0.04]`.
- Further live pinch movement selected and moved `cube-1` and then `cylinder-1` around 16:23:29–32.
- Observed inference round-trip samples of 32, 33 and 47 ms in the UI. These isolated samples are not a performance distribution. Displayed confidence is heuristic, not calibrated accuracy.
- Disabled the camera after the check; UI returned to Enable camera and emitted `handLost` at 16:23:48.

This establishes real camera capture, visible landmarks, primary handedness reporting, pinch recognition, ray selection, gesture-driven object movement and explicit camera stop. Open-palm release, all swipe directions, lighting robustness, hand identity changes, and disconnect recovery have not yet been verified with a controlled physical sequence. No broad gesture-accuracy claim is made.

## Real speech: pass for directional commands

Accepted Chrome's one-time microphone permission and observed real browser recognition in the installed Chrome session, without a recognition mock or injected transcripts.

- At 16:24:30–31, observed interim transcripts progressing through “Move”, “Move it”, and “Move it up”, followed by a finalized `voiceTranscript` for “Move it up”.
- At 16:24:31, the SDK interpreted and completed `move` on `sphere-1` with delta `[0, 1, 0]`; the UI reported one operation completed.
- At 16:24:33, finalized “Move it down” produced and completed delta `[0, -1, 0]` on `sphere-1`.
- At 16:24:36, finalized “Move it right” produced and completed delta `[1, 0, 0]` on `sphere-1`.
- An earlier “Move it left” completed delta `[-1, 0, 0]` at 16:24:25.
- The unsupported spoken phrase “Why are you not moving” returned a clarification with no operations rather than silently mutating the scene.
- Stopped listening after observing these results; the UI returned to Start listening. Camera was also disabled.

This establishes physical microphone access, actual interim/final speech recognition, reference resolution, safe unsupported-language handling and speech-to-SDK scene actions. It does not establish accuracy across speakers, languages, noisy environments or all commands. Recognition used the local intent engine after transcription, not Claude. No audio recording or webcam image was retained.

## Live cloud interpreter: OpenAI — pass

The cloud integration was switched from Anthropic to OpenAI at the owner's request. The default model is configurable through `OPENAI_MODEL` and currently defaults to `gpt-5.4-mini`. The official SDK sends structured Responses API requests with server-side credentials and `store=False`.

After the owner saved an OpenAI API key locally, the backend was restarted and the real integration check passed at `2026-12-19T00:31:21.194Z` (December 18 local time). The real provider returned `color` and `move` operations targeting `cube-1`; validated SDK execution set its color to `#739bc9` and its position to `[-3, 0.65, 0]`. The measured request-and-validation duration was 2,202 ms. Local fallback was not accepted by the test. See [machine-readable result](live-openai-result.json).

The key remains in the ignored backend environment file and is not included in the result or Git history. This was one successful real request, not a general model-reliability benchmark. Physical camera and speech observations above remain actual human-device checks and used the local intent engine.

`scripts/verify-live-openai.mjs` calls the actual backend without accepting local fallback, validates the returned OpenAI intent, executes it through the built SDK and asserts the resulting cube color and position. It writes `docs/live-openai-result.json` only after assertions pass. Without a configured key it exits with a clear blocked status and makes no provider request.

```sh
# Configure OPENAI_API_KEY in apps/api/.env locally; do not paste it in chat.
# Restart pnpm dev:api, then:
node scripts/verify-live-openai.mjs
```

OpenAI migration automated verification: 50 frontend/package tests, 16 backend tests and five browser tests passed. Backend coverage includes the installed official OpenAI SDK over mocked HTTP transport to check the exact request serialization and structured schema; browser coverage includes OpenAI success labeling and validated execution. The production build, strict TypeScript and ESLint passed. These automated provider tests use no real key and are not a live API result.
