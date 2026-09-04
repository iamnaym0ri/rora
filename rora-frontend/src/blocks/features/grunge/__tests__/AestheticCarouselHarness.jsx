/* eslint-disable react-refresh/only-export-components -- browser-only test harness exports an imperative mount. */
import { createElement } from "react";
import { createRoot } from "react-dom/client";

import { VerseContext } from "../../../../verseContext.js";
import PostFocusBlock from "../postFocusBlock.jsx";
import { useAestheticCarousel } from "../useAestheticCarousel.js";

function svgDataUri(background, accent, label) {
  return `data:image/svg+xml,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760">
      <rect width="600" height="760" fill="${background}"/>
      <circle cx="450" cy="160" r="130" fill="${accent}" opacity=".48"/>
      <text x="42" y="680" fill="#fff" font-size="62">${label}</text>
    </svg>
  `)}`;
}

const POST_FOCUS_FIXTURE = {
  id: 8201,
  text: "carousel interaction fixture",
  author: { id: 12001, subAccId: 12001, username: "carousel", name: "Carousel Test" },
  user_profile: { id: 12001, username: "carousel", name: "Carousel Test" },
  media: [
    { url: svgDataUri("#17100f", "#d96f68", "A"), type: "image" },
    { url: svgDataUri("#0d0f1b", "#7fbfad", "B"), type: "image" },
    { url: svgDataUri("#171019", "#ffb1c3", "C"), type: "image" },
  ],
  hashtags: ["carousel"],
  likeCount: 2,
  commentCount: 0,
  saveCount: 0,
  viewCount: 4,
  likedByMe: false,
  createdAt: "2026-08-27T08:00:00.000Z",
  subAccId: 12001,
};

const POST_FOCUS_RELATED_FIXTURE = Array.from({ length: 12 }, (_, index) => ({
  id: 8300 + index,
  image: svgDataUri(
    index % 2 === 0 ? "#160f13" : "#10161a",
    index % 3 === 0 ? "#d96f68" : "#7fbfad",
    `Related ${index + 1}`
  ),
  caption: `Related aesthetic ${index + 1}`,
}));

function CarouselHarness({ count = 5 }) {
  const {
    viewportRef,
    index,
    observedIndex,
    settledIndex,
    goToIndex,
    shiftBy,
    viewportProps,
  } = useAestheticCarousel({ count, resetKey: "browser-harness" });

  return createElement(
    "section",
    { "data-testid": "carousel-harness" },
    createElement("button", {
      type: "button",
      "aria-label": "Previous media",
      disabled: index <= 0,
      onClick: () => shiftBy(-1),
    }, "Previous"),
    createElement("button", {
      type: "button",
      "aria-label": "Next media",
      disabled: index >= count - 1,
      onClick: () => shiftBy(1),
    }, "Next"),
    createElement(
      "div",
      {
        ref: viewportRef,
        "data-testid": "viewport",
        role: "group",
        tabIndex: 0,
        "aria-label": "Media slides",
        ...viewportProps,
        style: {
          display: "flex",
          width: "300px",
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          scrollbarWidth: "none",
        },
      },
      ...Array.from({ length: count }, (_, slideIndex) => createElement(
        "div",
        {
          key: slideIndex,
          style: {
            flex: "0 0 100%",
            height: "80px",
            scrollSnapAlign: "start",
          },
        },
        `Slide ${slideIndex + 1}`
      ))
    ),
    createElement(
      "div",
      { role: "group", "aria-label": "Choose media" },
      ...Array.from({ length: count }, (_, dotIndex) => createElement("button", {
        key: dotIndex,
        type: "button",
        "aria-label": `Go to media ${dotIndex + 1}`,
        "aria-current": dotIndex === index ? "true" : undefined,
        onClick: () => goToIndex(dotIndex),
      }))
    ),
    createElement("output", {
      "data-testid": "cursor",
      "data-target": String(index),
      "data-observed": String(observedIndex),
      "data-settled": String(settledIndex),
    })
  );
}

export function mountAestheticCarouselHarness(element, options = {}) {
  const root = createRoot(element);
  root.render(createElement(CarouselHarness, options));
  return () => root.unmount();
}

function AestheticPostFocusHarness({ tablet = false }) {
  const context = {
    emitIntent: () => {},
    userSubAccount: {
      id: 42,
      versetype: "aesthetics",
      profiledata: { username: "viewer" },
    },
    verseName: "aesthetics",
    verseId: 501,
    routeState: {},
    isAestheticTablet: tablet,
    verseRuntime: {
      userId: 7,
      verseId: 501,
      verseName: "Aesthetics Verse",
      verseType: "aesthetics",
      subaccountId: 42,
      mode: "predefined",
    },
  };

  return createElement(
    VerseContext.Provider,
    { value: context },
    createElement(PostFocusBlock, {
      data: { post: POST_FOCUS_FIXTURE, postId: POST_FOCUS_FIXTURE.id, related: POST_FOCUS_RELATED_FIXTURE },
      behavior: { autoFetch: false, verseType: "aesthetics" },
    })
  );
}

export function mountAestheticPostFocusHarness(element, { tablet = false } = {}) {
  document.body.classList.toggle("is-aesthetic-tablet-ui", tablet);
  const root = createRoot(element);
  root.render(createElement(AestheticPostFocusHarness, { tablet }));
  return () => {
    root.unmount();
    document.body.classList.remove("is-aesthetic-tablet-ui");
  };
}
