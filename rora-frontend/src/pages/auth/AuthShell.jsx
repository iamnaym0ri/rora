import roraLogo from "../../assets/1.png";

export default function AuthShell({ children }) {
  return (
    <div className="auth-shell">
      <div className="auth-bg" aria-hidden="true" />
      <div className="auth-overlay" aria-hidden="true" />
      <div className="auth-content">
        <div className="auth-brand">
          <img src={roraLogo} alt="Rora" className="auth-brand-logo" />
        </div>
        <div className="auth-card">
          {children}
        </div>
      </div>
    </div>
  );
}
