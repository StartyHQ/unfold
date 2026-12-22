import type { CSSProperties } from 'react';
import { cn } from 'cn';
import type { IdeaKit, PostIdea, Sketch } from '@/lib/campaign-ideas';

const layouts = [
  'statement',
  'list',
  'steps',
  'quote',
  'question',
  'photo',
  'split',
] as const;
type SketchIdea = Pick<
  PostIdea,
  'hook' | 'sketch' | 'scene' | 'shots' | 'slides'
>;

function luminance(hex: string) {
  const c = (offset: number) => {
    const v = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * c(1) + 0.7152 * c(3) + 0.0722 * c(5);
}

function sketchColors(kit: IdeaKit, index: number): CSSProperties {
  // These values belong to the customer's artwork, not the interface theme.
  const colors = kit.colors.filter((color) => /^#[a-f\d]{6}$/i.test(color));
  const background = colors[index % (colors.length + 2)];
  const light = background ? luminance(background) > 0.179 : index % 3 !== 1;
  const font = kit.fonts
    .split(',')[0]
    ?.trim()
    .replace(/^['"]|['"]$/g, '');
  return {
    '--sketch-bg':
      background ||
      (light ? 'var(--campaign-sketch-paper)' : 'var(--campaign-ink)'),
    '--sketch-ink': light ? 'var(--campaign-sketch-black)' : 'var(--ul-white)',
    '--sketch-accent':
      colors.find((color) => color !== background) || 'var(--campaign-lime)',
    '--sketch-font':
      font && /^[\w -]{1,60}$/.test(font)
        ? `"${font}", var(--font-heading)`
        : 'var(--font-heading)',
  } as CSSProperties;
}

export function CampaignSketch({
  idea,
  kit,
  index,
  frame,
  className,
}: {
  idea: SketchIdea;
  kit: IdeaKit;
  index: number;
  frame?: string;
  className?: string;
}) {
  const sketch: Sketch | undefined = idea.sketch;
  const photo = sketch?.photo;
  const preferred = sketch?.layout ?? 'statement';
  // Alternate the arrangement as well as the palette in the row.
  const variants = layouts.filter(
    (layout) =>
      layout !== preferred &&
      (photo || (layout !== 'photo' && layout !== 'split'))
  );
  const layout = frame
    ? 'steps'
    : index % 3 === 0
      ? preferred
      : variants[(index + (index % 3 === 1 ? 1 : 3)) % variants.length];
  const pictured =
    photo &&
    (layout === 'photo' || layout === 'split' || (frame && index === 0));
  const lines = (
    sketch?.lines.length
      ? sketch.lines
      : (idea.shots?.map(({ text }) => text) ?? idea.slides ?? [])
  ).slice(0, 3);
  return (
    <div
      className={cn(
        'campaign-sketch flex size-full min-w-0 flex-col items-stretch overflow-hidden text-left',
        className
      )}
      data-layout={layout}
      style={sketchColors(kit, index)}
    >
      <div className="campaign-sketch-copy flex min-h-0 min-w-0 flex-1 flex-col items-start justify-between">
        <span aria-hidden="true" className="campaign-sketch-rule" />
        <strong className="campaign-sketch-head">{frame ?? idea.hook}</strong>
        {!frame &&
          (['list', 'steps', 'question'].includes(layout ?? '') &&
          lines.length ? (
            <ol className="campaign-sketch-lines">
              {lines.map((line, i) => (
                <li key={i}>
                  {layout === 'steps' && <span>{i + 1}.</span>}
                  {line}
                </li>
              ))}
            </ol>
          ) : (
            !pictured &&
            idea.scene && (
              <span className="campaign-sketch-scene">{idea.scene}</span>
            )
          ))}
        <span className="campaign-sketch-signature flex min-w-0 items-center gap-1.5">
          {kit.logoUrl ? (
            <img
              src={kit.logoUrl}
              width={56}
              height={24}
              alt=""
              referrerPolicy="no-referrer"
              loading="lazy"
            />
          ) : null}
          <span className="truncate">{kit.name}</span>
        </span>
      </div>
      {pictured && (
        <img
          className="campaign-sketch-photo"
          src={photo.url}
          width={560}
          height={315}
          alt={photo.shows}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      )}
    </div>
  );
}
