import { Component } from "react";
import { loadAgain } from "../../lib/freshCode.js";

/** When one page fails, only that page is replaced by a message. Without this React removes the whole app from the screen. */
export default class PageGuard extends Component {
  state = { error: /** @type {any} */ (null), busy: false };

  static getDerivedStateFromError(/** @type {any} */ error) {
    return { error: error ?? new Error("unknown") };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-bold">This page did not open</h1>
        <p className="text-sm text-slate-600">There may be a new version of the app, or the connection was lost. What you saved is safe.</p>
        <button type="button" disabled={this.state.busy} className="min-h-11 rounded-full bg-forest-900 px-6 text-sm font-semibold text-white disabled:opacity-60"
          onClick={() => { this.setState({ busy: true }); loadAgain(String(this.state.error?.message ?? "")); }}>
          {this.state.busy ? "Loading..." : "Load it again"}
        </button>
      </div>
    );
  }
}
