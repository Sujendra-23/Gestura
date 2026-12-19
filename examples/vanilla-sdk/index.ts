import {
  createGestura,
  initialScene,
  type SceneAdapter,
  type SceneState,
} from "@gestura/sdk";
// A custom adapter can render to DOM, a game engine, or an XR runtime.
export class MemoryAdapter implements SceneAdapter {
  private state = initialScene();
  getState() {
    return structuredClone(this.state);
  }
  setState(state: SceneState) {
    this.state = structuredClone(state);
  }
}
export async function example() {
  const gestura = createGestura();
  gestura.setSceneAdapter(new MemoryAdapter());
  const unsubscribe = gestura.on("actionCompleted", (event) =>
    console.log(event.operations),
  );
  gestura.registerAction("exportScene", () =>
    JSON.stringify(gestura.getState().scene),
  );
  await gestura.start();
  await gestura.execute(gestura.interpret("Create three blue cubes in a row"));
  const json = await gestura.executeCustom("exportScene", undefined);
  unsubscribe();
  await gestura.stop();
  return json;
}
