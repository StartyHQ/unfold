import { useState } from 'react';

import { GalleryFilters, TemplateCard } from '@/components/studio/gallery';
import { filterDesignIdeas, type DesignIdea } from '@/lib/design-ideas';

const groups = [
  {
    id: 'format',
    label: 'Idea format',
    options: [
      { value: 'desktop', label: 'Desktop' },
      { value: 'mobile', label: 'Mobile' },
    ],
  },
];

export function InspirationGallery({
  onUse,
}: {
  onUse: (idea: DesignIdea) => void;
}) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const ideas = filterDesignIdeas(query, filters.format);

  return (
    <section
      aria-labelledby="inspiration"
      className="min-w-0 border-t border-sky-line/70 pt-7 sm:pt-9"
    >
      <h2
        id="inspiration"
        tabIndex={-1}
        className="scroll-mt-6 font-display text-4xl leading-none font-light tracking-[-0.06em] focus-visible:outline-ring sm:text-5xl"
      >
        Inspiration gallery
      </h2>
      <p className="mt-2 mb-5 text-sm text-muted-foreground">
        Browse concept previews. Pick an idea to start an editable prompt.
      </p>
      <p role="status" className="sr-only">
        {ideas.length} {ideas.length === 1 ? 'idea' : 'ideas'} found
      </p>
      <GalleryFilters
        query={query}
        onQueryChange={setQuery}
        placeholder="Search design ideas"
        groups={groups}
        value={filters}
        onValueChange={setFilters}
        results={ideas.length}
      >
        <ul className="grid grid-cols-2 items-stretch gap-x-4 gap-y-5 sm:gap-x-6 sm:gap-y-7 lg:grid-cols-3">
          {ideas.map((idea) => (
            <li key={idea.id} className="min-w-0">
              <TemplateCard
                kind="concept"
                title={idea.title}
                description={idea.description}
                cover={{
                  src: `/images/idea-${idea.id}.svg`,
                  width: 640,
                  height: 480,
                  alt: idea.imageAlt,
                }}
                tag={idea.genre}
                aria-label={`Use idea: ${idea.title}, ${idea.genre}`}
                onClick={() => onUse(idea)}
                className="h-full bg-card/85 ring-1 ring-border hover:bg-card hover:ring-sky-line focus-visible:ring-3 focus-visible:ring-ring"
              />
            </li>
          ))}
        </ul>
      </GalleryFilters>
    </section>
  );
}
