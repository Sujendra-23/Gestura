import {
  Suspense,
  useEffect,
  useRef,
  useMemo,
  useState,
  type MutableRefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Edges,
  Grid,
  OrbitControls,
  TransformControls,
} from "@react-three/drei";
import { CanvasTexture, Mesh } from "three";
import { XR, XROrigin, useXR } from "@react-three/xr";
import { getXRStore, isXREmulated } from "../services/xr";
import { SpatialInteraction } from "@gestura/three-adapter";
import { type GestureEvent, type SceneObject, type Vec3 } from "@gestura/sdk";
import { getScene, perform, sdk, useScene, log } from "../state/studio";
export interface GestureBridge {
  current: GestureEvent | null;
}
function ObjectLabel({
  object,
  selected,
}: {
  object: SceneObject;
  selected: boolean;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 64;
    const context = canvas.getContext("2d")!;
    context.fillStyle = selected ? "#a7c8ae" : "#222a25";
    context.fillRect(0, 0, 384, 64);
    context.fillStyle = selected ? "#17251b" : "#c4d7c9";
    context.font = "28px monospace";
    context.textAlign = "center";
    context.fillText(object.name, 192, 42);
    return new CanvasTexture(canvas);
  }, [object.name, selected]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite
      position={[
        object.position[0],
        object.position[1] + object.scale[1] * 1.1,
        object.position[2],
      ]}
      scale={[1, 0.167, 1]}
    >
      <spriteMaterial map={texture} depthTest={false} />
    </sprite>
  );
}
function Shape({
  object,
  selected,
  register,
}: {
  object: SceneObject;
  selected: boolean;
  register: (id: string, mesh: Mesh | null) => void;
}) {
  return (
    <group>
      <mesh
        ref={(mesh) => register(object.id, mesh)}
        name={object.id}
        position={object.position}
        rotation={object.rotation}
        scale={object.scale}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          void perform([{ type: "select", targetId: object.id }]);
        }}
      >
        {object.kind === "cube" ? (
          <boxGeometry args={[1.2, 1.2, 1.2]} />
        ) : object.kind === "sphere" ? (
          <sphereGeometry args={[0.7, 48, 32]} />
        ) : (
          <cylinderGeometry args={[0.58, 0.58, 1.5, 48]} />
        )}
        <meshStandardMaterial
          color={object.color}
          roughness={0.32}
          metalness={0.12}
        />
        {selected && <Edges color="#d6edda" lineWidth={1.5} />}
      </mesh>
      <ObjectLabel object={object} selected={selected} />
    </group>
  );
}
function World({
  bridge,
  tool,
}: {
  bridge: MutableRefObject<GestureEvent | null>;
  tool: "translate" | "rotate" | "scale" | "select";
}) {
  const scene = useScene();
  const { camera, gl } = useThree();
  const immersive = useXR((state) => Boolean(state.session));
  const xrFrames = useRef(0);
  useFrame((_state, _delta, frame) => {
    if (!immersive) {
      xrFrames.current = 0;
      gl.domElement.dataset.xrFrames = "0";
      return;
    }
    if (frame && ++xrFrames.current === 2) {
      gl.domElement.dataset.xrFrames = "2";
      const space = gl.xr.getReferenceSpace();
      log("xrRendering", {
        frames: 2,
        views: space ? frame.getViewerPose(space)?.views.length : 0,
        emulated: isXREmulated(),
      });
    }
  });
  const meshes = useRef(new Map<string, Mesh>());
  const spatial = useRef(new SpatialInteraction());
  const dragging = useRef<string | null>(null);
  const last = useRef<GestureEvent | null>(null);
  const [selectedMesh, setSelectedMesh] = useState<Mesh | null>(null);
  useEffect(() => {
    setSelectedMesh(
      scene.selectedId ? (meshes.current.get(scene.selectedId) ?? null) : null,
    );
  }, [scene.selectedId, scene.objects]);
  useFrame(() => {
    if (immersive) return;
    const event = bridge.current;
    if (!event || event === last.current) return;
    last.current = event;
    const { x, y } = event.position;
    const hit = spatial.current.pick(x, y, camera, [
      ...meshes.current.values(),
    ]);
    sdk.fusion.pointAt(
      ["POINT", "PINCH"].includes(event.gesture) ? (hit?.name ?? null) : null,
      event.confidence,
      event.timestamp,
    );
    if (event.gesture === "PINCH") {
      if (!dragging.current && hit) {
        dragging.current = hit.name;
        spatial.current.begin(x, y, camera, hit);
        void perform([{ type: "select", targetId: hit.name }]);
      }
      if (dragging.current) {
        const position = spatial.current.drag(x, y, camera);
        if (position) {
          position[1] = Math.max(0.15, position[1]);
          void perform(
            [
              {
                type: "update",
                targetId: dragging.current,
                changes: { position },
              },
            ],
            false,
            false,
          ).catch(() => {
            dragging.current = null;
          });
        }
      }
    } else {
      dragging.current = null;
      spatial.current.end();
      if (event.gesture === "OPEN_PALM" && event.phase === "start")
        void perform([{ type: "select", targetId: null }]);
      if (
        event.gesture.startsWith("SWIPE") &&
        event.phase === "start" &&
        getScene().selectedId
      ) {
        const delta: Vec3 =
          event.gesture === "SWIPE_LEFT"
            ? [0, -Math.PI / 4, 0]
            : event.gesture === "SWIPE_RIGHT"
              ? [0, Math.PI / 4, 0]
              : event.gesture === "SWIPE_UP"
                ? [-Math.PI / 4, 0, 0]
                : [Math.PI / 4, 0, 0];
        void perform([
          { type: "rotate", targetId: getScene().selectedId!, delta },
        ]);
      }
    }
  });
  useEffect(() => {
    const element = gl.domElement;
    const handler = (event: WebGLContextEvent) => {
      event.preventDefault();
      log("error", {
        message: "WebGL context lost. Reload to restore the scene.",
      });
    };
    element.addEventListener("webglcontextlost", handler as EventListener);
    return () =>
      element.removeEventListener("webglcontextlost", handler as EventListener);
  }, [gl]);
  return (
    <>
      <color attach="background" args={["#1b1e21"]} />
      <fog attach="fog" args={["#1b1e21", 18, 40]} />
      <ambientLight intensity={1.1} />
      <hemisphereLight args={["#ffffff", "#38433e", 1]} />
      <directionalLight
        position={[3, 8, 4]}
        intensity={3}
        castShadow
        shadow-mapSize={[2048, 2048]}
      />
      <directionalLight
        position={[-5, 3, -2]}
        intensity={1.5}
        color="#c7d4e0"
      />
      <Grid
        position={[0, -0.015, 0]}
        args={[40, 40]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#353b40"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#515a60"
        fadeDistance={28}
        infiniteGrid
      />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.03, 0]}
        receiveShadow
      >
        <planeGeometry args={[200, 200]} />
        <shadowMaterial opacity={0.22} />
      </mesh>
      {scene.objects.map((object) => (
        <Shape
          key={object.id}
          object={object}
          selected={scene.selectedId === object.id}
          register={(id, mesh) => {
            if (mesh) meshes.current.set(id, mesh);
            else meshes.current.delete(id);
          }}
        />
      ))}
      {immersive && <XROrigin position={[0, 0, 5]} />}
      <OrbitControls
        enabled={!immersive}
        makeDefault
        minDistance={3}
        maxDistance={30}
        maxPolarAngle={Math.PI / 2 - 0.02}
        target={[0, 0.4, 0]}
      />
      {!immersive && selectedMesh && tool !== "select" && (
        <TransformControls
          object={selectedMesh}
          mode={tool}
          size={0.8}
          onMouseUp={() => {
            const mesh = selectedMesh;
            void perform([
              {
                type: "update",
                targetId: mesh.name,
                changes: {
                  position: mesh.position.toArray() as Vec3,
                  rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
                  scale: mesh.scale.toArray() as Vec3,
                },
              },
            ]).catch(() => {
              const original = getScene().objects.find(
                (o) => o.id === mesh.name,
              );
              if (original) {
                mesh.position.fromArray(original.position);
                mesh.scale.fromArray(original.scale);
                mesh.rotation.set(...original.rotation);
              }
            });
          }}
        />
      )}
    </>
  );
}
export function Scene({
  bridge,
  tool,
}: {
  bridge: MutableRefObject<GestureEvent | null>;
  tool: "translate" | "rotate" | "scale" | "select";
}) {
  return (
    <div className="scene-canvas" data-testid="scene">
      <Suspense
        fallback={
          <div className="scene-loading">Preparing spatial workspace…</div>
        }
      >
        <Canvas
          shadows
          camera={{ position: [7, 6, 9], fov: 42 }}
          dpr={[1, 1.75]}
          onPointerMissed={() =>
            void perform([{ type: "select", targetId: null }])
          }
          fallback={
            <div className="scene-loading">
              WebGL is unavailable. Commands and object properties are still
              available.
            </div>
          }
        >
          <XR store={getXRStore()}>
            <World bridge={bridge} tool={tool} />
          </XR>
        </Canvas>
      </Suspense>
    </div>
  );
}
