import assert from "node:assert/strict";
import test from "node:test";

import {
  clampCarouselIndex,
  createAestheticCarouselController,
  readPrefersReducedMotion,
} from "../useAestheticCarousel.js";

test("rapid forward input advances from the requested target, not an intermediate observation", () => {
  const carousel = createAestheticCarouselController(5);

  assert.equal(carousel.shift(1).target, 1);
  assert.deepEqual(
    carousel.observe(0, { programmatic: true }),
    { target: 1, observed: 0, settled: 0 }
  );
  assert.equal(carousel.shift(1).target, 2);
  assert.deepEqual(carousel.snapshot(), { target: 2, observed: 0, settled: 0 });
});

test("rapid reverse input cancels the intended forward move in one press", () => {
  const carousel = createAestheticCarouselController(5);

  carousel.target(2);
  carousel.observe(1, { programmatic: true });
  assert.equal(carousel.shift(-1).target, 1);
  assert.deepEqual(carousel.settle(1), { target: 1, observed: 1, settled: 1 });
});

test("manual scrolling rebases target and a settle synchronizes all cursor positions", () => {
  const carousel = createAestheticCarouselController(4);

  carousel.target(3);
  assert.deepEqual(
    carousel.observe(1, { programmatic: false }),
    { target: 1, observed: 1, settled: 0 }
  );
  assert.deepEqual(carousel.settle(), { target: 1, observed: 1, settled: 1 });
});

test("wrapping is explicit and count changes clamp every cursor position", () => {
  const carousel = createAestheticCarouselController(5, 4);

  assert.equal(carousel.shift(1, { wrap: true }).target, 0);
  carousel.target(4);
  carousel.observe(3, { programmatic: true });
  assert.deepEqual(carousel.resize(2), { target: 1, observed: 1, settled: 1 });
});

test("index clamping tolerates empty, fractional, and invalid inputs", () => {
  assert.equal(clampCarouselIndex(3, 0), 0);
  assert.equal(clampCarouselIndex(2.6, 5), 3);
  assert.equal(clampCarouselIndex(-9, 5), 0);
  assert.equal(clampCarouselIndex("not-a-number", 5), 0);
});

test("reduced-motion preference is read from the supplied window", () => {
  assert.equal(readPrefersReducedMotion({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(readPrefersReducedMotion({ matchMedia: () => ({ matches: false }) }), false);
  assert.equal(readPrefersReducedMotion(null), false);
});
