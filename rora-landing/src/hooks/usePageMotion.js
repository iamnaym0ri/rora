import { useEffect, useState } from "react";
export default function usePageMotion(rootRef) {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [paused, setPaused] = useState(() => {
    try {
      return sessionStorage.getItem("rora-landing-motion") === "paused";
    } catch {
      return false;
    }
  });
  const motion = !paused && !reduced;
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(
        "rora-landing-motion",
        paused ? "paused" : "playing",
      );
    } catch {
      /* Storage is optional. */
    }
  }, [paused]);
  useEffect(() => {
    const root = rootRef.current;
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ target, isIntersecting }) => {
          target.dataset.inView = String(isIntersecting);
        }),
      { rootMargin: "40px" },
    );
    root
      .querySelectorAll("[data-motion-scene]")
      .forEach((el) => observer.observe(el));
    const visibility = () => {
      root.dataset.hidden = String(document.hidden);
    };
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [rootRef]);
  useEffect(() => {
    const root = rootRef.current;
    let frame = 0;
    const paint = () => {
      frame = 0;
      if (document.hidden || !motion) return;
      root.querySelectorAll("[data-scroll-scene]").forEach((el) => {
        const { top, height } = el.getBoundingClientRect();
        if (top > innerHeight || top + height < 0) return;
        const progress = Math.max(
          0,
          Math.min(1, (innerHeight - top) / (innerHeight + height)),
        );
        el.style.setProperty("--scroll", progress.toFixed(4));
      });
    };
    const scroll = () => {
      if (!frame && motion) frame = requestAnimationFrame(paint);
    };
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", scroll);
    paint();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
    };
  }, [motion, rootRef]);
  return {
    motion,
    paused,
    reduced,
    toggle: () => setPaused((value) => !value),
  };
}
