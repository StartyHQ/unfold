import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { type IdeaBoard, type ProfilePart } from '@/lib/campaign-ideas';
import { KitEditor } from './campaign-kit-editor';
import type { IdeaCampaign } from '@/lib/campaign-ideas.functions';

export function CampaignBusiness({
  data,
  busy,
  correct,
  refresh,
}: {
  data: IdeaCampaign;
  busy: boolean;
  correct: (part: ProfilePart, option: number) => void;
  refresh: () => Promise<void>;
}) {
  const { profile, kit } = data.board;
  if (!profile) return null;
  function phrase(part: ProfilePart) {
    if (!profile!.alternatives[part].length)
      return (
        <mark className="campaign-business-phrase rounded-lg bg-campaign-highlight px-2 text-campaign-ink">
          {profile![part].text}
        </mark>
      );
    return (
      <Dialog>
        <DialogTrigger
          className="campaign-business-phrase rounded-lg bg-campaign-highlight px-2 text-left text-campaign-ink focus-visible:outline-2 focus-visible:outline-ring"
          disabled={busy}
          aria-label={`Change ${part}: ${profile![part].text}`}
        >
          {profile![part].text}
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {part === 'what'
                ? 'What you offer'
                : part === 'who'
                  ? 'Who it’s for'
                  : 'Why they choose you'}
            </DialogTitle>
            <DialogDescription>
              Changing this rewrites only unmade ideas, for free.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {profile!.alternatives[part].map((option, index) => (
              <Button
                key={index}
                variant="outline"
                loading={busy}
                onClick={() => correct(part, index)}
              >
                {option.text}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <section className="mx-auto w-full max-w-[76rem] space-y-9 p-5 sm:p-8 xl:p-12">
      <h2 className="max-w-[55rem] text-[clamp(1.85rem,4vw,3rem)] leading-[1.27] font-semibold tracking-tight wrap-break-word">
        {profile.name} offers {phrase('what')} to {phrase('who')} who want to{' '}
        {phrase('why')}.
      </h2>
      <section>
        <h3 className="mb-3 text-lg font-semibold">
          What your customers care about
        </h3>
        <div className="grid items-stretch gap-3 lg:grid-cols-3">
          {profile.themes.map((theme, i) => (
            <article
              key={i}
              className="flex min-h-32 min-w-0 flex-col rounded-xl bg-card p-5"
            >
              <h4 className="mb-5 text-xl leading-tight font-semibold wrap-break-word">
                {theme.care.text}
              </h4>
              <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted-foreground">
                <span>
                  {data.ideas.filter(({ idea }) => idea.theme === i).length}{' '}
                  ideas
                </span>
                <a
                  className="underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
                  href={theme.care.url}
                  target="_blank"
                  rel="noreferrer"
                  title={theme.care.excerpt}
                >
                  {theme.care.fromWeb ? 'From the web' : 'Source page'}
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section>
        <h3 className="mb-3 text-lg font-semibold">How it looks</h3>
        <div className="grid items-stretch gap-3 lg:grid-cols-3">
          {(['logo', 'colours', 'type'] as const).map((tile) => (
            <Dialog key={tile}>
              <DialogTrigger
                aria-label={`Edit ${tile}`}
                className="flex min-h-28 min-w-0 items-center justify-center overflow-hidden rounded-xl bg-card focus-visible:outline-2 focus-visible:outline-ring"
              >
                {tile === 'logo' ? (
                  kit.logoUrl ? (
                    <img
                      src={kit.logoUrl}
                      width={160}
                      height={64}
                      alt={`${profile.name} logo`}
                      referrerPolicy="no-referrer"
                      className="h-14 w-40 object-contain"
                    />
                  ) : (
                    <span className="p-4 text-lg font-semibold">
                      {kit.name || profile.name}
                    </span>
                  )
                ) : tile === 'colours' ? (
                  kit.colors.length ? (
                    kit.colors.map((color, i) => (
                      <span
                        key={i}
                        className="campaign-brand-swatch h-full min-h-28 flex-1"
                        style={
                          { '--campaign-brand-color': color } as CSSProperties
                        }
                      />
                    ))
                  ) : (
                    <span className="text-sm">Add colours</span>
                  )
                ) : (
                  <span className="flex w-full items-center justify-between gap-4 p-5 text-left">
                    <strong
                      className="campaign-brand-type text-5xl"
                      style={
                        {
                          '--campaign-brand-font':
                            kit.fonts.split(',')[0] || undefined,
                        } as CSSProperties
                      }
                    >
                      Aa
                    </strong>
                    <span className="max-w-40 text-right text-sm">
                      {kit.style || profile.voice}
                    </span>
                  </span>
                )}
              </DialogTrigger>
              <DialogContent className="max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Edit {tile}</DialogTitle>
                  <DialogDescription>
                    Applies to new sketches and media, not finished posts.
                  </DialogDescription>
                </DialogHeader>
                <KitEditor
                  id={data.id}
                  kit={kit}
                  busy={busy}
                  refresh={refresh}
                />
              </DialogContent>
            </Dialog>
          ))}
        </div>
        {profile.photos.length > 0 && (
          <div className="mt-3 grid grid-cols-2 items-stretch gap-3 xl:grid-cols-4">
            {profile.photos.slice(0, 4).map((photo) => (
              <img
                key={photo.url}
                src={photo.url}
                width={400}
                height={200}
                alt={photo.shows}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="aspect-[2/1] w-full rounded-lg bg-muted object-cover"
              />
            ))}
          </div>
        )}
      </section>
    </section>
  );
}

export function BusinessSentence({
  profile,
}: {
  profile: NonNullable<IdeaBoard['profile']>;
}) {
  const sentence = `${profile.name} offers ${profile.what.text} to ${profile.who.text} who want to ${profile.why.text}.`;
  const parts = [
    { text: `${profile.name} offers` },
    { text: profile.what.text, highlight: true },
    { text: 'to' },
    { text: profile.who.text, highlight: true },
    { text: 'who want to' },
    { text: profile.why.text, highlight: true },
    { text: '.', punctuation: true },
  ];
  const groups = parts.map((part) => part.text.split(/\s+/));
  return (
    <>
      <span className="sr-only">{sentence}</span>
      <span aria-hidden="true">
        {parts.map(({ text, highlight, punctuation }, group) => {
          const Tag = highlight ? 'mark' : 'span';
          const offset = groups
            .slice(0, group)
            .reduce((total, words) => total + words.length, 0);
          return (
            <span key={group}>
              {group > 0 && !punctuation ? ' ' : ''}
              <Tag
                className={
                  highlight
                    ? 'rounded-lg bg-campaign-highlight px-1 text-campaign-ink motion-safe:animate-change'
                    : undefined
                }
                style={
                  highlight ? { animationDelay: `${offset * 40}ms` } : undefined
                }
              >
                {(groups[group] ?? [text]).map((word, index) => (
                  <span key={index}>
                    {index > 0 ? ' ' : ''}
                    <span
                      className="motion-safe:animate-change"
                      style={{ animationDelay: `${(offset + index) * 40}ms` }}
                    >
                      {word}
                    </span>
                  </span>
                ))}
              </Tag>
            </span>
          );
        })}
      </span>
    </>
  );
}
