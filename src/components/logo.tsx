function UnfoldMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      className={className}
      fill="currentColor"
    >
      <path d="M10 4H30L44 18V38A6 6 0 0 1 38 44H10A6 6 0 0 1 4 38V10A6 6 0 0 1 10 4Z" />
      <path d="M30 4L44 18H34A4 4 0 0 1 30 14Z" fill="var(--unfold-fold)" />
    </svg>
  );
}

function Logo() {
  return (
    <span className="inline-flex items-center">
      <UnfoldMark className="unfold-rail-mark size-6 text-primary" />
      <span data-slot="name" className="unfold-wordmark">
        <span className="sr-only">Unfold</span>
        <img
          className="unfold-logo-light"
          src="/images/unfold-landing/unfold-logo-blue.svg"
          width={538}
          height={136}
          alt=""
        />
        <img
          className="unfold-logo-dark"
          src="/images/unfold-landing/unfold-logo-blue-reversed.svg"
          width={538}
          height={136}
          alt=""
        />
      </span>
    </span>
  );
}

export { Logo, UnfoldMark };
