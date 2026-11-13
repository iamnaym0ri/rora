import { Heart } from 'lucide-react';
import './likeBurst.css';

// 2.2.17 item 3: the double-tap heart. `burst` is a counter: each new value
// remounts the heart, so a second double tap restarts the animation.
export default function LikeBurst({ burst, size = 88, className = '' }) {
  if (!burst) return null;
  return <span key={burst} className={`rora-like-burst${className ? ` ${className}` : ''}`} aria-hidden="true">
    <Heart size={size} fill="currentColor" strokeWidth={0} />
  </span>;
}
