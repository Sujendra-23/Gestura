import { createXRStore, type XRStore } from "@react-three/xr";
let store: XRStore | undefined;
export const isXREmulated = () =>
  document.documentElement.dataset.xrEnvironment === "emulated";
export function getXRStore() {
  return (store ??= createXRStore({
    emulate: false,
    offerSession: false,
    enterGrantedSession: false,
    layers: false,
    meshDetection: false,
    planeDetection: false,
    anchors: false,
    hitTest: false,
    controller: { model: false },
    hand: { model: false },
    domOverlay: true,
  }));
}
export async function initializeXRTestRuntime() {
  // Explicit developer opt-in. Production builds never replace a real XR runtime.
  if (
    !import.meta.env.DEV ||
    new URLSearchParams(location.search).get("xr") !== "emulated"
  )
    return;
  const { XRDevice, metaQuest3 } = await import("iwer");
  const device = new XRDevice(metaQuest3, { stereoEnabled: true });
  device.installRuntime({ forceInstall: true });
  device.position.set(0, 1.6, 0);
  document.documentElement.dataset.xrEnvironment = "emulated";
  // Expose only in this explicit development harness so Playwright can drive virtual inputs.
  Object.assign(window, { __gesturaXRDevice: device });
}
