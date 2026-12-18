import React from "react";
import { reportClientError } from "../services/report";

type State = { failed: boolean; reference: string };

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { failed: false, reference: "" };

  static getDerivedStateFromError(): Partial<State> {
    const random = Math.random().toString(36).slice(2, 8).toUpperCase();
    return { failed: true, reference: random };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("HaqEngine render crash", error, info);
    reportClientError(
      {
        message: error?.message || "Render failure",
        stack: `${error?.stack || ""}\n${info?.componentStack || ""}`.slice(
          0,
          1000,
        ),
        source: error?.name || "ErrorBoundary",
      },
      "render-crash",
    );
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <div className="crashCard">
          <h1>Something went wrong</h1>
          <p>
            HaqEngine hit an unexpected error. This has been reported and your
            saved session is still on this device.
          </p>
          <p className="crashRef">Reference: {this.state.reference}</p>
          <div className="crashActions">
            <button className="primary" onClick={() => location.reload()}>
              Reload HaqEngine
            </button>
            <button
              className="secondary"
              onClick={() => {
                location.hash = "";
                location.reload();
              }}
            >
              Start from the beginning
            </button>
          </div>
        </div>
      </div>
    );
  }
}
