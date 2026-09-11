import roraLogo from "../../assets/RoraSM.png";
import Galaxy from "./Galaxy.jsx";

export default function AuthShell({ children, variant = "default", galaxy = false }) {
  const isLegal = variant === "legal";
  const shellClassName = `auth-shell${isLegal ? " auth-shell-legal" : ""}${galaxy ? " auth-shell-galaxy" : ""}`;
  const contentClassName = `auth-content${isLegal ? " auth-content-legal" : ""}`;

  return (
    <div className={shellClassName}>
      <div className="auth-bg" aria-hidden="true">{galaxy ? <Galaxy /> : null}</div>
      <div className="auth-overlay" aria-hidden="true" />
      <div className={contentClassName}>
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
