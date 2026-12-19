# Multimodal fusion

Fusion runs outside React and rendering. A normalized gesture position is raycast into the current camera scene by the adapter. A POINT/PINCH hit supplies object ID, confidence and wall-clock time to `FusionEngine.pointAt`. Events older than 2.5 seconds, future-dated events, unknown object IDs and confidence below 0.7 are ignored. A fresh selected object takes priority over a pointing hint.

Finalized voice and typed commands share the same interpretation path. Explicit names such as Cube 01 and ordinals such as first cube resolve against scene contents. Pronouns such as this, it and that resolve to selection or the recent pointing target. With neither, the parser returns a clarification and no operations. Multiple matching shapes without a selected match are ambiguous. Compound plans are all-or-nothing; an unsupported clause prevents earlier clauses from running.

Examples:

- Select cube-1, say “make this blue”: color operation targets cube-1.
- Point at sphere-1, say “duplicate that” within the TTL: duplicate operation targets sphere-1.
- “Move it left” with no selection/recent point: clarification asks which object.

The browser serializes command interpretation and validates again at execution to handle scene changes during provider latency. If a target was deleted, the entire plan fails. No provider can invoke a custom plugin action or execute script. Gesture context is reset when input/SDK stops. Scene resets/undo may change IDs; context is used only if its ID still exists.

`recentContext` exists as a bounded backend request field; Studio currently sends an empty list to minimize retained personal text. It does not perform conversational coreference across a long voice history. Heuristic intent confidence and gesture stability scores are not statistical guarantees. A future fusion adapter can incorporate XR poses or robotic state through the same SceneAdapter and pointing API without importing React.
