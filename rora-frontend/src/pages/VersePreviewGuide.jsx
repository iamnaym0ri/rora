import {
  Activity, BookOpen, Bookmark, CalendarDays, CircleCheck, Compass, DoorOpen, Hammer, Heart, Hourglass, ImagePlus, Images,
  LayoutGrid, Lock, LogIn, MailOpen, MessageCircle, MessagesSquare, Moon, Newspaper, Radio, Sparkles, Star, Users,
} from 'lucide-react';
import './versePreviewGuide.css';

const ICONS = {
  Activity, BookOpen, Bookmark, CalendarDays, CircleCheck, Compass, DoorOpen, Hammer, Heart, Hourglass, ImagePlus, Images,
  LayoutGrid, Lock, LogIn, MailOpen, MessageCircle, MessagesSquare, Moon, Newspaper, Radio, Sparkles, Star, Users,
};

function Icon({ name, size = 17 }) {
  const Component = ICONS[name] || LayoutGrid;
  return <Component size={size} strokeWidth={2} aria-hidden="true" />;
}

// Release 2.2.19n (owner, 20 Nov: N26): what the Verse preview's info overlay shows below the author row, in plain
// sentences with icons (versePreviewGuide.js builds the content per recipe).
export default function VersePreviewGuide({ guide }) {
  if (!guide) return null;
  return (
    <div className="main-verse-guide">
      <section className="main-verse-guide-kind" aria-label="What this Verse is">
        <span className="main-verse-guide-badge"><Icon name={guide.kind.icon} size={20} /></span>
        <div>
          <h4>{guide.kind.title}</h4>
          <p>{guide.kind.intro}</p>
        </div>
      </section>

      <p className="main-verse-guide-join"><Icon name={guide.join[0]} /><span>{guide.join[1]}</span></p>

      <section className="main-verse-guide-section" aria-label="What you can do here">
        <h5>What you can do here</h5>
        <ul>
          {guide.actions.map(([icon, text]) => (
            <li key={text}><Icon name={icon} /><span>{text}</span></li>
          ))}
        </ul>
      </section>

      {guide.facts.length || guide.highlights.length ? (
        <section className="main-verse-guide-section" aria-label="At a glance">
          <h5>At a glance</h5>
          <ul>
            {guide.facts.map(([icon, text]) => (
              <li key={text}><Icon name={icon} /><span>{text}</span></li>
            ))}
            {guide.highlights.map((text) => (
              <li key={`highlight:${text}`}><Icon name="Sparkles" /><span>{text}</span></li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
