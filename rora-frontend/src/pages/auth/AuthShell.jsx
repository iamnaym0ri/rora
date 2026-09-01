import roraLogo from "../../assets/RoraSM.png";

export default function AuthShell({ children, variant = "default" }) {
  const isLegal = variant === "legal";
  const shellClassName = `auth-shell${isLegal ? " auth-shell-legal" : ""}`;
  const contentClassName = `auth-content${isLegal ? " auth-content-legal" : ""}`;

  return (
    <div className={shellClassName}>
      <div className="auth-bg" aria-hidden="true" />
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
