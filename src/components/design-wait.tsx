import { cn } from 'cn';
import { Circle, Diamond, Triangle } from 'lucide-react';
import { useEffect, useState } from 'react';

import { SightlineMark } from '@/components/logo';
import { Button } from '@/components/ui/button';

const shapes = [Circle, Diamond, Triangle] as const;
const names = ['circle', 'diamond', 'triangle'] as const;
const baseDeck = [0, 1, 2, 0, 1, 2] as const;

export function DesignWait({
  title = 'Generating your mockup',
  description = 'You can leave this page and find the result in your recent designs.',
}: { title?: string; description?: string } = {}) {
  const [playing, setPlaying] = useState(false);
  return (
    <div data-boo-working className="motion-safe:animate-change">
      <div
        className="relative mx-auto grid size-35 place-items-center"
        aria-hidden="true"
      >
        <div className="absolute size-30 rotate-18 rounded-3xl border border-sky-line" />
        <div className="absolute size-25 -rotate-32 rounded-2xl border-2 border-signal motion-safe:animate-sight-orbit" />
        <SightlineMark className="size-11 text-primary" />
      </div>
      <p role="status" className="mt-4 text-xl font-semibold">
        {title}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <Button
        size="lg"
        variant="outline"
        className="mt-5 bg-card"
        aria-expanded={playing}
        onClick={() => setPlaying((current) => !current)}
      >
        {playing ? 'Hide game' : 'Play Shape Match'}
      </Button>
      {playing && <ShapeMatch />}
    </div>
  );
}

function newDeck() {
  const cards = [...baseDeck];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = cards[i];
    const b = cards[j];
    if (a !== undefined && b !== undefined) [cards[i], cards[j]] = [b, a];
  }
  return cards;
}

function ShapeMatch() {
  const [cards, setCards] = useState(newDeck);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const won = matched.length === cards.length;

  useEffect(() => {
    if (open.length !== 2) return;
    const timer = window.setTimeout(() => setOpen([]), 750);
    return () => window.clearTimeout(timer);
  }, [open]);

  function flip(index: number) {
    if (open.length > 1 || open.includes(index) || matched.includes(index))
      return;
    const first = open[0];
    if (first === undefined) {
      setOpen([index]);
      return;
    }
    setMoves(moves + 1);
    if (cards[first] === cards[index]) {
      setMatched([...matched, first, index]);
      setOpen([]);
    } else {
      setOpen([first, index]);
    }
  }

  return (
    <section
      aria-label="Shape Match"
      className="mx-auto mt-4 max-w-64 rounded-xl border bg-card p-3"
    >
      <p role="status" className="mb-2 text-sm text-muted-foreground">
        {won
          ? `All pairs found in ${moves} moves.`
          : `Find the three matching pairs. ${moves} moves.`}
      </p>
      <div className="grid grid-cols-3 items-stretch gap-1.5">
        {cards.map((shape, index) => {
          const Icon = shapes[shape];
          const found = matched.includes(index);
          const visible = found || open.includes(index);
          return (
            <button
              key={index}
              type="button"
              aria-label={`Tile ${index + 1}: ${visible ? names[shape] : 'face down'}${found ? ', matched' : ''}`}
              aria-disabled={found || visible || open.length > 1}
              onClick={() => flip(index)}
              className={cn(
                'grid h-11 place-items-center rounded-md border bg-secondary font-medium text-secondary-foreground outline-none hover:border-sky-line focus-visible:ring-2 focus-visible:ring-ring',
                {
                  'bg-accent': found,
                  'border-primary text-primary': visible && !found,
                }
              )}
            >
              {visible ? (
                <Icon className="size-5" aria-hidden="true" />
              ) : (
                <span aria-hidden="true">?</span>
              )}
            </button>
          );
        })}
      </div>
      {won && (
        <Button
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={() => {
            setCards(newDeck());
            setMatched([]);
            setOpen([]);
            setMoves(0);
          }}
        >
          Play again
        </Button>
      )}
    </section>
  );
}
