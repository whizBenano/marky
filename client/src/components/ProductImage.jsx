import { Show } from 'solid-js';

// Icons are functions so each card gets its own DOM nodes.
// Simple line icons used until real product photos are uploaded (set image_url in admin).
const ICONS = {
  'security-cameras': () => (
    <>
      <rect x="14" y="22" width="40" height="22" rx="6" />
      <circle cx="30" cy="33" r="6" />
      <path d="M54 30 l10 -5 v16 l-10 -5" />
      <path d="M24 44 v10 h-8" />
    </>
  ),
  'solar-4g-cameras': () => (
    <>
      <path d="M14 14 h36 l-6 14 h-36 z" />
      <path d="M26 14 l-6 14 M38 14 l-6 14" />
      <rect x="20" y="36" width="34" height="18" rx="5" />
      <circle cx="33" cy="45" r="5" />
    </>
  ),
  'car-cameras': () => (
    <>
      <path d="M10 44 l6 -14 h32 l6 14" />
      <rect x="8" y="44" width="48" height="10" rx="3" />
      <circle cx="18" cy="56" r="4" /><circle cx="46" cy="56" r="4" />
      <circle cx="32" cy="22" r="5" />
    </>
  ),
  recorders: () => (
    <>
      <rect x="8" y="24" width="48" height="18" rx="3" />
      <circle cx="16" cy="33" r="2" /><path d="M26 33 h22" />
      <path d="M14 42 v6 M50 42 v6" />
    </>
  ),
  networking: () => (
    <>
      <rect x="12" y="38" width="40" height="14" rx="4" />
      <path d="M22 38 v-14 M42 38 v-14" />
      <path d="M24 20 a12 12 0 0 1 16 0" /><path d="M20 15 a18 18 0 0 1 24 0" />
      <circle cx="20" cy="45" r="2" /><circle cx="28" cy="45" r="2" />
    </>
  ),
  power: () => (
    <>
      <rect x="18" y="12" width="28" height="42" rx="4" />
      <path d="M34 20 l-8 14 h10 l-8 14" />
    </>
  ),
  audio: () => (
    <>
      <rect x="10" y="22" width="44" height="24" rx="4" />
      <circle cx="22" cy="34" r="6" /><circle cx="42" cy="34" r="6" />
      <path d="M16 46 v4 M48 46 v4" />
    </>
  ),
};
const DEFAULT_ICON = () => (
  <>
    <rect x="14" y="14" width="36" height="36" rx="6" />
    <path d="M14 26 h36" />
  </>
);

export default function ProductImage(props) {
  return (
    <Show
      when={props.src}
      fallback={
        <div class={`product-image placeholder cat-${props.category || 'other'} ${props.class || ''}`} role="img" aria-label={props.alt}>
          <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            {(ICONS[props.category] || DEFAULT_ICON)()}
          </svg>
        </div>
      }
    >
      <img class={`product-image ${props.class || ''}`} src={props.src} alt={props.alt} loading="lazy" />
    </Show>
  );
}
