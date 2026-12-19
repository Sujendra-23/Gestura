# Immersive XR

Studio now wraps the same scene and SDK adapter in `@react-three/xr`. A compatible headset can enter `immersive-vr` through **Enter VR**, then return using **Exit VR** or the browser/headset's session controls. Both session entry and denial are handled asynchronously; the normal browser scene remains available without a headset. The XR store disables automatic session offers and automatic emulation.

Meshes and selection state are shared with the desktop workspace. Labels are canvas-textured sprites so they exist inside the immersive render rather than only in a DOM overlay. XR controller/hand pointer clicks use the existing validated selection handler. Desktop orbit controls, desktop transform gizmos and webcam dragging pause during an immersive session. The session origin puts the viewer in front of the scene. Controller/hand models are disabled; pointer visuals come from the XR library.

The current physical device reported by the owner, Sony WH-1000XM4, is an audio headset and cannot provide immersive WebXR display/tracking. No physical VR-device result is claimed. See Sony's [product description](https://electronics.sony.com/audio/headphones/headband/p/wh1000xm4-b).

## Explicit developer emulation

With `pnpm dev` running, open:

```
http://127.0.0.1:5173/?xr=emulated
```

This development-only opt-in installs Meta's IWER virtual Quest runtime and labels the UI **EMULATED**. It intentionally overrides the browser's otherwise hardware-less WebXR runtime only in this development mode. The production bootstrap does not install this emulator. A normal development URL does not install it either. Emulation is never evidence of a physical headset test.

The Playwright test enters an emulated session, requires at least two XR render frames with a two-eye viewer pose, captures an actual browser screenshot, exits the session and checks for uncaught page errors. The camera's synthetic-video test remains separate. The tests do not establish real headset optical quality, motion comfort, controller ergonomics or physical hand tracking in XR.

The integration follows the library's [conversion guide](https://pmndrs.github.io/xr/docs/getting-started/convert-to-xr), [store controls](https://pmndrs.github.io/xr/docs/tutorials/store) and [shared interaction model](https://pmndrs.github.io/xr/docs/tutorials/interactions). Emulation uses [Meta IWER](https://github.com/meta-quest/immersive-web-emulation-runtime).

## Real headset setup boundary

WebXR needs a secure context and a compatible browser. `localhost` is suitable for a browser on the same computer; a standalone headset cannot use the Mac's loopback address. A real headset trial therefore needs an appropriate local USB port-forwarding workflow or a securely served reachable development URL. No public tunnel, new network exposure or system certificate changes were introduced in this work. The OpenAI API key stays on the backend.
