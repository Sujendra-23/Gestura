// @pmndrs/pointer-events augments the Three.js barrel. Mesh's base class is
// imported by @types/three from this source module; keep its structural type
// aligned with the runtime pointer-capture methods installed by that library.
import "three/src/core/Object3D.js";
declare module "three/src/core/Object3D.js" {
  interface Object3D {
    setPointerCapture(pointerId: number): void;
    releasePointerCapture(pointerId: number): void;
    hasPointerCapture(pointerId: number): boolean;
  }
}
