import { Plane, Raycaster, Vector2, Vector3, type Camera } from "three";
import type { Object3D } from "three/src/core/Object3D.js";
import type { SceneAdapter, SceneState, Vec3 } from "@gestura/sdk";
/** The host owns meshes and disposal. This adapter synchronizes logical state. */
export class ThreeSceneAdapter implements SceneAdapter {
  constructor(
    private read: () => SceneState,
    private write: (state: SceneState) => void,
  ) {}
  getState() {
    return this.read();
  }
  setState(state: SceneState) {
    this.write(structuredClone(state));
  }
}
export class SpatialInteraction {
  private ray = new Raycaster();
  private plane = new Plane();
  private offset = new Vector3();
  private dragging = false;
  pick(x: number, y: number, camera: Camera, objects: Object3D[]) {
    this.ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
    return this.ray.intersectObjects(objects, false)[0]?.object ?? null;
  }
  begin(x: number, y: number, camera: Camera, object: Object3D) {
    this.ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
    const normal = new Vector3();
    camera.getWorldDirection(normal);
    this.plane.setFromNormalAndCoplanarPoint(normal, object.position);
    const point = this.ray.ray.intersectPlane(this.plane, new Vector3());
    if (!point) return false;
    this.offset.copy(object.position).sub(point);
    this.dragging = true;
    return true;
  }
  drag(x: number, y: number, camera: Camera): Vec3 | null {
    if (!this.dragging) return null;
    this.ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
    const point = this.ray.ray.intersectPlane(this.plane, new Vector3());
    if (!point) return null;
    point.add(this.offset);
    return point.toArray() as Vec3;
  }
  end() {
    this.dragging = false;
  }
}
