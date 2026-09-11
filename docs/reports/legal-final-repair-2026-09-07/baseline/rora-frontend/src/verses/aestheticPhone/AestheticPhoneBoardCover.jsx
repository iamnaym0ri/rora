import { Image as ImageIcon } from "lucide-react";

function getBoardItemCovers(board) {
  const itemCovers = Array.isArray(board?.itemCovers) ? board.itemCovers : [];
  if (itemCovers.length) return itemCovers;
  return Array.isArray(board?.covers) ? board.covers : [];
}

export default function AestheticPhoneBoardCover({ board }) {
  const explicitCover = board?.explicitCover || "";
  const itemCovers = getBoardItemCovers(board).filter(Boolean).slice(0, 4);

  if (explicitCover) {
    return (
      <span
        className="av-phone-board-card__covers av-phone-board-card__covers--single"
        data-cover-mode="explicit"
        data-cover-count="1"
      >
        <span>
          <img src={explicitCover} alt="" loading="lazy" draggable={false} />
        </span>
      </span>
    );
  }

  if (itemCovers.length === 1) {
    return (
      <span
        className="av-phone-board-card__covers av-phone-board-card__covers--single"
        data-cover-mode="single"
        data-cover-count="1"
      >
        <span>
          <img src={itemCovers[0]} alt="" loading="lazy" draggable={false} />
        </span>
      </span>
    );
  }

  if (itemCovers.length > 1) {
    return (
      <span
        className="av-phone-board-card__covers av-phone-board-card__covers--grid"
        data-cover-mode="grid"
        data-cover-count={itemCovers.length}
      >
        {itemCovers.map((cover, index) => (
          <span key={`av-board-cover-${cover}-${index}`}>
            <img src={cover} alt="" loading="lazy" draggable={false} />
          </span>
        ))}
      </span>
    );
  }

  return (
    <span
      className="av-phone-board-card__covers av-phone-board-card__covers--empty"
      data-cover-mode="empty"
      data-cover-count="0"
    >
      <ImageIcon size={24} aria-hidden="true" />
    </span>
  );
}
