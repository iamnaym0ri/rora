import "./UsernameLabel.css";

// Release 2.2.19z (owner, 23 Nov: "Since backer codes are useless now, no need to have that badge there"): the
// username line that used to carry the early backer badge (BackerBadge.jsx, removed). The markup and its class names
// are unchanged, so every place that styles `.rora-username-with-badge` (main.css, verse.css) still applies.
export function UsernameLabel({ username, className = "", textClassName = "", prefix = "@" }) {
  const cleanUsername = String(username || "").replace(/^@/, "").trim();
  return (
    <span className={`rora-username-with-badge ${className}`.trim()}>
      <span className={textClassName || ""}>
        {prefix}
        {cleanUsername || "user"}
      </span>
    </span>
  );
}
