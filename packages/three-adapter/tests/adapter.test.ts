import { it, expect } from "vitest";
import { Mesh, BoxGeometry, MeshBasicMaterial, PerspectiveCamera } from "three";
import { SpatialInteraction, ThreeSceneAdapter } from "../src";
import { initialScene } from "@gestura/sdk";
it("adapts state and clones writes", () => {
  let scene = initialScene();
  const adapter = new ThreeSceneAdapter(
    () => scene,
    (next) => {
      scene = next;
    },
  );
  const next = initialScene();
  next.selectedId = "cube-1";
  adapter.setState(next);
  next.objects.length = 0;
  expect(adapter.getState().objects).toHaveLength(3);
});
it("raycasts and preserves drag offset on a camera-facing plane", () => {
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  mesh.updateMatrixWorld();
  const interaction = new SpatialInteraction();
  expect(interaction.pick(0.5, 0.5, camera, [mesh])).toBe(mesh);
  expect(interaction.begin(0.52, 0.5, camera, mesh)).toBe(true);
  expect(interaction.drag(0.52, 0.5, camera)![0]).toBeCloseTo(0);
  expect(interaction.drag(0.6, 0.5, camera)![0]).toBeGreaterThan(0);
  interaction.end();
  expect(interaction.drag(0.5, 0.5, camera)).toBeNull();
  mesh.geometry.dispose();
  (mesh.material as MeshBasicMaterial).dispose();
});
