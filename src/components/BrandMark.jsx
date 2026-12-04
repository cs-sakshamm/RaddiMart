// The approved RADDIMART truck logo, unchanged. The SVG carries the same
// artwork with the page background removed, so the mark sits directly on the
// paper, white or photographic surfaces without a white plate behind it.
const LOGO_URL = '/assets/raddimart-logo/raddimart-truck-logo.svg';

export function BrandMark({ className = '' }) {
  return (
    <img
      className={className}
      src={LOGO_URL}
      alt="RADDIMART"
      width="1410"
      height="685"
      decoding="async"
    />
  );
}
