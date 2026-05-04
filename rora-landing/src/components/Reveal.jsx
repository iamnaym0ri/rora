import { useEffect, useRef } from "react";

export default function Reveal({
  as: Tag = "div",
  children,
  delay = 0,
  className = "",
  ...props
}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;

    if (!el) {
      return undefined;
    }

    el.style.setProperty("--delay", `${delay}ms`);
    el.setAttribute("data-state", "hidden");

    const show = () => el.setAttribute("data-state", "visible");

    if (!("IntersectionObserver" in window)) {
      const timeout = window.setTimeout(show, delay + 50);
      return () => window.clearTimeout(timeout);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          show();
          observer.unobserve(el);
        }
      },
      { threshold: 0.06 }
    );

    observer.observe(el);

    return () => observer.disconnect();
  }, [delay]);

  return (
    <Tag ref={ref} className={["reveal", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </Tag>
  );
}
