import { tokenizeMentionText } from "../utils/mentionText.js";

export default function MentionRichText({
  text = "",
  className = "",
  mentionClassName = "",
  onMentionClick,
}) {
  const tokens = tokenizeMentionText(text);

  return (
    <span className={className}>
      {tokens.map((token, index) => {
        if (token.type !== "mention" || !token.username) {
          return <span key={`txt-${index}`}>{token.text}</span>;
        }

        const label = token.text || `@${token.username}`;
        if (typeof onMentionClick !== "function") {
          return <span key={`mention-${index}`} className={mentionClassName}>{label}</span>;
        }

        return (
          <button
            key={`mention-${index}`}
            type="button"
            className={mentionClassName}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onMentionClick(token.username);
            }}
          >
            {label}
          </button>
        );
      })}
    </span>
  );
}

