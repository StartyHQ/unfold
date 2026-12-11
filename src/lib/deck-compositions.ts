export const compositions = [
  ['photo-cover', 'Full-bleed photo cover', 'cover'],
  ['statement', 'Big statement', null],
  ['photo-action', 'Call to action + photo', 'portrait'],
  ['divider-slide', 'Section divider', null],
  ['photo-split', 'Text + photo', 'portrait'],
  ['photo-icons', 'Icon rows + photo', 'portrait'],
  ['photo-grid', 'Photo grid with captions', 'square'],
  ['icon-cards', 'Cards with icons', null],
  ['bento', 'Bento with a feature image', 'square'],
  ['agenda', 'Agenda', null],
  ['process', 'Connected process', null],
  ['timeline', 'Timeline', null],
  ['before-after', 'Before / after', null],
  ['figures', 'Big numbers', null],
  ['chart', 'Chart', null],
  ['comparison', 'Comparison table', null],
  ['quotation', 'Quote', null],
  ['team', 'Team / logo wall', null],
] as const;

export type Composition = (typeof compositions)[number][0];
export const compositionInfo = (id?: Composition) =>
  compositions.find(([key]) => key === id);

export const imageCompositions: Composition[] = [
  'photo-cover',
  'photo-icons',
  'bento',
  'photo-split',
  'photo-grid',
  'photo-action',
];

export const deckImageCount = (slides: number) =>
  Math.min(8, Math.ceil(slides / 2));

export function planCompositions<
  T extends { composition?: Composition; layout: string },
>(rows: T[], withImages: boolean): (T & { composition: Composition })[] {
  const legacy: Record<string, Composition> = {
    title: 'statement',
    list: 'icon-cards',
    cards: 'icon-cards',
    numbers: 'figures',
    image: 'photo-split',
    timeline: 'timeline',
    quote: 'quotation',
    closing: 'divider-slide',
  };
  const plan = rows.map(
    (row) => row.composition ?? legacy[row.layout] ?? 'statement'
  );
  const count = withImages ? deckImageCount(rows.length) : 0;
  if (!count) {
    const alternate = [
      'statement',
      'icon-cards',
      'process',
      'before-after',
      'agenda',
      'divider-slide',
    ] as const;
    plan.forEach((id, index) => {
      if (compositionInfo(id)?.[2])
        plan[index] = alternate[index % alternate.length]!;
    });
  } else {
    const selected = plan.flatMap((id, index) =>
      compositionInfo(id)?.[2] ? [index] : []
    );
    const order = rows
      .map((_, index) => index)
      .sort((a, b) => {
        const rank = (i: number) =>
          (i === 0 || i === rows.length - 1 ? -2 : i % 2 ? -1 : 0) +
          (['chart', 'comparison', 'figures', 'quotation'].includes(plan[i]!)
            ? 4
            : 0);
        return rank(a) - rank(b);
      });
    const slots = new Set([...selected, ...order].slice(0, count));
    let next = 0;
    plan.forEach((id, index) => {
      if (slots.has(index)) {
        if (!compositionInfo(id)?.[2])
          plan[index] =
            index === 0
              ? 'photo-cover'
              : index === rows.length - 1
                ? 'photo-action'
                : imageCompositions[1 + (next++ % 4)]!;
      } else if (compositionInfo(id)?.[2])
        plan[index] = index === 0 ? 'statement' : 'icon-cards';
    });
  }
  const minimum = rows.length >= 8 ? 5 : rows.length >= 6 ? 4 : 0;
  const seen = new Set<Composition>();
  return rows.map((row, index) => {
    let id = plan[index]!;
    if (
      id === plan[index - 1] ||
      (index === rows.length - 1 && id === plan[0]) ||
      (seen.size < minimum && seen.has(id))
    ) {
      const candidates: readonly Composition[] = compositionInfo(id)?.[2]
        ? imageCompositions
        : ([
            'icon-cards',
            'bento',
            'process',
            'before-after',
            'agenda',
            'divider-slide',
            'statement',
          ].filter((key) => key !== 'bento') as Composition[]);
      id =
        candidates.find((key) => !seen.has(key) && key !== plan[index + 1]) ??
        candidates.find((key) => key !== plan[index - 1] && key !== plan[0]) ??
        id;
    }
    plan[index] = id;
    seen.add(id);
    return { ...row, composition: id };
  });
}
