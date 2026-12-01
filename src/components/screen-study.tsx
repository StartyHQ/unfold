export function ScreenStudy() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <svg
        viewBox="0 0 920 760"
        width="920"
        height="760"
        role="img"
        aria-label="Illustration of a sculpted interface with a raised control"
        fill="none"
        className="absolute top-1/2 left-1/2 h-auto w-full max-w-[72rem] -translate-x-1/2 -translate-y-1/2"
      >
        <defs>
          <linearGradient id="study-metal" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--sl-stage-ink)" />
            <stop offset=".16" stopColor="var(--unfold-pink)" />
            <stop offset=".66" stopColor="var(--sl-plum)" />
            <stop offset="1" stopColor="var(--unfold-pink)" />
          </linearGradient>
          <linearGradient id="study-face" x1="0" y1="0" x2="1" y2=".92">
            <stop stopColor="var(--unfold-pink)" />
            <stop offset=".56" stopColor="var(--sl-stage)" />
            <stop offset="1" stopColor="var(--unfold-pink)" />
          </linearGradient>
          <linearGradient id="study-screen" x1="0" y1=".1" x2="1" y2="1">
            <stop stopColor="var(--sl-plum)" />
            <stop offset=".73" stopColor="var(--sl-stage)" />
            <stop offset="1" stopColor="var(--sl-plum)" />
          </linearGradient>
          <linearGradient id="study-enamel" x1="0" y1="0" x2=".82" y2="1">
            <stop stopColor="var(--sl-stage-ink)" />
            <stop offset=".48" stopColor="var(--unfold-pink)" />
            <stop offset="1" stopColor="var(--sl-stage)" />
          </linearGradient>
          <linearGradient id="study-enamel-edge" x1="0" y1="0" x2="1" y2=".65">
            <stop stopColor="var(--sl-stage-edge)" />
            <stop offset=".54" stopColor="var(--sl-plum)" />
            <stop offset="1" stopColor="var(--sl-stage-edge)" />
          </linearGradient>
          <radialGradient id="study-bounce">
            <stop stopColor="var(--unfold-pink)" stopOpacity=".29" />
            <stop offset="1" stopColor="var(--unfold-pink)" stopOpacity="0" />
          </radialGradient>
          <pattern
            id="study-machining"
            width="3"
            height="3"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 .5h3"
              stroke="var(--sl-stage-ink)"
              strokeOpacity=".22"
            />
          </pattern>
          <filter
            id="study-shadow"
            x="-20%"
            y="-25%"
            width="150%"
            height="165%"
          >
            <feGaussianBlur stdDeviation="25" />
          </filter>
          <filter
            id="control-shadow"
            x="-20%"
            y="-60%"
            width="145%"
            height="240%"
          >
            <feGaussianBlur stdDeviation="13" />
          </filter>
        </defs>

        <ellipse
          cx="547"
          cy="537"
          rx="350"
          ry="172"
          fill="url(#study-bounce)"
        />
        <g transform="matrix(.94 -.32 .53 .82 84 246)">
          <rect
            x="18"
            y="49"
            width="591"
            height="442"
            rx="55"
            fill="var(--sl-plum)"
            filter="url(#study-shadow)"
          />
          <rect
            x="10"
            y="32"
            width="580"
            height="432"
            rx="45"
            fill="url(#study-metal)"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".52"
          />
          <rect
            x="4"
            y="25"
            width="580"
            height="432"
            rx="45"
            fill="var(--sl-plum)"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".83"
          />
          <path
            d="M52 447h481c20 0 36-15 36-37"
            stroke="var(--unfold-pink)"
            strokeWidth="2"
          />
          <rect
            x="5"
            y="12"
            width="580"
            height="432"
            rx="45"
            fill="url(#study-metal)"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".75"
          />
          <rect
            width="580"
            height="432"
            rx="45"
            fill="url(#study-face)"
            stroke="var(--sl-stage-ink)"
            strokeWidth="1.5"
          />
          <rect
            x="3"
            y="3"
            width="574"
            height="426"
            rx="42"
            fill="url(#study-machining)"
            opacity=".45"
          />
          <rect
            x="23"
            y="24"
            width="534"
            height="384"
            rx="30"
            fill="url(#study-screen)"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".63"
          />
          <rect
            x="29"
            y="30"
            width="522"
            height="372"
            rx="25"
            stroke="var(--sl-plum)"
            strokeWidth="2"
          />
          <path
            d="M30 95h520M171 96v305"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".55"
          />
          <rect
            x="53"
            y="50"
            width="91"
            height="21"
            rx="7"
            fill="var(--sl-stage-ink)"
            fillOpacity=".51"
          />
          <path
            d="M497 61h5m9 0h5m9 0h5"
            stroke="var(--sl-stage-ink)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M54 132h79m-79 24h56m-56 24h69m-69 24h49m-49 143h72m-72 22h54"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".53"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect
            x="197"
            y="120"
            width="326"
            height="145"
            rx="16"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".62"
          />
          <path
            d="M197 241h326m-296-98h117m-117 19h75m-75 19h96"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".54"
          />
          <path
            d="M406 242v-34h34v34m12 0v-65h34v65"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".73"
          />
          <rect
            x="197"
            y="282"
            width="326"
            height="92"
            rx="17"
            fill="var(--sl-plum)"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".55"
          />
          <rect
            x="208"
            y="292"
            width="304"
            height="72"
            rx="12"
            stroke="var(--unfold-pink)"
            strokeOpacity=".58"
          />
          <rect
            x="212"
            y="281"
            width="306"
            height="79"
            rx="20"
            fill="var(--sl-plum)"
            filter="url(#control-shadow)"
          />
          <ellipse
            cx="353"
            cy="327"
            rx="176"
            ry="85"
            fill="url(#study-bounce)"
          />
        </g>
        <g transform="matrix(.94 -.32 .53 .82 370 348)">
          <rect
            x="6"
            y="16"
            width="320"
            height="84"
            rx="17"
            fill="url(#study-enamel-edge)"
            stroke="var(--unfold-pink)"
          />
          <rect
            width="320"
            height="84"
            rx="17"
            fill="url(#study-enamel)"
            stroke="var(--sl-stage-ink)"
            strokeWidth="1.5"
          />
          <rect
            x="4"
            y="4"
            width="312"
            height="76"
            rx="13"
            stroke="var(--sl-stage-ink)"
            strokeOpacity=".44"
          />
          <path
            d="M122 42h76m-14-14 14 14-14 14"
            stroke="var(--sl-plum)"
            strokeOpacity=".82"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}
