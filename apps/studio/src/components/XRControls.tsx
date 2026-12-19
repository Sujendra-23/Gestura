import { useEffect, useState } from "react";
import { getXRStore, isXREmulated } from "../services/xr";
import { log } from "../state/studio";
export function XRControls() {
  const [ready, setReady] = useState<boolean | null>(null),
    [active, setActive] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let mounted = true;
    void (
      navigator.xr?.isSessionSupported("immersive-vr") ?? Promise.resolve(false)
    )
      .then((value) => {
        if (mounted) setReady(value);
      })
      .catch(() => {
        if (mounted) setReady(false);
      });
    const store = getXRStore();
    const off = store.subscribe((state) => {
      if (mounted) setActive(Boolean(state.session));
    });
    return () => {
      mounted = false;
      off();
    };
  }, []);
  async function toggle() {
    setError("");
    setBusy(true);
    try {
      const store = getXRStore();
      if (store.getState().session) await store.getState().session!.end();
      else {
        const session = await store.enterVR();
        if (!session)
          throw new Error("The browser did not start a VR session.");
        log("xrSession", { mode: "immersive-vr", emulated: isXREmulated() });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not start XR";
      setError(message);
      log("xrError", { message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`xr-controls ${active ? "xr-active" : ""}`}>
      <button
        className="secondary-button"
        disabled={!ready || busy}
        onClick={() => void toggle()}
        title={
          !ready
            ? "A WebXR-compatible browser and headset are required."
            : undefined
        }
      >
        {active
          ? "Exit VR"
          : isXREmulated()
            ? "Enter VR (emulated)"
            : "Enter VR"}
      </button>
      <span role="status" aria-label="XR status">
        {error ||
          (active
            ? `XR session active${isXREmulated() ? " · EMULATED" : ""}`
            : ready === null
              ? "Checking XR…"
              : ready
                ? isXREmulated()
                  ? "Developer emulation · no headset"
                  : "Headset available"
                : "No XR headset detected")}
      </span>
    </div>
  );
}
