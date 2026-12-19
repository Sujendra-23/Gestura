import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { initializeXRTestRuntime } from "./services/xr";
import "./styles/studio.css";
class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  render() {
    return this.state.error ? (
      <main className="fatal-error">
        <h1>Studio couldn’t render</h1>
        <p>{this.state.error}</p>
        <button onClick={() => location.reload()}>Reload Studio</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
async function bootstrap() {
  await initializeXRTestRuntime();
  createRoot(document.getElementById("root")!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
}
void bootstrap().catch((error) => {
  document.getElementById("root")!.textContent =
    error instanceof Error ? error.message : "Studio initialization failed";
});
