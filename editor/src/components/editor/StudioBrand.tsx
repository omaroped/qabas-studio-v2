import Image from 'next/image';

export function StudioBrand({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`studio-brand ${compact ? 'studio-brand-compact' : ''}`} role="img" aria-label="قَبَس · Qabas Studio">
      <Image src="/logo.svg" width={32} height={32} alt="" unoptimized />
      {!compact && <Image className="studio-brand-wordmark" src="/qabas-wordmark.svg" width={74} height={40} alt="" unoptimized />}
    </span>
  );
}
