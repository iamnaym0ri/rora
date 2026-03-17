import { usePortal } from "../portal/PortalContext.jsx";

export default function AccessGate({ anyOf = [], children }) {
  const { hasAnyAction } = usePortal();

  if (anyOf.length && !hasAnyAction(anyOf)) {
    return (
      <section className="screen-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Restricted</p>
            <h1>Not authorized</h1>
          </div>
        </div>
        <div className="empty-state">
          Your current privileged session cannot access this screen.
        </div>
      </section>
    );
  }

  return children;
}
