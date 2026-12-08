import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  FileCode2,
  FileImage,
  FileText,
  Image,
  Layers,
  Monitor,
  ScanLine,
  Smartphone,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { UnfoldMark } from '@/components/logo';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const setupPrompt =
  'Design one responsive web screen for Terrain, a trail guide for weekend hikers. Feature a route called Ridge Loop with a bold topographic illustration, clear distance and difficulty labels, and one primary action: View route. Use a warm paper background, plum ink, and coral accents. Return standalone HTML with inline CSS.';
const previewToggle =
  'hover:bg-sl-plum-light hover:text-sl-plum-text dark:hover:bg-sl-plum-light aria-pressed:bg-sl-plum-text aria-pressed:text-sl-plum aria-pressed:hover:bg-sl-plum-text aria-pressed:hover:text-sl-plum';

function CopySetupPrompt({ theme }: { theme: 'light' | 'dark' }) {
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const [manual, setManual] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  async function copy() {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(setupPrompt);
      setCopied(true);
    } catch {
      setCopied(false);
      setManual(true);
    } finally {
      setCopying(false);
    }
  }

  return (
    <>
      <Button
        ref={trigger}
        size="lg"
        variant="outline"
        className="border-ul-control bg-ul-paper hover:bg-ul-soft hover:text-ul-ink dark:bg-ul-paper dark:hover:bg-ul-soft"
        loading={copying}
        onClick={() => void copy()}
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        Copy setup prompt
      </Button>
      <span className="sl-copy-status" role="status">
        {copied
          ? 'Setup prompt copied. Paste it into the studio to try it.'
          : ''}
      </span>
      <Dialog open={manual} onOpenChange={setManual}>
        <DialogContent
          className="sl-site-popup ul-popup bg-ul-card text-ul-ink sm:max-w-lg"
          data-appearance={theme}
          finalFocus={trigger}
        >
          <DialogHeader>
            <DialogTitle>Copy the setup prompt</DialogTitle>
            <DialogDescription>
              Select and copy this text, then paste it into Unfold.
            </DialogDescription>
          </DialogHeader>
          <textarea
            aria-label="Setup prompt"
            className="min-h-40 w-full resize-y rounded-lg border bg-background p-3 text-sm leading-relaxed text-foreground"
            readOnly
            value={setupPrompt}
            onFocus={(event) => event.currentTarget.select()}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Contours({ variant = 1 }: { variant?: 1 | 2 }) {
  const mask = useId();
  return (
    <svg
      viewBox="0 0 420 320"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      role="img"
      aria-label="Abstract contour map of Ridge Loop"
      className="sl-contours"
    >
      <defs>
        <clipPath id={mask}>
          <path d="M0 0h420v320H0z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${mask})`}>
        <path
          className="sl-map-land"
          d="M-22 300 57 157 135 219 225 55 306 145 363 72l89 161v117Z"
        />
        <path
          className="sl-map-land-light"
          d="m-20 320 84-89 98 37 92-107 95 61 71-51v160Z"
        />
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            className="sl-map-line"
            vectorEffect="non-scaling-stroke"
            transform={`translate(${i * 17 - 70} ${i * 14 - 93})`}
            d="M-120 275C-39 187 46 254 115 190S128 68 216 64 323 163 376 137 412 66 471 53"
          />
        ))}
        <path
          className="sl-map-route"
          strokeDasharray={variant === 2 ? '0' : '5 6'}
          d="M64 244c39 14 72-2 100-20s34-59 65-79 70 20 102-12"
        />
        <circle className="sl-map-pin" cx="331" cy="133" r="7" />
      </g>
    </svg>
  );
}

function Terrain({ version }: { version: 1 | 2 }) {
  const [details, setDetails] = useState(false);
  const routeDetails = useId();
  return (
    <div className="sl-terrain" data-revision={version}>
      <div className="sl-terrain-header">
        <span>
          <ScanLine aria-hidden="true" /> Terrain
        </span>
        <span>Trail guide</span>
      </div>
      <div className="sl-terrain-layout">
        <div className="sl-terrain-copy">
          <p>Weekend trails</p>
          <strong>
            Take the
            <br /> scenic route.
          </strong>
          <span>Ridge Loop</span>
          <small>
            {version === 1 ? '6.4 km · Moderate' : 'Moderate · 6.4 km'}
          </small>
          <button
            type="button"
            className="sl-terrain-cta"
            aria-controls={routeDetails}
            aria-expanded={details}
            onClick={() => setDetails(!details)}
          >
            {details ? 'Hide route' : 'View route'}{' '}
            <ArrowUpRight aria-hidden="true" />
          </button>
          <p className="sl-route-details" id={routeDetails} hidden={!details}>
            Follow the ridge to the overlook, then return along the lower loop.
          </p>
        </div>
        <div className="sl-terrain-map">
          <Contours variant={version} />
        </div>
      </div>
    </div>
  );
}

export function LandingPreview() {
  const [device, setDevice] = useState<'web' | 'app'>('web');
  const [version, setVersion] = useState<1 | 2>(1);

  return (
    <figure id="preview" className="sl-preview" aria-labelledby="preview-label">
      <figcaption className="sl-preview-caption" id="preview-label">
        <span>
          <span className="sl-preview-dot" /> Product preview
        </span>
        <span>Illustrative example</span>
      </figcaption>
      <div className="sl-workbench">
        <div className="sl-window-bar">
          <div className="sl-window-title">
            <UnfoldMark className="size-3.5" />
            <span>Unfold</span>
          </div>
          <div
            className="sl-segments"
            role="group"
            aria-label="Preview viewport"
          >
            <Button
              size="sm"
              variant="ghost"
              className={previewToggle}
              aria-pressed={device === 'web'}
              onClick={() => setDevice('web')}
            >
              <Monitor aria-hidden="true" /> Web
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={previewToggle}
              aria-pressed={device === 'app'}
              onClick={() => setDevice('app')}
            >
              <Smartphone aria-hidden="true" /> App
            </Button>
          </div>
        </div>
        <div className="sl-window-body">
          <div className="sl-thread">
            <b>Conversation</b>
            <p>
              Design a trail guide with a featured route and a topographic
              illustration.
            </p>
            <span>
              <UnfoldMark className="size-3" />{' '}
              {version === 1 ? 'First design' : 'Map and layout revised'}
            </span>
          </div>
          <div className="sl-draft" data-device={device}>
            <div className="sl-draft-guide" aria-hidden="true" />
            <div className="sl-sheet">
              <Terrain version={version} />
            </div>
          </div>
        </div>
        <div className="sl-window-footer">
          <span>
            <Layers aria-hidden="true" /> Design versions
          </span>
          <div
            className="sl-segments"
            role="group"
            aria-label="Preview version"
          >
            <Button
              size="sm"
              variant="ghost"
              className={previewToggle}
              aria-pressed={version === 1}
              onClick={() => setVersion(1)}
            >
              V1
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={previewToggle}
              aria-pressed={version === 2}
              onClick={() => setVersion(2)}
            >
              V2
            </Button>
          </div>
        </div>
      </div>
      <div className="sl-preview-index" aria-hidden="true">
        <span>Example workspace</span>
        <span>Terrain / {device === 'web' ? 'Web' : 'App'}</span>
      </div>
    </figure>
  );
}

const chapters = [
  {
    id: 'describe',
    label: 'Describe',
    title: 'Start with one screen.',
    copy: 'Say what the screen is for, who it’s for, and what they should do first. Choose Web or App, attach a reference if you have one, or plan the design before asking for HTML.',
  },
  {
    id: 'shape',
    label: 'Refine',
    title: 'Revise without starting over.',
    copy: 'Keep the conversation going. Ask for a layout change or a new illustration, arrange the design and loose images on the canvas, and revisit earlier versions from your saved project.',
  },
  {
    id: 'export',
    label: 'Take it with you',
    title: 'Leave with a file.',
    copy: 'Download standalone HTML with CSS, copy the source, or export React. Use PNG, JPG, SVG, or PDF when you need a visual handoff rather than code.',
  },
] as const;

export function LandingChapters({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <section
      className="sl-workflow"
      id="workflow"
      aria-labelledby="workflow-title"
    >
      <div className="sl-wrap">
        <div className="sl-section-head">
          <p className="sl-section-label">The workflow</p>
          <h2 id="workflow-title">From brief to browser.</h2>
          <p className="sl-example-label">
            Illustrated with the Terrain example.
          </p>
        </div>
        <div className="sl-chapters">
          {chapters.map(({ id, label, title, copy }, i) => (
            <article key={id} className="sl-chapter" id={id}>
              <div className="sl-chapter-copy">
                <p className="sl-chapter-index">
                  <span>0{i + 1}</span> {label}
                </p>
                <h3>{title}</h3>
                <p className="sl-chapter-description">{copy}</p>
                {id === 'describe' ? (
                  <div className="sl-setup-action">
                    <CopySetupPrompt theme={theme} />
                  </div>
                ) : null}
              </div>
              <ChapterArt kind={id} />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ChapterArt({ kind }: { kind: (typeof chapters)[number]['id'] }) {
  if (kind === 'describe')
    return (
      <div className="sl-chapter-art sl-art-describe" aria-hidden="true">
        <div className="sl-brief-card">
          <span className="sl-art-title">
            <UnfoldMark className="size-4" /> New design
          </span>
          <p>Design a web screen for a weekend trail guide.</p>
          <div>
            <span>
              <Monitor /> Web
            </span>
            <span>Design</span>
          </div>
        </div>
      </div>
    );
  if (kind === 'shape')
    return (
      <div className="sl-chapter-art sl-art-shape" aria-hidden="true">
        <div className="sl-history-card">
          <span className="sl-art-title">
            <Layers /> Versions
          </span>
          <span>
            <b>V1</b> First layout
          </span>
          <span>
            <b>V2</b> Revised map <Check />
          </span>
        </div>
        <div className="sl-image-card">
          <Contours variant={2} />
          <span>Map illustration</span>
        </div>
      </div>
    );
  return (
    <div className="sl-chapter-art sl-art-export" aria-hidden="true">
      <div className="sl-export-card">
        <span className="sl-art-title">
          <ArrowDownToLine /> Export design
        </span>
        <span>
          <FileCode2 /> Standalone HTML <small>.html</small>
        </span>
        <span>
          <Code2 /> React <small>.jsx</small>
        </span>
        <span>
          <FileImage /> Image <small>.png</small>
        </span>
        <span>
          <FileText /> Document <small>.pdf</small>
        </span>
      </div>
    </div>
  );
}

const views = [
  {
    key: 'web',
    label: 'Web',
    title: 'Give a web screen its first shape.',
    copy: 'Sketch a landing page, a dashboard, or a single step in a flow. Review the layout in the workspace before carrying the HTML into your own tools.',
    icon: Monitor,
  },
  {
    key: 'app',
    label: 'App',
    title: 'Design for the small screen.',
    copy: 'Set the target to App to start with a phone-sized artboard. Refine what’s visible first, then open an enlarged prototype to review the result.',
    icon: Smartphone,
  },
  {
    key: 'images',
    label: 'Images',
    title: 'Put imagery where it belongs.',
    copy: 'Ask Unfold to generate an image for an empty slot, or add a generated image to the canvas as a loose asset. Download the original separately.',
    icon: Image,
  },
] as const;

type View = (typeof views)[number]['key'];

function ExplorerArt({ view }: { view: View }) {
  return (
    <div className="sl-explorer-art" data-view={view} aria-hidden="true">
      {view === 'web' && (
        <div className="sl-example-web">
          <span>Reading room</span>
          <strong>
            Make time
            <br /> for reading.
          </strong>
          <div className="sl-book">
            <span />
          </div>
          <small>Library / Browse</small>
        </div>
      )}
      {view === 'app' && (
        <div className="sl-example-app">
          <span>Daily notes</span>
          <strong>
            What’s on
            <br /> your mind?
          </strong>
          <span className="sl-note-lines">
            <i />
            <i />
            <i />
          </span>
          <small>New note</small>
        </div>
      )}
      {view === 'images' && (
        <div className="sl-example-images">
          <div>
            <Contours />
            <span>Illustration</span>
          </div>
          <span>
            <Image /> Image on canvas
          </span>
        </div>
      )}
    </div>
  );
}

export function LandingExplorer() {
  const [view, setView] = useState<View>('web');

  function move(by: number) {
    const index = views.findIndex(({ key }) => key === view);
    const next = views[(index + by + views.length) % views.length];
    if (next) setView(next.key);
  }

  return (
    <section
      className="sl-wrap sl-explorer"
      id="explore"
      aria-labelledby="explore-title"
    >
      <div className="sl-section-head">
        <p className="sl-section-label">Explore the studio</p>
        <h2 id="explore-title">What you can make.</h2>
        <p className="sl-example-label">Browse three illustrative examples.</p>
      </div>
      <Tabs
        value={view}
        onValueChange={(next) => {
          const match = views.find(({ key }) => key === next);
          if (match) setView(match.key);
        }}
      >
        <div className="sl-explorer-nav">
          <TabsList aria-label="Studio features" variant="line">
            {views.map(({ key, label, icon: Icon }) => (
              <TabsTrigger key={key} value={key}>
                <Icon aria-hidden="true" /> {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div
            className="sl-explorer-arrows"
            role="group"
            aria-label="Browse features"
          >
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous feature"
              onClick={() => move(-1)}
            >
              <ArrowLeft />
            </Button>
            <Button
              size="icon"
              variant="outline"
              aria-label="Next feature"
              onClick={() => move(1)}
            >
              <ArrowRight />
            </Button>
          </div>
        </div>
        {views.map(({ key, label, title, copy }) => (
          <TabsContent
            key={key}
            value={key}
            className="sl-explorer-panel motion-safe:animate-change"
          >
            <div className="sl-explorer-copy">
              <small>{label}</small>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
            <ExplorerArt view={key} />
          </TabsContent>
        ))}
      </Tabs>
      <span role="status" className="sr-only">
        {views.find(({ key }) => key === view)?.label} feature
      </span>
    </section>
  );
}
