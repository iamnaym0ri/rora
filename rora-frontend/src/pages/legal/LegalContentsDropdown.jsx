import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export default function LegalContentsDropdown({ title, sections, activeIndex, onSelect }) {
  const [position, setPosition] = useState(null);
  const root = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const menuId = useId();

  function open() {
    const rect = trigger.current.getBoundingClientRect();
    const headerBottom = root.current.closest(".info-page").querySelector(".info-header").getBoundingClientRect().bottom;
    const below = window.innerHeight - rect.bottom - 16;
    const above = rect.top - headerBottom - 16;
    const upwards = below < 180 && above > below;
    setPosition({ upwards, maxHeight: Math.max(0, Math.min(360, upwards ? above : below)) });
  }

  useEffect(() => {
    if (!position) return;
    const activeLink = menu.current?.querySelectorAll("a")[activeIndex];
    activeLink?.focus({ preventScroll: true });
    if (activeLink) menu.current.scrollTop = Math.max(0, activeLink.offsetTop - menu.current.clientHeight / 2);
    function dismiss(event) {
      if (!root.current.contains(event.target)) setPosition(null);
    }
    function resize() { setPosition(null); }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", resize);
    };
  }, [position, activeIndex]);

  function handleKey(event) {
    if (event.key === "Escape" && position) {
      event.preventDefault();
      setPosition(null);
      trigger.current.focus({ preventScroll: true });
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      if (!position) { open(); return; }
      const links = [...menu.current.querySelectorAll("a")];
      const index = links.indexOf(document.activeElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? links.length - 1
        : (index + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
      links[next]?.focus();
    }
  }

  return <div className="legal-mobile-contents" ref={root} onKeyDown={handleKey}>
    <button ref={trigger} type="button" className="legal-contents-trigger" aria-expanded={Boolean(position)} aria-controls={menuId}
      onClick={() => position ? setPosition(null) : open()}>
      <span>Contents · {sections.length} sections</span><ChevronDown size={17} aria-hidden="true" />
    </button>
    {position && <nav id={menuId} ref={menu} className={`legal-contents-menu${position.upwards ? " opens-up" : ""}`}
      style={{ maxHeight: position.maxHeight }} aria-label={`${title} mobile contents`}>
      {sections.map((section, index) => <a key={section.id} href={`#${section.id}`} aria-current={index === activeIndex ? "location" : undefined}
        onClick={event => {
          event.preventDefault();
          setPosition(null);
          onSelect(index);
          requestAnimationFrame(() => {
            const sectionNode = document.getElementById(section.id);
            sectionNode?.scrollIntoView({ block: "start" });
            document.getElementById(`${section.id}-title`)?.focus({ preventScroll: true });
          });
        }}>{String(index + 1).padStart(2, "0")} · {section.title}</a>)}
    </nav>}
  </div>;
}
