'use client';

import { useId, useState, type ChangeEvent } from 'react';
import Image from 'next/image';
import { toast } from 'sonner';
import { getMediaLibrary } from '@/lib/actions/media';
import { uploadBlogImage } from '@/lib/upload';
import { isVercelBlobUrl } from '@/lib/utils';

type MediaItem = Awaited<ReturnType<typeof getMediaLibrary>>[number];

interface Props {
  label: string;
  value?: string | null;
  onChange: (url: string) => void;
  fileType: string;
  error?: string;
}

export function MediaPickerField({ label, value, onChange, fileType, error }: Props) {
  const id = useId();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const toggleLibrary = async () => {
    if (items) {
      setItems(null);
      return;
    }
    setLoading(true);
    try {
      const media = await getMediaLibrary();
      setItems(media.filter(item => item.mimetype?.startsWith('image/')));
    } catch {
      toast.error('Không thể tải thư viện ảnh.');
    } finally {
      setLoading(false);
    }
  };

  const selectUrl = (url: string) => onChange(url.startsWith('/') ? new URL(url, window.location.origin).href : url);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const result = await uploadBlogImage(file, fileType);
      selectUrl(result.url);
      setItems(null);
    } catch {
      toast.error('Không thể tải ảnh lên.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <input id={id} type="url" value={value ?? ''} onChange={event => onChange(event.target.value)}
        aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined}
        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder="https://…" />
      {error && <p id={id + '-error'} className="text-xs text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={toggleLibrary} disabled={loading || uploading} aria-expanded={Boolean(items)}
          className="rounded-lg border px-3 py-2 text-xs font-medium">{loading ? 'Đang tải…' : 'Chọn từ thư viện'}</button>
        <label className="cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium focus-within:ring-2 focus-within:ring-ring">
          {uploading ? 'Đang tải lên…' : 'Tải ảnh lên'}
          <input type="file" accept="image/*" onChange={upload} disabled={uploading} className="sr-only" />
        </label>
      </div>
      {items && (
        items.length ? <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto" aria-label="Thư viện ảnh">
          {items.map(item => (
            <button key={item.id} type="button" onClick={() => { selectUrl(item.url); setItems(null); }}
              className="relative aspect-square overflow-hidden rounded-lg border" aria-label={item.altText || item.filename}>
              <Image src={item.url} alt="" fill sizes="96px" unoptimized={!isVercelBlobUrl(item.url)} className="object-cover" />
            </button>
          ))}
        </div> : <p className="text-xs text-muted-foreground">Thư viện chưa có ảnh.</p>
      )}
    </div>
  );
}
