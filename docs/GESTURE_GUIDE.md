# Gesture guide

Enable the camera on localhost or HTTPS, grant browser permission, and keep a single primary hand in view. The video is mirrored; overlay X coordinates and interaction coordinates are mirrored exactly once as well. Left/right labels come from MediaPipe; their interpretation follows its input conventions. Additional detected hands have overlays but do not independently manipulate objects.

| Gesture          | Recognition                                        | Studio behavior                                        |
| ---------------- | -------------------------------------------------- | ------------------------------------------------------ |
| POINT            | Index extended; other three fingers curled         | Raycast cursor, temporary pointing context             |
| PINCH            | Thumb/index distance below 0.30 palm lengths       | Select intersected object, drag on camera-facing plane |
| PINCH hold       | Release threshold 0.48 palm lengths                | Continue drag with original grab offset                |
| OPEN_PALM        | Four fingers extended, stationary for 250ms        | Deselect                                               |
| FIST             | Four fingers curled                                | Report gesture                                         |
| SWIPE LEFT/RIGHT | Mirrored wrist X displacement ≥0.14 over 100–400ms | Rotate selection around Y                              |
| SWIPE UP/DOWN    | Wrist Y displacement ≥0.14 over 100–400ms          | Rotate selection around X                              |

Extended fingers use fingertip-to-wrist distance >1.3× joint-to-wrist distance. Classification is a tunable heuristic; folded fingers, perspective and occlusion can confuse it. Static poses debounce for two frames; open-palm release additionally requires 250ms of stability and suppresses release while moving. Swipes require speed ≥0.35 frame lengths/s and a 1.15 dominant-axis ratio, with a 650ms cooldown. Confidence rises with stable observations and is not a calibrated probability.

Points use exponential smoothing (60% new sample). A lost hand clears pinch and trajectory, emits a release/lost event and stops dragging. Camera disconnection, denied access, model failures and unsupported contexts show errors; typed commands continue to work. Disable camera to stop tracks and terminate the worker.

Tests under `packages/vision-mediapipe/tests` use synthetic landmark fixtures. The Playwright test loads the actual model and processes browser-generated synthetic video; it does not demonstrate human gesture accuracy. Physical hand tracking and camera ergonomics require the manual checklist in the engineering report.

Use the sidebar **Gesture mode** selector to choose **Grab & release** (pinch dragging and palm release) or **Swipe rotation** (preserves selection while the hand is open; swipes rotate). The guided checker sets this mode for each trial. This prevents a palm shown while preparing a swipe from silently deselecting its target.
