import { Star } from 'lucide-react';
import './starBurst.css';

// Release 2.2.19k (owner, B2): Showcase's golden star, which replaces the red heart. Built like LikeBurst.jsx:
// `burst` is a counter, and each new value remounts the star so starring again restarts it.
// Reduced motion shows nothing (starBurst.css).
export default function StarBurst({ burst, size = 72, className = '' }) {
  if (!burst) return null;
  return <span key={burst} className={`rora-star-burst${className ? ` ${className}` : ''}`} aria-hidden="true">
    <Star size={size} fill="currentColor" strokeWidth={0} />
  </span>;
}
