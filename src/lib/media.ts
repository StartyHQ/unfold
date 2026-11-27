import { tz } from '@date-fns/tz';
import {
  differenceInCalendarDays,
  differenceInHours,
  differenceInMinutes,
  format,
} from 'date-fns';

export type MediaItem = {
  id: string;
  kind: 'image' | 'video';
  src: string;
  thumb?: string;
  poster?: string;
  width: number;
  height: number;
  alt: string;
  prompt?: string;
  settings?: string[];
  createdAt?: string;
  example?: boolean;
};

export type AgeGroup<T> = { label: string; items: T[] };

const MAX_SIDE = 1600;
const QUALITY = 0.85;
const MAX_LENGTH = 2_000_000;
const utc = tz('UTC');

export function ratioOf(value: string): number {
  const [width, height] = value.split(':').map(Number);
  return width && height ? width / height : 1;
}

export async function toDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  });
  try {
    let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    for (;;) {
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is not available');
      context.fillStyle = 'white';
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      const blob = await canvas.convertToBlob({
        type: 'image/jpeg',
        quality: QUALITY,
      });
      const url = await readAsDataUrl(blob);
      if (url.length <= MAX_LENGTH || width <= 256) return url;
      scale *= 0.8;
    }
  } finally {
    bitmap.close();
  }
}

export async function downloadMedia(url: string, filename: string) {
  const link = document.createElement('a');
  let blob: Blob;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    blob = await response.blob();
  } catch {
    // A host without CORS headers can't be read here: the browser opens the file, which saves from there.
    link.href = url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.click();
    return;
  }
  const href = URL.createObjectURL(blob);
  link.href = href;
  link.download = filename;
  link.click();
  // Revoked at once, Safari can cancel the download it just started.
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function groupByAge<T extends { createdAt: string }>(
  items: readonly T[],
  now: string
): AgeGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const label = groupLabel(item.createdAt, now);
    groups.set(label, [...(groups.get(label) ?? []), item]);
  }
  return [...groups].map(([label, grouped]) => ({ label, items: grouped }));
}

export function ageLabel(iso: string, now: string): string {
  const minutes = differenceInMinutes(now, iso);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = differenceInHours(now, iso);
  if (hours < 24) return `${hours} h ago`;
  const days = differenceInCalendarDays(now, iso, { in: utc });
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return format(iso, 'MMM d', { in: utc });
}

function groupLabel(iso: string, now: string): string {
  const days = differenceInCalendarDays(now, iso, { in: utc });
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days <= 7) return 'Previous 7 days';
  if (days <= 30) return 'Previous 30 days';
  return format(iso, 'MMMM yyyy', { in: utc });
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Unreadable'));
    reader.readAsDataURL(blob);
  });
}
