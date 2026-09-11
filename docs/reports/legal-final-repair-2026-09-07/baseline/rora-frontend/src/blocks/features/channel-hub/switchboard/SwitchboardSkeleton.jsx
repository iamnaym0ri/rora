// Channel Hub Switchboard — startup skeleton (Phase 4A-R3A).
//
// One coherent startup skeleton for the whole shell. It must never flash
// unauthorized fixture content: it renders inert shapes only, no names, no
// counts, no previews. Marked aria-busy so assistive tech announces loading.

export default function SwitchboardSkeleton() {
  return (
    <div className="sbw-skeleton" aria-busy="true" aria-label="Loading this Verse">
      <div className="sbw-skel-wall">
        <span className="sbw-skel-line sbw-skel-title" />
        {Array.from({ length: 3 }).map((_, r) => (
          <div key={r} className="sbw-skel-room">
            <span className="sbw-skel-line sbw-skel-roomname" />
            {Array.from({ length: 3 }).map((__, n) => (
              <div key={n} className="sbw-skel-node">
                <span className="sbw-skel-line sbw-skel-node-name" />
                <span className="sbw-skel-line sbw-skel-node-preview" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="sbw-skel-stage">
        <span className="sbw-skel-line sbw-skel-mast" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="sbw-skel-msg">
            <span className="sbw-skel-avatar" />
            <span className="sbw-skel-msg-lines">
              <span className="sbw-skel-line sbw-skel-msg-a" />
              <span className="sbw-skel-line sbw-skel-msg-b" />
            </span>
          </div>
        ))}
        <span className="sbw-skel-line sbw-skel-composer" />
      </div>
    </div>
  );
}
