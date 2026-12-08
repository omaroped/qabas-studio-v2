import Image from 'next/image';

/** The قَبَس mark. `corner`: the desktop top bar, where the mark caps the ink tool rail below it (one ink column, so the
 *  eye starts there) and the wordmark follows on the light bar. `compact`: the phone bar. */
export function StudioBrand({ compact = false, corner = false }: { compact?: boolean; corner?: boolean }) {
  return (
    <span className={`studio-brand ${compact ? 'studio-brand-compact' : ''} ${corner ? 'studio-brand-corner' : ''}`} role="img" aria-label="قَبَس · Qabas Studio">
      <span className="studio-brand-mark"><Image src="/logo.svg" width={40} height={40} alt="" unoptimized /></span>
      {!compact && <Image className="studio-brand-wordmark" src="/qabas-wordmark.svg" width={74} height={40} alt="" unoptimized />}
    </span>
  );
}
