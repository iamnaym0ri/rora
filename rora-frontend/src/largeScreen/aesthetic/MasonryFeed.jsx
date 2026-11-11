import './masonry-feed.css';

// A CSS scope only. FeedBlock and the browser own card flow and scrolling.
export default function MasonryFeed({ children, columnLimit = 3, enabled = true }) {
  return <div className="rora-large-masonry" data-rora-masonry-limit={enabled ? columnLimit : undefined} style={{ display: 'contents' }}>{children}</div>;
}
