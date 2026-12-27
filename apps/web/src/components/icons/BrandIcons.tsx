import { CrownSimple, Diamond, StarFour } from '@phosphor-icons/react';

export function CrystalIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <Diamond className={className} weight="duotone" aria-hidden="true" />;
}

export function StarIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <StarFour className={className} weight="fill" aria-hidden="true" />;
}

export function GrandmasterCrest({ className = 'h-5 w-5' }: { className?: string }) {
  return <CrownSimple className={className} weight="duotone" aria-hidden="true" />;
}
