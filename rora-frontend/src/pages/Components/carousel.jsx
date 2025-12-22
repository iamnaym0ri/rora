export default function Carousel({ slides, clicked, current, setCurrent }) {
  const prevSlide = () => {
    setCurrent((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
  };

  const nextSlide = () => {
    setCurrent((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className="carousel">
      <button onClick={prevSlide} className="carousel-btn prev">
        ‹
      </button>
      <div
        className="carousel-image-container"
        onClick={() => clicked?.(slides[current])}
      >
        <img
          src={slides[current].image}
          alt={slides[current].title}
          className="carousel-image"
        />
        <div className="carousel-overlay">
          <div className="carousel-text">
            <h2>{slides[current].title}</h2>
            <p>{slides[current].description}</p>
          </div>
        </div>
      </div>

      <button onClick={nextSlide} className="carousel-btn next">
        ›
      </button>
    </div>
  );
}
