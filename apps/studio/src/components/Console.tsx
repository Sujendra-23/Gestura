import { useState } from "react";
import { Terminal, Trash2, ChevronDown, Braces, Code2 } from "lucide-react";
import { clearLogs, useLogs } from "../state/studio";
export function Console() {
  const logs = useLogs();
  const [tab, setTab] = useState("events"),
    [open, setOpen] = useState(true);
  return (
    <section className={`developer-console ${open ? "" : "collapsed"}`}>
      <div className="console-header">
        <button className="console-title" onClick={() => setOpen(!open)}>
          <Terminal size={14} /> Developer console{" "}
          <ChevronDown
            size={13}
            style={{ transform: open ? "" : "rotate(180deg)" }}
          />
        </button>
        <button
          className={tab === "events" ? "active" : ""}
          onClick={() => {
            setTab("events");
            setOpen(true);
          }}
        >
          Event stream <span>{logs.length}</span>
        </button>
        <button
          className={tab === "sdk" ? "active" : ""}
          onClick={() => {
            setTab("sdk");
            setOpen(true);
          }}
        >
          <Code2 size={13} /> SDK usage
        </button>
        <button
          className="icon-button clear-console"
          aria-label="Clear console"
          title="Clear console"
          onClick={clearLogs}
        >
          <Trash2 size={13} />
        </button>
      </div>
      {open &&
        (tab === "events" ? (
          <div className="event-stream" role="log" aria-label="SDK events">
            {logs.length ? (
              logs.map((entry) => (
                <details key={entry.id} className="event-row">
                  <summary>
                    <time>{entry.time}</time>
                    <span
                      className={`event-type ${entry.type.toLowerCase().includes("fail") || entry.type === "error" ? "error" : ""}`}
                    >
                      {entry.type}
                    </span>
                    <span className="event-preview">
                      {JSON.stringify(entry.data)}
                    </span>
                    <Braces size={12} />
                  </summary>
                  <pre>{JSON.stringify(entry.data, null, 2)}</pre>
                </details>
              ))
            ) : (
              <p className="subtle">
                Events appear here as you interact with your scene.
              </p>
            )}
          </div>
        ) : (
          <pre className="sdk-code">
            <span>import</span>
            {" { createGestura } "}
            <span>from</span>
            {
              ' "@gestura/sdk";\n\nconst gestura = createGestura();\ngestura.setSceneAdapter(yourSceneAdapter);\ngestura.on("actionCompleted", console.log);\nawait gestura.start();\nawait gestura.execute(gestura.interpret("create a blue cube"));'
            }
          </pre>
        ))}
    </section>
  );
}
