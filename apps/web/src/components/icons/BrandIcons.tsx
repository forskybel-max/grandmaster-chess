import { Diamond, StarFour } from '@phosphor-icons/react';

export function CrystalIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <Diamond className={className} weight="duotone" aria-hidden="true" />;
}

export function StarIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <StarFour className={className} weight="fill" aria-hidden="true" />;
}

/**
 * Custom architectural GRANDMASTER faceted crown brand mark (frameless, matches Telegram bot avatar).
 */
export function GrandmasterCrest({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Top faceted diamond finial */}
      <path d="M32 6L40 14L32 22L24 14L32 6Z" fill="#0A0A0D" />
      {/* Signature electric cobalt diamond core */}
      <path d="M32 10.4L35.6 14L32 17.6L28.4 14L32 10.4Z" fill="#0066FF" />

      {/* Center sculpted pillar (split left/right facets for architectural depth) */}
      <path d="M32 20L24.5 27.5L28 40L21 48H32V20Z" fill="#0A0A0D" />
      <path d="M32 20L39.5 27.5L36 40L43 48H32V20Z" fill="#23252E" />

      {/* Left geometric crown arch */}
      <path d="M18 48L9 31L18.5 23L25.5 26.5L26 30.5L19.5 28L15 32.5L22 48H18Z" fill="#0A0A0D" />
      <path d="M15 32.5L19.5 28L18.5 23L9 31L15 32.5Z" fill="#2D303C" />

      {/* Right geometric crown arch */}
      <path d="M46 48L55 31L45.5 23L38.5 26.5L38 30.5L44.5 28L49 32.5L42 48H46Z" fill="#181A22" />
      <path d="M49 32.5L44.5 28L45.5 23L55 31L49 32.5Z" fill="#323542" />

      {/* Chamfered pedestal base */}
      <path d="M18 51.5H46L49 55.5H15L18 51.5Z" fill="#23252E" />
      <rect x="15" y="55" width="34" height="3.8" rx="0.8" fill="#0A0A0D" />
    </svg>
  );
}
