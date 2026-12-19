export * from "./gestures";
import {
  GestureClassifier,
  LandmarkSmoother,
  type Classification,
  type Landmark,
} from "./gestures";
export interface HandFrame {
  hands: Landmark[][];
  handedness: string[];
  classification: Classification;
  inferenceMs: number;
}
export class HandTracker {
  private worker?: Worker;
  private stream?: MediaStream;
  private raf = 0;
  private active = false;
  private busy = false;
  private lastTime = -1;
  private sentAt = 0;
  private lastFrame = 0;
  private classifier = new GestureClassifier();
  private smoother = new LandmarkSmoother();
  async start(
    video: HTMLVideoElement,
    onFrame: (frame: HandFrame) => void,
    onError: (error: Error) => void,
  ) {
    this.stop();
    this.active = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      if (!this.active) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      video.srcObject = stream;
      await video.play();
      stream.getVideoTracks()[0].onended = () => {
        this.stop();
        onError(
          new Error("Camera disconnected. Reconnect and enable it again."),
        );
      };
      const worker = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker = worker;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () =>
            reject(
              new Error("Hand model loading timed out. Run pnpm setup:vision."),
            ),
          30000,
        );
        worker.onerror = () => {
          clearTimeout(timer);
          reject(new Error("Vision worker failed to load."));
        };
        worker.onmessage = (e) => {
          clearTimeout(timer);
          if (e.data.type === "ready") resolve();
          else
            reject(new Error(e.data.message ?? "Vision initialization failed"));
        };
        worker.postMessage({
          type: "init",
          wasm: new URL("/wasm", location.origin).href,
          model: new URL("/models/hand_landmarker.task", location.origin).href,
        });
      });
      if (!this.active) return;
      worker.onerror = () => {
        this.stop();
        onError(new Error("Vision worker stopped unexpectedly."));
      };
      worker.onmessage = (event) => {
        this.busy = false;
        const data = event.data;
        if (data.type === "error") {
          this.stop();
          onError(new Error(data.message));
          return;
        }
        const hands = data.landmarks as Landmark[][];
        const classification = hands[0]
          ? this.classifier.update(this.smoother.smooth(hands[0]), Date.now())
          : this.classifier.lost(Date.now());
        if (!hands[0]) this.smoother.reset();
        onFrame({
          hands,
          handedness: data.handedness.map(
            (h: { categoryName: string }[]) => h[0]?.categoryName ?? "Unknown",
          ),
          classification,
          inferenceMs: performance.now() - this.sentAt,
        });
      };
      const loop = async (now: number) => {
        if (!this.active) return;
        this.raf = requestAnimationFrame(loop);
        if (
          this.busy ||
          now - this.lastFrame < 66 ||
          video.readyState < 2 ||
          video.currentTime === this.lastTime
        )
          return;
        this.busy = true;
        this.lastTime = video.currentTime;
        this.lastFrame = now;
        try {
          const bitmap = await createImageBitmap(video);
          if (!this.active) {
            bitmap.close();
            return;
          }
          this.sentAt = performance.now();
          worker.postMessage({ type: "frame", bitmap, timestamp: now }, [
            bitmap,
          ]);
        } catch (e) {
          this.stop();
          onError(e instanceof Error ? e : new Error(String(e)));
        }
      };
      this.raf = requestAnimationFrame(loop);
    } catch (e) {
      this.stop();
      onError(e instanceof Error ? e : new Error(String(e)));
    }
  }
  stop() {
    this.active = false;
    cancelAnimationFrame(this.raf);
    this.worker?.terminate();
    this.worker = undefined;
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.stream = undefined;
    this.busy = false;
    this.lastTime = -1;
    this.classifier = new GestureClassifier();
    this.smoother.reset();
  }
}
