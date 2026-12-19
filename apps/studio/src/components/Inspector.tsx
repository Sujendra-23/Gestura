import {
  Box,
  Circle,
  Cylinder,
  ChevronDown,
  Copy,
  Trash2,
  Plus,
  Layers,
} from "lucide-react";
import {
  colors,
  type SceneObject,
  type Operation,
  type Vec3,
} from "@gestura/sdk";
import { perform, useScene } from "../state/studio";
export function ObjectIcon({
  kind,
  size = 15,
}: {
  kind: SceneObject["kind"];
  size?: number;
}) {
  return kind === "cube" ? (
    <Box size={size} />
  ) : kind === "sphere" ? (
    <Circle size={size} />
  ) : (
    <Cylinder size={size} />
  );
}
export function Inspector({
  onDestructive,
  onAdd,
}: {
  onDestructive: (ops: Operation[]) => void;
  onAdd: () => void;
}) {
  const scene = useScene();
  const selected = scene.objects.find((o) => o.id === scene.selectedId);
  const update = (changes: Partial<SceneObject>) => {
    if (selected)
      void perform([{ type: "update", targetId: selected.id, changes }]).catch(
        () => {},
      );
  };
  return (
    <aside className="inspector">
      <div className="panel-title">
        <span>SCENE COLLECTION</span>
        <button
          className="icon-button"
          title="Add object"
          aria-label="Add object"
          onClick={onAdd}
        >
          <Plus size={15} />
        </button>
      </div>
      <div className="collection-label">
        <ChevronDown size={13} />
        <Layers size={14} /> Scene{" "}
        <span className="count">{scene.objects.length}</span>
      </div>
      <div className="object-list">
        {scene.objects.map((object) => (
          <button
            key={object.id}
            className={`object-row ${object.id === scene.selectedId ? "selected" : ""}`}
            onClick={() =>
              void perform([{ type: "select", targetId: object.id }])
            }
          >
            <ObjectIcon kind={object.kind} />
            <span>{object.name}</span>
            <i style={{ background: object.color }} />
          </button>
        ))}
        {!scene.objects.length && (
          <p className="subtle">Your scene is empty. Add an object to begin.</p>
        )}
      </div>
      <div className="inspector-properties">
        <div className="panel-title">
          <span>PROPERTIES</span>
          <span className="tiny-tag">
            {selected ? "OBJECT" : "NO SELECTION"}
          </span>
        </div>
        {selected ? (
          <>
            <div className="selected-name">
              <ObjectIcon kind={selected.kind} size={23} />
              <div>
                <strong>{selected.name}</strong>
                <span className="mono">{selected.id}</span>
              </div>
            </div>
            {(["position", "rotation", "scale"] as const).map((property) => (
              <fieldset
                className="vector-field"
                key={`${selected.id}-${property}`}
              >
                <legend>
                  {property[0].toUpperCase() + property.slice(1)}
                  {property === "rotation" && <span>degrees</span>}
                </legend>
                <div>
                  {["X", "Y", "Z"].map((axis, i) => (
                    <label key={`${axis}-${selected[property][i]}`}>
                      <span className={`axis-${axis.toLowerCase()}`}>
                        {axis}
                      </span>
                      <input
                        aria-label={`${property} ${axis}`}
                        type="number"
                        step={property === "rotation" ? 15 : 0.1}
                        defaultValue={Number(
                          (
                            selected[property][i] *
                            (property === "rotation" ? 180 / Math.PI : 1)
                          ).toFixed(2),
                        )}
                        onBlur={(e) => {
                          const values = [...selected[property]] as Vec3;
                          const value = Number(e.currentTarget.value);
                          if (!Number.isFinite(value)) return;
                          values[i] =
                            value *
                            (property === "rotation" ? Math.PI / 180 : 1);
                          update({ [property]: values });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="color-field">
              <span>Material color</span>
              <div className="color-value">
                <input
                  aria-label="Object color"
                  type="color"
                  value={selected.color}
                  onChange={(e) => update({ color: e.target.value })}
                />
                <span className="mono">{selected.color.toUpperCase()}</span>
              </div>
              <div className="swatches">
                {Object.values(colors)
                  .slice(0, 8)
                  .map((color) => (
                    <button
                      key={color}
                      title={
                        Object.entries(colors).find(
                          ([, value]) => value === color,
                        )?.[0]
                      }
                      aria-label={`Set color ${color}`}
                      style={{ background: color }}
                      className={selected.color === color ? "active" : ""}
                      onClick={() => update({ color })}
                    />
                  ))}
              </div>
            </div>
            <div className="object-actions">
              <button
                onClick={() =>
                  void perform([{ type: "duplicate", targetId: selected.id }])
                }
              >
                <Copy size={14} /> Duplicate
              </button>
              <button
                aria-label="Delete selected object"
                onClick={() =>
                  onDestructive([{ type: "delete", targetId: selected.id }])
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          </>
        ) : (
          <div className="no-selection">
            <Box size={27} strokeWidth={1} />
            <strong>A little space to create.</strong>
            <p>
              Select an object in the scene
              <br />
              to explore its properties.
            </p>
            <span className="shortcut">CLICK OR PINCH TO SELECT</span>
          </div>
        )}
      </div>
      <div className="inspector-footer">
        <span className="dot online" /> All changes in this session
      </div>
    </aside>
  );
}
