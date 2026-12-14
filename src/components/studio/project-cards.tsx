import { Link } from '@tanstack/react-router';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function ProjectGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3">
      {children}
    </div>
  );
}

type ProjectDestination =
  | { to: '/studio/design/$designId'; params: { designId: string } }
  | { to: '/studio/campaigns/$campaignId'; params: { campaignId: string } }
  | {
      to: '/studio/presentations/$presentationId';
      params: { presentationId: string };
    };

export function ProjectCard({
  link,
  cover,
  icon: Icon,
  title,
  date,
}: {
  link: ProjectDestination;
  cover: ReactNode;
  icon: LucideIcon;
  title: string;
  date?: string | null;
}) {
  return (
    <Link
      {...link}
      className="sight-project-card overflow-hidden rounded-xl border bg-card focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="sight-project-cover relative aspect-video overflow-hidden border-b bg-muted">
        {cover}
      </div>
      <div className="flex min-w-0 items-center gap-2 px-3 py-3">
        <Icon
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <span
          className="min-w-0 flex-1 truncate text-sm font-medium"
          title={title}
        >
          {title}
        </span>
        {date ? (
          <time
            dateTime={date}
            className="shrink-0 text-xs text-muted-foreground"
          >
            {date.slice(0, 10)}
          </time>
        ) : null}
      </div>
    </Link>
  );
}
