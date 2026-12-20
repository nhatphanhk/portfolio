import Image from 'next/image';
import { isVercelBlobUrl } from '@/lib/utils';

export function ContentCover({ src }: { src?: string | null }) {
  return (
    <div className="relative mb-4 aspect-[16/10] overflow-hidden rounded-xl border border-border bg-muted" aria-hidden="true">
      {src ? <Image src={src} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
        unoptimized={!isVercelBlobUrl(src)} className="object-cover" /> : (
        <div className="absolute inset-0"
          style={{ backgroundImage: 'linear-gradient(135deg, var(--muted), var(--card)), repeating-linear-gradient(90deg, transparent 0 20px, var(--border) 20px 21px)', backgroundBlendMode: 'multiply' }} />
      )}
    </div>
  );
}
