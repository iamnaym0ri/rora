import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import useReducedMotion from "./useReducedMotion.js";
import versesPreview from "../../assets/login-carousel/verses.png";
import feedPreview from "../../assets/login-carousel/feed.png";
import messagesPreview from "../../assets/login-carousel/messages.png";
import overviewPreview from "../../assets/login-carousel/overview.png";
import profilePreview from "../../assets/login-carousel/profile.png";

const slides = [
  { id: "verses", src: versesPreview, title: "Verses", description: "Find a world that feels like you.", width: 1919, height: 946, alt: "Rora's desktop Verse Hub with an Aesthetics Verse to explore." },
  { id: "feed", src: feedPreview, title: "Feed", description: "A little of every world you follow.", width: 1917, height: 945, alt: "Rora's desktop feed with visual posts from joined Verses and a Friends Corner." },
  { id: "messages", src: messagesPreview, title: "Messages", description: "Keep your people close.", width: 1917, height: 954, alt: "Rora's desktop Messages section with a conversation, shared Verse post, and chat details." },
  { id: "overview", src: overviewPreview, title: "Overview", description: "All your Verse identities, together.", width: 1918, height: 948, alt: "Rora's desktop Overview showing connected Verses and selected membership details." },
  { id: "profile", src: profilePreview, title: "Profile", description: "Your corner of the Roraverse.", width: 1919, height: 941, alt: "A Rora desktop profile with a personal background, Verse activity, connections, and friends." },
];

export default function LoginShowcase() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(() => !document.hidden);
  const touchStart = useRef(null);
  const reducedMotion = useReducedMotion();
  const playing = !paused && !hovered && !focused && visible && !reducedMotion;
  const activeSlide = slides[index];

  useEffect(() => {
    const updateVisibility = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % slides.length), 6000);
    return () => window.clearInterval(timer);
  }, [playing]);

  function selectSlide(next) {
    setIndex((next + slides.length) % slides.length);
    setPaused(true);
  }

  function handleKeyDown(event) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") selectSlide(0);
    else if (event.key === "End") selectSlide(slides.length - 1);
    else selectSlide(index + (event.key === "ArrowRight" ? 1 : -1));
  }

  return (
    <section className="login-showcase" aria-labelledby="login-showcase-heading">
      <div className="login-showcase-copy">
        <h2 id="login-showcase-heading">Discover or create a Verse<br /><span>for your niche!</span></h2>
        <p>Rora brings people together in Verses: spaces to share what you love, find your community, and make it your own.</p>
      </div>

      <div
        className="login-carousel"
        role="region"
        aria-roledescription="carousel"
        aria-label="Explore Rora Main"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
      >
        <div className="login-carousel-caption" aria-live={playing ? "off" : "polite"} aria-atomic="true">
          <span className="login-carousel-count">0{index + 1} <span>/ 05</span></span>
          <p><strong>{activeSlide.title}</strong><span>{activeSlide.description}</span></p>
        </div>

        <div
          className="login-carousel-viewport"
          onTouchStart={(event) => {
            touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
          }}
          onTouchEnd={(event) => {
            if (!touchStart.current) return;
            const dx = event.changedTouches[0].clientX - touchStart.current.x;
            const dy = event.changedTouches[0].clientY - touchStart.current.y;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) selectSlide(index + (dx < 0 ? 1 : -1));
            touchStart.current = null;
          }}
          onTouchCancel={() => { touchStart.current = null; }}
        >
          {slides.map((slide, slideIndex) => (
            <div
              key={slide.id}
              className={`login-carousel-slide${slideIndex === index ? " is-active" : ""}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${slideIndex + 1} of ${slides.length}: ${slide.title}`}
              aria-hidden={slideIndex !== index}
            >
              <img
                src={slide.src}
                alt={slide.alt}
                width={slide.width}
                height={slide.height}
                loading={slideIndex === 0 ? "eager" : "lazy"}
                fetchPriority={slideIndex === 0 ? "high" : "low"}
                decoding="async"
                draggable="false"
              />
            </div>
          ))}
        </div>

        <div className="login-carousel-controls">
          <button type="button" className="login-carousel-arrow" aria-label="Previous preview" onClick={() => selectSlide(index - 1)}><ChevronLeft size={16} /></button>
          <div className="login-carousel-dots" role="group" aria-label="Choose a Rora section">
            {slides.map((slide, slideIndex) => (
              <button
                key={slide.id}
                type="button"
                className={`login-carousel-dot${slideIndex === index ? " is-active" : ""}`}
                aria-label={`Show ${slide.title} preview`}
                aria-pressed={slideIndex === index}
                onClick={() => selectSlide(slideIndex)}
              ><span /></button>
            ))}
          </div>
          <button type="button" className="login-carousel-arrow" aria-label="Next preview" onClick={() => selectSlide(index + 1)}><ChevronRight size={16} /></button>
          {!reducedMotion && (
            <button
              type="button"
              className="login-carousel-play"
              aria-label={paused ? "Resume automatic previews" : "Pause automatic previews"}
              onClick={() => setPaused((value) => !value)}
            >{paused ? <Play size={13} /> : <Pause size={13} />}</button>
          )}
        </div>
      </div>
    </section>
  );
}
