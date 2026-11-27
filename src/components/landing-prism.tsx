export function LandingPrism() {
  return (
    <div
      aria-hidden="true"
      className="relative aspect-4/3 min-w-0 overflow-hidden rounded-3xl bg-landing-deep sm:rounded-4xl"
    >
      <svg
        viewBox="0 0 740 555"
        fill="none"
        className="absolute inset-0 size-full"
      >
        <defs>
          <radialGradient id="prism-field" cx=".76" cy=".25" r=".86">
            <stop stopColor="var(--landing-ocean)" />
            <stop offset="1" stopColor="var(--landing-deep)" />
          </radialGradient>
          <radialGradient id="prism-bloom">
            <stop stopColor="var(--landing-coral)" stopOpacity=".46" />
            <stop offset="1" stopColor="var(--landing-coral)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="prism-cool" x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="var(--landing-deep)" stopOpacity=".9" />
            <stop
              offset=".58"
              stopColor="var(--landing-ocean)"
              stopOpacity=".8"
            />
            <stop
              offset="1"
              stopColor="var(--landing-cyan)"
              stopOpacity=".62"
            />
          </linearGradient>
          <linearGradient id="prism-warm" x1="0" y1=".8" x2="1" y2=".1">
            <stop stopColor="var(--landing-coral)" stopOpacity=".95" />
            <stop
              offset=".33"
              stopColor="var(--landing-petal)"
              stopOpacity=".77"
            />
            <stop
              offset=".72"
              stopColor="var(--landing-ocean)"
              stopOpacity=".64"
            />
            <stop
              offset="1"
              stopColor="var(--landing-cyan)"
              stopOpacity=".37"
            />
          </linearGradient>
          <linearGradient id="prism-edge" x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="var(--landing-petal)" />
            <stop
              offset=".46"
              stopColor="var(--landing-paper)"
              stopOpacity=".22"
            />
            <stop offset="1" stopColor="var(--landing-cyan)" />
          </linearGradient>
          <pattern
            id="prism-grid"
            width="30"
            height="30"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M30 0H0v30"
              stroke="var(--landing-cyan)"
              strokeOpacity=".26"
            />
          </pattern>
          <pattern
            id="prism-reeds"
            width="13"
            height="310"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M.5 0v310"
              stroke="var(--landing-paper)"
              strokeOpacity=".2"
            />
            <path
              d="M3 0v310"
              stroke="var(--landing-deep)"
              strokeOpacity=".18"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        <path d="M0 0h740v555H0z" fill="url(#prism-field)" />
        <path d="M0 0h740v555H0z" fill="url(#prism-grid)" opacity=".56" />
        <ellipse cx="320" cy="379" rx="370" ry="215" fill="url(#prism-bloom)" />
        <path
          d="M0 469 740 275M0 486 740 292M86 555 740 383"
          stroke="var(--landing-cyan)"
          strokeOpacity=".23"
        />
        <g transform="matrix(.93 -.245 .39 .9 182 153)">
          <rect
            x="70"
            y="-23"
            width="366"
            height="279"
            rx="23"
            fill="url(#prism-cool)"
            stroke="url(#prism-edge)"
          />
          <rect
            x="65"
            y="-27"
            width="366"
            height="279"
            rx="23"
            stroke="var(--landing-cyan)"
            strokeOpacity=".62"
          />
          <path
            d="M94 2h112m-112 12h58m205 210h45v-50"
            stroke="var(--landing-paper)"
            strokeOpacity=".38"
          />
        </g>
        <g transform="matrix(.93 -.245 .39 .9 126 191)">
          <rect
            x="43"
            y="9"
            width="366"
            height="279"
            rx="23"
            fill="url(#prism-cool)"
            stroke="url(#prism-edge)"
          />
          <rect
            x="38"
            y="5"
            width="366"
            height="279"
            rx="23"
            stroke="var(--landing-cyan)"
            strokeOpacity=".7"
          />
          <rect
            x="49"
            y="16"
            width="344"
            height="257"
            rx="16"
            fill="url(#prism-grid)"
            opacity=".6"
          />
        </g>
        <g transform="matrix(.93 -.245 .39 .9 98 236)">
          <rect
            x="5"
            y="4"
            width="366"
            height="279"
            rx="23"
            fill="url(#prism-warm)"
            stroke="var(--landing-petal)"
            strokeOpacity=".7"
          />
          <rect
            width="366"
            height="279"
            rx="23"
            fill="url(#prism-warm)"
            stroke="url(#prism-edge)"
            strokeWidth="1.6"
          />
          <rect
            x="9"
            y="9"
            width="348"
            height="261"
            rx="16"
            fill="url(#prism-reeds)"
            stroke="var(--landing-paper)"
            strokeOpacity=".26"
          />
          <path
            d="M35 66V38h28m240 0h28v28m0 147v28h-28m-240 0H35v-28"
            stroke="var(--landing-paper)"
            strokeOpacity=".76"
          />
          <circle
            cx="183"
            cy="139"
            r="49"
            stroke="var(--landing-paper)"
            strokeOpacity=".42"
          />
          <circle
            cx="183"
            cy="139"
            r="64"
            stroke="var(--landing-paper)"
            strokeOpacity=".3"
            strokeDasharray="2 6"
          />
          <path
            d="M170 139h26m-13-13v26"
            stroke="var(--landing-paper)"
            strokeOpacity=".86"
          />
        </g>
        <path
          d="M33 63V33h30m614 0h30v30m0 429v30h-30m-614 0H33v-30"
          stroke="var(--landing-cyan)"
          strokeOpacity=".7"
        />
        <circle cx="44" cy="511" r="3" fill="var(--landing-petal)" />
        <circle cx="696" cy="44" r="3" fill="var(--landing-cyan)" />
      </svg>
    </div>
  );
}
