import { it, expect, vi, afterEach } from "vitest";
import { WebVoice } from "../src";
afterEach(() => vi.unstubAllGlobals());
it("reports unsupported browsers with typed fallback", () => {
  vi.stubGlobal("SpeechRecognition", undefined);
  vi.stubGlobal("webkitSpeechRecognition", undefined);
  const error = vi.fn();
  new WebVoice().start(vi.fn(), error, vi.fn());
  expect(error).toHaveBeenCalledWith(expect.stringContaining("typed commands"));
});
it("forwards final and interim transcripts and releases recognition", () => {
  class Recognition {
    continuous = false;
    interimResults = false;
    lang = "";
    onresult: ((event: unknown) => void) | null = null;
    onerror = null;
    onend = null;
    start = vi.fn();
    stop = vi.fn();
    abort = vi.fn();
    constructor() {
      instances.push(this);
    }
  }
  const instances: Recognition[] = [];
  vi.stubGlobal("SpeechRecognition", Recognition);
  const voice = new WebVoice(),
    transcript = vi.fn();
  voice.start(transcript, vi.fn(), vi.fn());
  expect(instances[0].continuous).toBe(true);
  instances[0].onresult!({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: " create a cube " } }],
  });
  expect(transcript).toHaveBeenCalledWith("create a cube", true);
  voice.stop();
  expect(instances[0].abort).toHaveBeenCalledOnce();
});
