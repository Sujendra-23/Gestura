import { useCallback, useEffect, useRef, useState } from "react";
import {
  MousePointer2,
  Move,
  Rotate3D,
  Maximize,
  Plus,
  Undo2,
  Redo2,
  ArrowUp,
  Command,
  Box,
  Settings2,
  BookOpen,
  Code2,
  X,
  Download,
  Globe,
  Keyboard,
  Hand,
} from "lucide-react";
import {
  destructive,
  type GestureEvent,
  type Operation,
  type Intent,
} from "@gestura/sdk";
import { Scene } from "./components/Scene";
import { InputPanel } from "./components/InputPanel";
import { Inspector } from "./components/Inspector";
import { Console } from "./components/Console";
import { DeviceChecks } from "./components/DeviceChecks";
import { XRControls } from "./components/XRControls";
import { sdk, perform, interpret, useScene, exportScene } from "./state/studio";
export default function App() {
  const scene = useScene(),
    bridge = useRef<GestureEvent | null>(null),
    input = useRef<HTMLInputElement>(null);
  const [tool, setTool] = useState<"select" | "translate" | "rotate" | "scale">(
      "select",
    ),
    [command, setCommand] = useState(""),
    [mode, setMode] = useState<"local" | "auto" | "openai">("auto"),
    [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(
      "Ready when you are. Try a command, or enable your camera.",
    ),
    [engine, setEngine] = useState("Local"),
    [pending, setPending] = useState<Intent | null>(null),
    [modal, setModal] = useState<"docs" | "sdk" | "settings" | null>(null),
    [addOpen, setAddOpen] = useState(false),
    [xr, setXR] = useState("Checking WebXR support…");
  const reticle = useRef<HTMLDivElement>(null),
    requestId = useRef(0),
    locked = useRef(false);
  const askDestructive = useCallback((operations: Operation[]) => {
    setModal(null);
    setPending({
      operations,
      confidence: 1,
      clarification: null,
      requiresConfirmation: true,
      engine: "local",
    });
  }, []);
  const run = useCallback(
    async (text: string) => {
      if (!text.trim() || locked.current) return;
      locked.current = true;
      setBusy(true);
      setCommand("");
      const id = ++requestId.current;
      try {
        const intent = await interpret(text, mode);
        if (id !== requestId.current) return;
        sdk.events.emit("intentDetected", intent);
        setEngine(intent.engine === "openai" ? "OpenAI" : "Local");
        if (intent.clarification) {
          setFeedback(intent.clarification);
          return;
        }
        if (destructive(intent.operations)) {
          setPending(intent);
          setFeedback("Review the destructive action before continuing.");
          return;
        }
        await sdk.execute(intent);
        setFeedback(
          `${intent.operations.length} operation${intent.operations.length === 1 ? "" : "s"} completed · “${text}”`,
        );
      } catch (e) {
        setFeedback(e instanceof Error ? e.message : "Command failed");
      } finally {
        setBusy(false);
        locked.current = false;
      }
    },
    [mode],
  );
  useEffect(() => {
    void sdk.start();
    return () => {
      requestId.current++;
      void sdk.stop();
    };
  }, []);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const e = bridge.current;
      if (reticle.current) {
        reticle.current.style.display =
          e && e.gesture !== "NONE" ? "block" : "none";
        if (e)
          reticle.current.style.transform = `translate(${e.position.x * 100}cqw,${e.position.y * 100}cqh)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).matches("input,textarea,select") ||
        pending ||
        modal
      )
        return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) sdk.redo();
        else sdk.undo();
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape")
        void perform([{ type: "select", targetId: null }]);
      const keys = {
        v: "select",
        g: "translate",
        r: "rotate",
        s: "scale",
      } as const;
      if (e.key in keys) setTool(keys[e.key as keyof typeof keys]);
      if ((e.key === "Delete" || e.key === "Backspace") && scene.selectedId)
        askDestructive([{ type: "delete", targetId: scene.selectedId }]);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [scene.selectedId, pending, modal, askDestructive]);
  useEffect(() => {
    const nav = navigator as unknown as {
      xr?: { isSessionSupported(mode: string): Promise<boolean> };
    };
    if (nav.xr)
      void nav.xr
        .isSessionSupported("immersive-vr")
        .then((s) =>
          setXR(
            s
              ? "WebXR hardware detected. Use Enter VR above the workspace to start immersive rendering."
              : "No immersive headset detected. Browser studio is ready.",
          ),
        )
        .catch(() =>
          setXR("WebXR detection unavailable. Browser studio is ready."),
        );
    else setXR("WebXR is unavailable in this browser.");
  }, []);
  useEffect(() => {
    if (!pending && !modal) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPending(null);
        setModal(null);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = document.querySelector('[role="dialog"]');
      const controls = dialog?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input, select, a[href], [tabindex="0"]',
      );
      if (!controls?.length) return;
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [pending, modal]);
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(exportScene(), null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "gestura-scene.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Gestura home">
          <span className="brand-mark">
            <Hand size={23} strokeWidth={1.6} />
          </span>
          GESTURA<span className="version">BETA</span>
        </a>
        <nav>
          <button className="active" onClick={() => setModal(null)}>
            Studio
          </button>
          <button onClick={() => setModal("docs")}>
            Documentation <BookOpen size={12} />
          </button>
          <button onClick={() => setModal("sdk")}>
            SDK <Code2 size={13} />
          </button>
        </nav>
        <div className="topbar-right">
          <span className="connection">
            <i className="dot online" /> Local workspace
          </span>
          <span className="top-divider" />
          <button
            className="icon-button"
            aria-label="Settings"
            title="Settings"
            onClick={() => setModal("settings")}
          >
            <Settings2 size={17} />
          </button>
          <span className="avatar">G</span>
        </div>
      </header>
      <div className="workspace-heading">
        <div>
          <span className="eyebrow">GESTURA STUDIO</span>
          <h1>
            Interaction playground
            <span className="workspace-badge">Untitled scene</span>
          </h1>
          <p>A space to explore what comes naturally.</p>
        </div>
        <button className="secondary-button" onClick={download}>
          <Download size={14} /> Export scene
        </button>
      </div>
      <div className="workspace-extras">
        <XRControls />
        <DeviceChecks />
      </div>
      <main className="workspace">
        <InputPanel bridge={bridge} onVoice={(text) => void run(text)} />
        <div className="center-panel">
          <div className="scene-toolbar">
            <div className="tools">
              {[
                [MousePointer2, "select", "Select (V)"],
                [Move, "translate", "Move (G)"],
                [Rotate3D, "rotate", "Rotate (R)"],
                [Maximize, "scale", "Scale (S)"],
              ].map(([Icon, value, title]) => {
                const Component = Icon as typeof Move;
                return (
                  <button
                    key={String(value)}
                    title={String(title)}
                    aria-label={String(title)}
                    className={tool === value ? "active" : ""}
                    onClick={() => setTool(value as typeof tool)}
                  >
                    <Component size={16} />
                  </button>
                );
              })}
              <span className="tool-divider" />
              <button title="Undo" aria-label="Undo" onClick={() => sdk.undo()}>
                <Undo2 size={15} />
              </button>
              <button title="Redo" aria-label="Redo" onClick={() => sdk.redo()}>
                <Redo2 size={15} />
              </button>
            </div>
            <div className="add-menu">
              <button
                className="add-button"
                onClick={() => setAddOpen(!addOpen)}
              >
                <Plus size={14} /> Add object
              </button>
              {addOpen && (
                <div className="dropdown">
                  {(["cube", "sphere", "cylinder"] as const).map((kind) => (
                    <button
                      key={kind}
                      onClick={() => {
                        void perform([{ type: "create", kind }]);
                        setAddOpen(false);
                      }}
                    >
                      <Box size={14} />
                      {kind[0].toUpperCase() + kind.slice(1)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="viewport">
            <div className="viewport-label">
              <span className="dot online" /> Perspective <span>•</span> Shaded
            </div>
            <Scene bridge={bridge} tool={tool} />
            <div className="hand-reticle" ref={reticle} />
            <div className="viewport-bottom">
              <span>
                <MousePointer2 size={12} /> Drag to orbit <span>·</span> Scroll
                to zoom
              </span>
              <div className="axis-gizmo">
                <span>Y</span>
                <span>Z</span>
                <span>X</span>
              </div>
            </div>
          </div>
          <section className="command-area">
            <div className="command-caption">
              <span>
                <Command size={13} /> YOUR INTENT, IN PLAIN LANGUAGE
              </span>
              <span className="engine-status">
                <i className="dot online" /> {engine} engine
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(command);
              }}
            >
              <div className="command-input">
                <Command size={18} />
                <input
                  ref={input}
                  aria-label="Command"
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="Tell your scene what to do…"
                  disabled={busy}
                  maxLength={2000}
                />
                <kbd>/</kbd>
                <button
                  type="submit"
                  aria-label="Run command"
                  disabled={busy || !command.trim()}
                >
                  <ArrowUp size={17} />
                </button>
              </div>
              <label className="mode-select">
                <span className="sr-only">Processing mode</span>
                <select
                  aria-label="Processing mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as typeof mode)}
                >
                  <option value="auto">Auto</option>
                  <option value="local">Local</option>
                  <option value="openai">OpenAI</option>
                </select>
              </label>
            </form>
            <p
              className="command-feedback"
              role="status"
              aria-label="Command status"
            >
              {busy ? "Interpreting your command…" : feedback}
            </p>
            <div className="suggestions">
              {[
                "Create a red sphere",
                "Make it twice as big",
                "Move it to the left",
              ].map((text) => (
                <button key={text} onClick={() => void run(text)}>
                  {text}
                  <ArrowUp size={10} />
                </button>
              ))}
            </div>
          </section>
          <Console />
        </div>
        <Inspector
          onDestructive={askDestructive}
          onAdd={() => setAddOpen(true)}
        />
      </main>
      <footer className="statusbar">
        <span>
          <i className="dot online" /> SDK connected{" "}
          <span className="footer-separator">|</span>
          <span className="mono">v0.1.0</span>
        </span>
        <span>
          {scene.objects.length} objects{" "}
          <span className="footer-separator">|</span>
          <Keyboard size={12} /> Keyboard & mouse ready
        </span>
        <button onClick={() => setModal("docs")}>
          Built for natural interaction <ArrowUp size={10} />
        </button>
      </footer>
      {pending && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <span className="eyebrow">CONFIRM ACTION</span>
            <h2 id="confirm-title">
              {pending.operations.some((o) => o.type === "reset")
                ? "Reset this scene?"
                : "Delete this object?"}
            </h2>
            <p>
              {pending.operations.length} operation(s) will run. You can undo
              this change.
            </p>
            <pre>{JSON.stringify(pending.operations, null, 2)}</pre>
            <div className="modal-actions">
              <button
                autoFocus
                className="secondary-button"
                onClick={() => {
                  setPending(null);
                  setFeedback("Action cancelled.");
                }}
              >
                Cancel
              </button>
              <button
                className="danger-button"
                onClick={() => {
                  void sdk
                    .execute(pending, { confirmed: true })
                    .then(() => setFeedback("Action completed."))
                    .catch((e) => setFeedback(e.message));
                  setPending(null);
                }}
              >
                Confirm action
              </button>
            </div>
          </section>
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section
            className="modal info-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              autoFocus
              className="icon-button close-modal"
              aria-label="Close dialog"
              onClick={() => setModal(null)}
            >
              <X size={18} />
            </button>
            <span className="eyebrow">GESTURA / {modal.toUpperCase()}</span>
            <h2 id="info-title">
              {modal === "docs"
                ? "A more natural way to create."
                : modal === "sdk"
                  ? "Bring interaction to your app."
                  : "Workspace settings"}
            </h2>
            {modal === "docs" ? (
              <>
                <p>
                  Enable the camera to point, pinch and drag. Open your palm to
                  deselect; swipe to rotate. Mouse controls and typed commands
                  are always available.
                </p>
                <h3>Try a command</h3>
                <p>
                  “Create three cubes in a row”
                  <br />
                  “Select the first cube”
                  <br />
                  “Move it left and make it twice as big”
                  <br />
                  “Change its color to blue”
                </p>
                <h3>Keyboard</h3>
                <p>
                  V Select · G Move · R Rotate · S Scale
                  <br />
                  ⌘/Ctrl Z Undo · Shift ⌘/Ctrl Z Redo · / Command
                </p>
                <p>
                  Full engineering and SDK guides are in the repository’s docs
                  directory.
                </p>
              </>
            ) : modal === "sdk" ? (
              <>
                <p>
                  Four independent TypeScript packages. One shared interaction
                  model.
                </p>
                <pre>
                  {
                    'import { createGestura } from "@gestura/sdk";\n\nconst app = createGestura();\napp.setSceneAdapter(yourAdapter);\napp.on("actionCompleted", console.log);\nawait app.start();\nconst intent = app.interpret("create a cube");\nawait app.execute(intent);'
                  }
                </pre>
                <p>
                  @gestura/sdk · @gestura/vision-mediapipe
                  <br />
                  @gestura/voice-web · @gestura/three-adapter
                </p>
              </>
            ) : (
              <>
                <h3>Processing</h3>
                <p>
                  Current mode: {mode}. Auto uses the local parser first. OpenAI
                  requests go through the Python API and fall back locally when
                  unavailable.
                </p>
                <h3>Privacy</h3>
                <p>
                  Camera frames stay on this device. Browser speech recognition
                  may use your browser vendor’s service. OpenAI mode sends
                  command text and scene context to OpenAI. Session history
                  stays in memory.
                </p>
                <h3>
                  <Globe size={15} /> Spatial capabilities
                </h3>
                <p>{xr}</p>
                <button
                  className="secondary-button"
                  onClick={() => askDestructive([{ type: "reset" }])}
                >
                  Reset scene
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
