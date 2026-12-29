import { useEffect, useState } from 'react';

interface AmuleyLogoProps {
  className?: string;
  alt?: string;
  logoUrl?: string | null;
  logoDataUrl?: string | null;
  brandName?: string;
  slug?: string;
  brandColor?: string;
}

function getBrandInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['de', 'del', 'la', 'las', 'el', 'los', 'y'].includes(w.toLowerCase()));
  if (words.length === 0) return 'PT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function AmuleyLogo({
  className = 'w-10 h-10',
  alt = 'Parcelas Trawün',
  logoUrl,
  logoDataUrl,
  brandName,
  slug,
  brandColor = '#2D6A4F',
}: AmuleyLogoProps) {
  const [imgError, setImgError] = useState(false);

  const effectiveLogoUrl = (logoUrl || '').trim() || (logoDataUrl || '').trim();

  useEffect(() => {
    setImgError(false);
  }, [effectiveLogoUrl]);

  if (effectiveLogoUrl && !imgError) {
    return (
      <img
        key={effectiveLogoUrl}
        src={effectiveLogoUrl}
        alt={alt || brandName || 'Logo Parcelas Trawün'}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${className} object-contain rounded-full bg-white/95 p-0.5 shadow-xs`}
      />
    );
  }

  const label = (brandName || alt || slug || 'Parcelas Trawün').trim();
  const initials = getBrandInitials(label);
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(brandColor) ? brandColor : '#2D6A4F';

  return (
    <div
      role="img"
      aria-label={alt || label}
      title={label}
      style={{
        backgroundColor: `var(--brand-primary, ${safeColor})`,
        color: 'var(--brand-primary-text, #FFFFFF)',
      }}
      className={`${className} rounded-full flex items-center justify-center font-display font-bold tracking-tight border-2 border-white/80 shadow-md ring-1 ring-black/15 select-none overflow-hidden transition-colors duration-300`}
    >
      <span className="text-[0.85em] leading-none scale-95">{initials}</span>
    </div>
  );
}
