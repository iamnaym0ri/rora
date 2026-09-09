import roraLogo from "../../assets/RoraSM.png";
import Galaxy from "./Galaxy.jsx";
import AuthFooter from "./AuthFooter.jsx";
import "./login-layout.css";
import "./signup-layout.css";

export default function SignupLayout({ children }) {
  return (
    <div className="auth-shell signup-page">
      <div className="login-galaxy" aria-hidden="true"><Galaxy /></div>
      <main className="signup-main" onSubmitCapture={event => {
        const form = event.target;
        requestAnimationFrame(() => form.querySelector('[aria-invalid="true"]')?.focus({ preventScroll: true }));
      }}>
        <div className="signup-content">
          <div className="signup-brand"><img src={roraLogo} alt="Rora" /></div>
          <div className="auth-card signup-card">{children}</div>
        </div>
      </main>
      <AuthFooter />
    </div>
  );
}
