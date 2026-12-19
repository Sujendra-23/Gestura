import { useEffect, useState } from "react";
import { createGestura, initialScene, type SceneState } from "@gestura/sdk";
export function GesturaExample() {
  const [scene, setScene] = useState(initialScene);
  useEffect(() => {
    let state: SceneState = initialScene();
    const sdk = createGestura();
    sdk.setSceneAdapter({
      getState: () => state,
      setState: (next) => {
        state = next;
        setScene(next);
      },
    });
    void sdk.start().then(() => sdk.execute(sdk.interpret("Create a sphere")));
    return () => {
      void sdk.stop();
    };
  }, []);
  return (
    <ul>
      {scene.objects.map((object) => (
        <li key={object.id}>{object.name}</li>
      ))}
    </ul>
  );
}
