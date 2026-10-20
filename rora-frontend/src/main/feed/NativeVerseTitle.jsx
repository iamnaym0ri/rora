import useVersePresentation from './useVersePresentation.js';

// Only the family changes. Existing heading size, weight, spacing and colour
// remain owned by the bundle / Profile card, including at phone breakpoints.
export default function NativeVerseTitle({ as: Tag = 'span', packet, children, className = '', style, ...props }) {
  const { title, name } = useVersePresentation(packet);
  return <Tag {...props} className={`${className} ${title.className}`.trim()} style={{ ...style, ...title.style }}>{name === 'Verse' ? children : name}</Tag>;
}
