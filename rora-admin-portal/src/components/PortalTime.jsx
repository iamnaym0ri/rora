import { formatAge, formatInstant, instantTitle, isoInstant } from "../lib/time.js";

/**
 * Every timestamp in the portal.
 *
 * R1 / F-25. Two formats used to coexist — `Sep 06, 2026, 01:02 PM` from
 * `formatDateTime` and `9/6/2026, 1:05:59 PM` from a bare `toLocaleString`,
 * both on the Incidents page — and neither ever named a timezone.
 *
 * This renders one format, always with the zone, and keeps the exact ISO
 * instant on the element for inspection and copying. `<time dateTime>` is not
 * decoration: it is the machine-readable value, so a screen reader and a
 * copy-paste both get something unambiguous.
 *
 * `relative` shows the age FIRST because that is what an operator scans a
 * queue for — but never alone: the absolute time follows it, because "12m" is
 * meaningless on a page that has been open for an hour.
 */
export default function PortalTime({
  value,
  relative = false,
  seconds = false,
  absentLabel = "Never",
  className = "",
}) {
  const iso = isoInstant(value);
  const absolute = formatInstant(value, { seconds, absentLabel });
  const title = instantTitle(value);

  if (!iso) {
    return <span className={`portal-time portal-time--unset ${className}`.trim()} title={title}>{absolute}</span>;
  }

  return (
    <time className={`portal-time ${className}`.trim()} dateTime={iso} title={title}>
      {relative ? (
        <>
          <span className="portal-time__age">{formatAge(value)}</span>
          <span className="portal-time__absolute">{absolute}</span>
        </>
      ) : absolute}
    </time>
  );
}
