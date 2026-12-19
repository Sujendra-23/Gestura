interface SpeechResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResult };
}
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => Recognition;
function constructor(): RecognitionConstructor | undefined {
  const host = globalThis as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition;
}
export class WebVoice {
  static supported() {
    return Boolean(constructor());
  }
  private recognition?: Recognition;
  private active = false;
  start(
    onTranscript: (text: string, final: boolean) => void,
    onError: (message: string) => void,
    onEnd: () => void,
  ) {
    if (this.active) return;
    const API = constructor();
    if (!API) {
      onError(
        "Speech recognition is unavailable in this browser. Use typed commands.",
      );
      return;
    }
    const recognition = new API();
    this.recognition = recognition;
    this.active = true;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        onTranscript(result[0].transcript.trim(), result.isFinal);
      }
    };
    recognition.onerror = (event) => {
      this.active = false;
      onError(`Microphone: ${event.error}. You can still type commands.`);
    };
    recognition.onend = () => {
      this.active = false;
      onEnd();
    };
    try {
      recognition.start();
    } catch (e) {
      this.active = false;
      onError(e instanceof Error ? e.message : String(e));
    }
  }
  stop() {
    this.active = false;
    this.recognition?.abort();
    this.recognition = undefined;
  }
}
