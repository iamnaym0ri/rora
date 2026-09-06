import { Component } from "react";

/**
 * Keeps a screen's failure inside that screen.
 *
 * F-01 was a render error in one detail view taking the whole portal down to a
 * blank document: no shell, no navigation, no way to tell what happened or to
 * go anywhere else. An operator's only recourse was to guess a URL.
 *
 * `IntelligenceScreen` already had a private `ViewBoundary` doing this for its
 * own five views, added after the routing view crashed the shell on a missing
 * array. It was the right answer in the wrong scope — this is the same idea
 * applied where every route can use it, and Intelligence now shares it rather
 * than keeping a second copy.
 *
 * `resetKey` remounts the boundary when the route changes, so navigating away
 * from a broken screen and back is enough to retry.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failure: null };
  }

  static getDerivedStateFromError(error) {
    return { failure: error };
  }

  componentDidUpdate(previousProps) {
    if (previousProps.resetKey !== this.props.resetKey && this.state.failure) {
      this.setState({ failure: null });
    }
  }

  componentDidCatch(error, info) {
    // No logging service in the portal; keep it in the console where a
    // developer looking at a broken screen will actually find it.
    // eslint-disable-next-line no-console
    console.error("[portal] screen failed to render", error, info?.componentStack);
  }

  render() {
    const { failure } = this.state;
    if (!failure) return this.props.children;

    const { title = "This screen could not be displayed", compact = false } = this.props;
    const message = String(failure?.message || failure || "Unknown rendering error");

    if (compact) {
      return <div className="inline-error">{title}: {message}</div>;
    }

    return (
      <section className="screen-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Rendering error</p>
            <h1>{title}</h1>
          </div>
          <button type="button" className="button button--secondary" onClick={() => this.setState({ failure: null })}>
            Try again
          </button>
        </div>
        <div className="inline-error">{message}</div>
        <p className="screen-note">
          The rest of the portal is unaffected — the navigation beside this panel still works. If retrying does not
          help, the underlying data is probably in a shape this screen does not handle; the browser console carries
          the component stack.
        </p>
      </section>
    );
  }
}
