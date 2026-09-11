import { useEffect, useRef } from "react";

export default function useMessageScroll({
  dependencyKey,
  behavior = "smooth",
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!bottomRef.current) return;
    bottomRef.current.scrollIntoView({ behavior, block: "end" });
  }, [behavior, dependencyKey]);

  return {
    bottomRef,
    scrollToBottom: () => {
      if (!bottomRef.current) return;
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    },
  };
}
