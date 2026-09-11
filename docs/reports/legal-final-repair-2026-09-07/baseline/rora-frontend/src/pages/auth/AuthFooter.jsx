import InfoLink from "../legal/InfoLink.jsx";

const links = [
  { label: "Terms of Service", to: "/terms" },
  { label: "Privacy Policy", to: "/privacy" },
  { label: "Contact us", to: "/contact" },
];

export default function AuthFooter() {
  return (
    <footer className="login-footer">
      <nav className="login-footer-pill" aria-label="Legal and contact">
        {links.map(({ label, to }) => <InfoLink key={label} to={to}>{label}</InfoLink>)}
        <p className="auth-copyright">© {new Date().getFullYear()} rorasocial</p>
      </nav>
    </footer>
  );
}
