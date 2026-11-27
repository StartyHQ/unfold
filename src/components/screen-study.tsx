export function ScreenStudy({
  fit = 'landing',
}: {
  fit?: 'landing' | 'panel';
}) {
  return (
    <div className="landing-atmosphere pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <svg
        viewBox="0 0 920 760"
        width="920"
        height="760"
        role="img"
        aria-label="Illustration of a sculpted sky-blue interface with a hot-pink button lifted from its surface"
        fill="none"
        className={
          fit === 'landing'
            ? 'absolute top-[clamp(3rem,14svh,8rem)] right-[-30%] h-auto w-[152%] max-w-none sm:top-[4svh] sm:right-[-16%] sm:w-[110%] lg:top-1/2 lg:right-[-4%] lg:w-[73%] lg:-translate-y-1/2'
            : 'absolute top-1/2 left-1/2 h-auto w-full max-w-none -translate-x-1/2 -translate-y-1/2 md:w-[112%]'
        }
      >
        <defs>
          <linearGradient id="study-metal" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--landing-glint)" />
            <stop offset=".16" stopColor="var(--landing-sky)" />
            <stop offset=".66" stopColor="var(--landing-deep)" />
            <stop offset="1" stopColor="var(--landing-sky)" />
          </linearGradient>
          <linearGradient id="study-face" x1="0" y1="0" x2="1" y2=".92">
            <stop stopColor="var(--landing-sky)" />
            <stop offset=".56" stopColor="var(--landing-sky-shadow)" />
            <stop offset="1" stopColor="var(--landing-sky)" />
          </linearGradient>
          <linearGradient id="study-screen" x1="0" y1=".1" x2="1" y2="1">
            <stop stopColor="var(--landing-deep)" />
            <stop offset=".73" stopColor="var(--landing-sky-shadow)" />
            <stop offset="1" stopColor="var(--landing-deep)" />
          </linearGradient>
          <linearGradient id="study-enamel" x1="0" y1="0" x2=".82" y2="1">
            <stop stopColor="var(--landing-petal)" />
            <stop offset=".48" stopColor="var(--landing-pink)" />
            <stop offset="1" stopColor="var(--primary)" />
          </linearGradient>
          <linearGradient id="study-enamel-edge" x1="0" y1="0" x2="1" y2=".65">
            <stop stopColor="var(--landing-pink-edge)" />
            <stop offset=".54" stopColor="var(--landing-deep)" />
            <stop offset="1" stopColor="var(--landing-pink-edge)" />
          </linearGradient>
          <radialGradient id="study-bounce">
            <stop stopColor="var(--landing-pink)" stopOpacity=".29" />
            <stop offset="1" stopColor="var(--landing-pink)" stopOpacity="0" />
          </radialGradient>
          <pattern
            id="study-machining"
            width="3"
            height="3"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 .5h3"
              stroke="var(--landing-glint)"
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
            fill="var(--landing-deep)"
            filter="url(#study-shadow)"
          />
          <rect
            x="10"
            y="32"
            width="580"
            height="432"
            rx="45"
            fill="url(#study-metal)"
            stroke="var(--landing-glint)"
            strokeOpacity=".52"
          />
          <rect
            x="4"
            y="25"
            width="580"
            height="432"
            rx="45"
            fill="var(--landing-deep)"
            stroke="var(--landing-glint)"
            strokeOpacity=".83"
          />
          <path
            d="M52 447h481c20 0 36-15 36-37"
            stroke="var(--landing-sky)"
            strokeWidth="2"
          />
          <rect
            x="5"
            y="12"
            width="580"
            height="432"
            rx="45"
            fill="url(#study-metal)"
            stroke="var(--landing-glint)"
            strokeOpacity=".75"
          />
          <rect
            width="580"
            height="432"
            rx="45"
            fill="url(#study-face)"
            stroke="var(--landing-glint)"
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
            stroke="var(--landing-glint)"
            strokeOpacity=".63"
          />
          <rect
            x="29"
            y="30"
            width="522"
            height="372"
            rx="25"
            stroke="var(--landing-deep)"
            strokeWidth="2"
          />
          <path
            d="M30 95h520M171 96v305"
            stroke="var(--landing-glint)"
            strokeOpacity=".55"
          />
          <rect
            x="53"
            y="50"
            width="91"
            height="21"
            rx="7"
            fill="var(--landing-glint)"
            fillOpacity=".51"
          />
          <path
            d="M497 61h5m9 0h5m9 0h5"
            stroke="var(--landing-glint)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M54 132h79m-79 24h56m-56 24h69m-69 24h49m-49 143h72m-72 22h54"
            stroke="var(--landing-glint)"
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
            stroke="var(--landing-glint)"
            strokeOpacity=".62"
          />
          <path
            d="M197 241h326m-296-98h117m-117 19h75m-75 19h96"
            stroke="var(--landing-glint)"
            strokeOpacity=".54"
          />
          <path
            d="M406 242v-34h34v34m12 0v-65h34v65"
            stroke="var(--landing-glint)"
            strokeOpacity=".73"
          />
          <rect
            x="197"
            y="282"
            width="326"
            height="92"
            rx="17"
            fill="var(--landing-deep)"
            stroke="var(--landing-glint)"
            strokeOpacity=".55"
          />
          <rect
            x="208"
            y="292"
            width="304"
            height="72"
            rx="12"
            stroke="var(--landing-pink)"
            strokeOpacity=".58"
          />
          <rect
            x="212"
            y="281"
            width="306"
            height="79"
            rx="20"
            fill="var(--landing-deep)"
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
            stroke="var(--landing-pink)"
          />
          <rect
            width="320"
            height="84"
            rx="17"
            fill="url(#study-enamel)"
            stroke="var(--landing-petal)"
            strokeWidth="1.5"
          />
          <rect
            x="4"
            y="4"
            width="312"
            height="76"
            rx="13"
            stroke="var(--landing-petal)"
            strokeOpacity=".44"
          />
          <path
            d="M122 42h76m-14-14 14 14-14 14"
            stroke="var(--landing-deep)"
            strokeOpacity=".82"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
      {fit === 'landing' && (
        <div aria-hidden="true" className="landing-veil absolute inset-0" />
      )}
    </div>
  );
}
