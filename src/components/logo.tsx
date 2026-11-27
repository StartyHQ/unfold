function SightlineMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="5 5 22 22"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="square"
      strokeLinejoin="round"
    >
      <path d="M23 8h-8l-4 4 4 4h3l4 4-4 4h-9" />
      <path d="M8 8v4m16 8v4" />
    </svg>
  );
}

function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <SightlineMark className="size-5 text-primary" />
      <span
        data-slot="name"
        className="font-heading text-xl font-bold tracking-tight"
      >
        Sightline
      </span>
    </span>
  );
}

export { Logo, SightlineMark };
