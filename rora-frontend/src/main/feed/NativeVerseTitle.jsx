import useVersePresentation from './useVersePresentation.js';

// Only the family changes. Existing heading size, weight, spacing and colour
// remain owned by the bundle / Profile card, including at phone breakpoints.
export default function NativeVerseTitle({ as: Tag = 'span', packet, children, ...props }) {
  const { title } = useVersePresentation(packet);
  return <Tag {...props} style={title.style}>{children}</Tag>;
}
