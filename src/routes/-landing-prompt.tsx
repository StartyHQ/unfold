import { ArrowUpRight, Monitor, Pause, Play, Smartphone } from 'lucide-react';
import { useEffect, useState, type RefObject } from 'react';

import { Reveal } from '@/components/reveal';
import { Button } from '@/components/ui/button';
import { promptLimit } from '@/lib/design';
import { ReferenceWall } from './-landing-reference-art';

export type LandingTarget = 'web' | 'app';

const prompts = [
  'A weekend trail guide with a featured route and a topographic illustration.',
  'A booking screen for pottery wheel classes with two evening time slots.',
  'A landing page for a podcast about the quiet internet.',
  'A daily notes app with a quick capture button.',
];

function usePromptPlaceholder(active: boolean) {
  const [example, setExample] = useState(prompts[0]);
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!active || reduce.matches) return;
    let index = 0;
    let length = prompts[0]!.length;
    let deleting = true;
    let timer: number;
    function tick() {
      if (reduce.matches) return;
      const text = prompts[index]!;
      length += deleting ? -3 : 1;
      setExample(text.slice(0, Math.max(0, length)));
      if (deleting && length <= 0) {
        index = (index + 1) % prompts.length;
        length = 0;
        deleting = false;
      } else if (!deleting && length === text.length) {
        deleting = true;
        timer = window.setTimeout(tick, 2600);
        return;
      }
      timer = window.setTimeout(tick, deleting ? 18 : 38);
    }
    timer = window.setTimeout(tick, 2600);
    return () => window.clearTimeout(timer);
  }, [active]);
  return active ? example : prompts[0];
}

export function LandingPrompt({
  input,
  prompt,
  target,
  onPrompt,
  onTarget,
  onStart,
  starting,
  problem,
}: {
  input: RefObject<HTMLTextAreaElement | null>;
  prompt: string;
  target: LandingTarget;
  onPrompt: (prompt: string) => void;
  onTarget: (target: LandingTarget) => void;
  onStart: () => void;
  starting: boolean;
  problem: string;
}) {
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(false);
  const placeholder = usePromptPlaceholder(!focused && !prompt);

  return (
    <section className="ul-hero" aria-labelledby="hero-title">
      <div className="sl-wrap ul-hero-inner">
        <Reveal className="ul-hero-copy">
          <h1 id="hero-title">From prompt to prototype.</h1>
          <p className="ul-lede">
            Describe a web or app screen. Unfold turns it into an HTML prototype
            you can preview and revise.
          </p>
          <form
            className="ul-prompt"
            action="/studio"
            onSubmit={(event) => {
              event.preventDefault();
              if (!starting) onStart();
            }}
          >
            <label htmlFor="ul-prompt-input">
              What screen do you want to see?
            </label>
            <textarea
              id="ul-prompt-input"
              ref={input}
              rows={3}
              maxLength={promptLimit}
              value={prompt}
              placeholder={placeholder}
              aria-describedby={problem ? 'ul-prompt-error' : undefined}
              onChange={(event) => onPrompt(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  (event.ctrlKey || event.metaKey) &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <div className="ul-prompt-bar">
              <fieldset className="ul-target">
                <legend className="sr-only">Design for</legend>
                <label>
                  <input
                    className="sr-only"
                    type="radio"
                    name="landing-target"
                    checked={target === 'web'}
                    onChange={() => onTarget('web')}
                  />
                  <span>
                    <Monitor aria-hidden="true" /> Web
                  </span>
                </label>
                <label>
                  <input
                    className="sr-only"
                    type="radio"
                    name="landing-target"
                    checked={target === 'app'}
                    onChange={() => onTarget('app')}
                  />
                  <span>
                    <Smartphone aria-hidden="true" /> App
                  </span>
                </label>
              </fieldset>
              <Button
                type="submit"
                size="xl"
                className="bg-ul-blue text-ul-on-blue hover:bg-ul-blue-hover"
                loading={starting}
              >
                Build your design <ArrowUpRight aria-hidden="true" />
              </Button>
            </div>
          </form>
          {problem && (
            <p id="ul-prompt-error" role="alert" className="text-destructive">
              {problem}
            </p>
          )}
          <p className="ul-hero-note">
            <span>Free to start. Paid plans unlock downloads.</span>
            <a href="#examples">See examples</a>
          </p>
        </Reveal>
      </div>
      <ReferenceWall paused={paused} />
      <div className="wall-ctrl">
        <span className="wall-caption">Illustrative examples</span>
        <Button
          variant="outline"
          className="wall-pause border-ul-control bg-ul-card/90 text-ul-ink hover:bg-ul-card hover:text-ul-ink"
          aria-pressed={paused}
          aria-controls="ul-wall"
          onClick={() => setPaused(!paused)}
        >
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {paused ? 'Play motion' : 'Pause motion'}
        </Button>
      </div>
    </section>
  );
}
