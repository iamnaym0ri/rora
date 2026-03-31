import { useRef } from "react";

export default function MagneticLink({
  href,
  className = "",
  variant = "primary",
  children,
  ...props
}) {
  const ref = useRef(null);

  const handlePointerMove = (event) => {
    const node = ref.current;

    if (!node) {
      return;
    }

    const rect = node.getBoundingClientRect();
    const offsetX = event.clientX - rect.left - rect.width / 2;
    const offsetY = event.clientY - rect.top - rect.height / 2;

    node.style.setProperty("--magnetic-x", `${offsetX * 0.14}px`);
    node.style.setProperty("--magnetic-y", `${offsetY * 0.14}px`);
  };

  const handlePointerLeave = () => {
    const node = ref.current;

    if (!node) {
      return;
    }

    node.style.setProperty("--magnetic-x", "0px");
    node.style.setProperty("--magnetic-y", "0px");
  };

  return (
    <a
      {...props}
      ref={ref}
      href={href}
      className={["magnetic-link", className].filter(Boolean).join(" ")}
      data-variant={variant}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <span>{children}</span>
    </a>
  );
}
