import { Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import {
  platformSize,
  type Platform,
  type PlatformDraft,
} from '@/lib/campaign-ideas';
import type { CampaignRun } from '@/lib/campaign-platform-media';
import { CampaignPlatformLogo } from './campaign-platform-logo';

export function CampaignPlatformPreview({
  platform,
  result,
  draft,
  title,
  brand,
  pending,
  videoIdea,
  detail,
}: {
  platform: Platform;
  result?: CampaignRun;
  draft?: PlatformDraft;
  title: string;
  brand: string;
  pending?: boolean;
  videoIdea?: boolean;
  detail?: boolean;
}) {
  const [width, height] = platformSize[platform];
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const url = result?.url;
  const photo = Boolean(url && result?.kind === 'image');
  const clip = Boolean(url && result?.kind === 'video');
  const oldPhoto = photo && !result?.artwork?.cleanImage;
  const textAbove = ['facebook', 'linkedin', 'x'].includes(platform);
  const showHeader = (detail && platform !== 'tiktok') || textAbove;
  const dimensions = {
    width: result?.width ?? width,
    height: result?.height ?? height,
  };
  const caption = (
    <p
      className={cn(
        'wrap-anywhere whitespace-pre-line',
        detail ? 'line-clamp-5' : 'line-clamp-3'
      )}
    >
      {draft?.caption || (!detail ? 'Open to write the caption' : '')}
    </p>
  );
  const artText = result
    ? photo && !oldPhoto && platform !== 'x'
      ? draft?.artworkText
      : ''
    : platform !== 'x' || !draft?.caption
      ? title
      : '';
  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden rounded-xl',
        detail && platform !== 'x' && platform !== 'tiktok'
          ? 'bg-(--calm-paper) text-(--calm-text)'
          : detail || textAbove
            ? 'bg-card text-card-foreground'
            : 'bg-muted'
      )}
    >
      {showHeader && (
        <div className="space-y-2 px-3 py-2.5 text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <CampaignPlatformLogo
              platform={platform}
              decorative
              className="size-5"
            />
            <span className="truncate">{brand}</span>
          </div>
          {textAbove && caption}
        </div>
      )}
      <div
        className="@container relative isolate grid place-items-center overflow-hidden bg-muted text-foreground"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {photo && url && (
          <>
            {oldPhoto && (
              <img
                src={url}
                {...dimensions}
                alt=""
                className="absolute inset-0 size-full scale-110 object-cover opacity-70 blur-xl"
              />
            )}
            <img
              src={url}
              {...dimensions}
              alt={title}
              className={cn(
                'absolute inset-0 size-full',
                oldPhoto ? 'object-contain' : 'object-cover'
              )}
            />
          </>
        )}
        {clip && url && (
          <video
            key={url}
            ref={video}
            src={detail ? url : `${url}#t=0.1`}
            {...dimensions}
            aria-label={title}
            preload={detail ? 'auto' : 'metadata'}
            playsInline
            muted
            className="absolute inset-0 size-full object-contain"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
        )}
        {artText && (
          <p
            className={cn(
              'relative z-1 w-full px-[7%] font-(family-name:--font-calm) leading-[1.12] wrap-anywhere uppercase',
              photo
                ? 'self-end bg-black/55 py-[5%] text-[9cqw] text-white'
                : 'line-clamp-4 self-start pt-[9%] text-[clamp(1.5rem,3vw,3rem)]'
            )}
          >
            {artText}
          </p>
        )}
        {clip && detail ? (
          <Button
            size="icon-xl"
            variant="secondary"
            aria-label={playing ? 'Pause video' : 'Play video'}
            className="absolute z-2 rounded-full"
            onClick={() => {
              const element = video.current;
              if (!element) return;
              if (!element.paused) element.pause();
              else
                void element.play().catch(() =>
                  toast.add({
                    title: 'Couldn’t play this video',
                    type: 'error',
                  })
                );
            }}
          >
            {playing ? <Pause /> : <Play className="fill-current" />}
          </Button>
        ) : !detail && (clip || videoIdea) ? (
          <span className="absolute right-3 bottom-3 rounded-full bg-black/60 p-2 text-white">
            <Play className="size-3 fill-current" aria-hidden />
          </span>
        ) : null}
        {detail && platform === 'tiktok' && draft?.caption && (
          <div
            className={cn(
              'absolute inset-x-0 bottom-0 px-3 py-2.5 text-sm',
              clip ? 'bg-black/60 text-white' : 'bg-muted text-foreground'
            )}
          >
            <p className="mb-1 truncate font-semibold">{brand}</p>
            {caption}
          </div>
        )}
        {pending && (
          <span
            role="status"
            className="pointer-events-none absolute inset-0 grid place-items-center bg-black/40 text-white"
          >
            <Spinner />
            <span className="sr-only">Making post</span>
          </span>
        )}
      </div>
      {detail && platform === 'instagram' && (
        <div className="px-3 py-2.5 text-sm">{caption}</div>
      )}
    </div>
  );
}
