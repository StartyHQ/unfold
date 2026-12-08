// Original illustrative screen artwork adapted from unfold-landing.zip.
const columns = [
  <>
    <div className="ex ex-terrain">
      <svg className="topo">
        <use href="#ul-topo" />
      </svg>
      <div className="topbar">
        <span>Terrain</span>
        <span>Weekend trails</span>
      </div>
      <div className="h4">Take the scenic route.</div>
      <div className="route">
        <div>
          <b>Ridge Loop</b>
          <span>6.4 km · Moderate</span>
        </div>
        <i>View route</i>
      </div>
    </div>
    <div className="ex ex-notes">
      <div className="bar">
        <span>9:41</span>
        <span>Daily notes</span>
      </div>
      <div className="h4">What’s on your mind?</div>
      <div className="n">
        <b>Market list</b>
        <span>Figs, sourdough, oat milk</span>
      </div>
      <div className="n">
        <b>Sunday call</b>
        <span>Ask about the cabin dates</span>
      </div>
      <div className="n">
        <b>Idea</b>
        <span>A walking tour of the old docks</span>
      </div>
      <div className="fab">New note</div>
    </div>
    <div className="ex ex-menu">
      <div className="h4">Oat &amp; Ember</div>
      <p className="s">Breakfast till two</p>
      <div className="row">
        Shakshuka <span>14</span>
      </div>
      <div className="row">
        Rye pancakes <span>12</span>
      </div>
      <div className="row">
        Smoked trout toast <span>16</span>
      </div>
      <span className="chip">Book a table</span>
    </div>
    <div className="ex ex-folio">
      <div className="top">
        <span>Mira Okafor</span>
        <span>Work · About</span>
      </div>
      <div className="h4">Type &amp; identity for small brands.</div>
      <div className="grid">
        <i style={{ background: 'var(--ul-art-wall-1)' }}></i>
        <i style={{ background: 'var(--ul-art-wall-2)' }}></i>
        <i style={{ background: 'var(--ul-art-wall-3)' }}></i>
        <i style={{ background: 'var(--ul-art-wall-4)' }}></i>
      </div>
    </div>
  </>,
  <>
    <div className="ex ex-dash">
      <div className="top">
        Revenue <span>Sample data</span>
      </div>
      <div className="big">$18,420</div>
      <div className="delta">+12.4% vs last week</div>
      <div className="bars">
        <i style={{ height: '40%' }}></i>
        <i style={{ height: '58%' }}></i>
        <i style={{ height: '46%' }}></i>
        <i style={{ height: '72%' }}></i>
        <i className="hi" style={{ height: '92%' }}></i>
        <i style={{ height: '64%' }}></i>
        <i style={{ height: '50%' }}></i>
      </div>
      <div className="days">
        <span>M</span>
        <span>T</span>
        <span>W</span>
        <span>T</span>
        <span>F</span>
        <span>S</span>
        <span>S</span>
      </div>
    </div>
    <div className="ex ex-read">
      <div className="topbar">
        <span>Reading room</span>
        <span>Library</span>
      </div>
      <div className="h4">Make time for reading.</div>
      <div className="shelf">
        <i style={{ height: '86%', background: 'var(--ul-art-wall-5)' }}></i>
        <i style={{ height: '70%', background: 'var(--ul-art-wall-6)' }}></i>
        <i style={{ height: '96%', background: 'var(--ul-art-wall-7)' }}></i>
        <i style={{ height: '64%', background: 'var(--ul-art-wall-8)' }}></i>
        <i style={{ height: '80%', background: 'var(--ul-art-wall-9)' }}></i>
        <i style={{ height: '90%', background: 'var(--ul-art-wall-10)' }}></i>
      </div>
      <span className="chip">Library / Browse</span>
    </div>
    <div className="ex ex-weather">
      <div className="city">Lisbon</div>
      <div className="temp">21°</div>
      <div className="cond">Mostly sunny</div>
      <div className="weather-sun"></div>
      <div className="hours">
        <span>
          Now<b>21°</b>
        </span>
        <span>
          2pm<b>23°</b>
        </span>
        <span>
          4pm<b>22°</b>
        </span>
        <span>
          6pm<b>19°</b>
        </span>
      </div>
    </div>
    <div className="ex ex-pod">
      <div className="topbar">
        <span>Slow Signal</span>
        <span>Ep. 42</span>
      </div>
      <div className="h4">The quiet internet</div>
      <div className="player">
        <i></i>
        <div className="wave"></div>
        <span>38:12</span>
      </div>
    </div>
  </>,
  <>
    <div className="ex ex-poster">
      <div className="h4">Night market</div>
      <div className="dots"></div>
      <div className="meta">
        <span>Fri 8 pm</span>
        <span>Pier 4</span>
      </div>
    </div>
    <div className="ex ex-recipe">
      <div className="img"></div>
      <div className="body">
        <div className="h4">Miso butter noodles</div>
        <div className="meta">
          <span className="chip">20 min</span>
          <span className="chip">Serves 2</span>
        </div>
      </div>
    </div>
    <div className="ex ex-price">
      <div className="topbar">
        <span>Kiln &amp; Co.</span>
        <span>Classes</span>
      </div>
      <div className="h4">Book a wheel class</div>
      <div className="plans">
        <div className="plan">
          Tuesday<b>6 pm</b>
          <hr />
          Wheel basics
          <br />4 spots left
        </div>
        <div className="plan on">
          Thursday<b>7 pm</b>
          <hr />
          Glazing night
          <br />2 spots left
        </div>
      </div>
    </div>
    <div className="ex ex-run">
      <div className="topbar">
        <span>Stride</span>
        <span>Today</span>
      </div>
      <div className="h4">Riverside loop</div>
      <div className="ring">
        <div>5.2 km</div>
      </div>
      <div className="stats">
        <span>
          <b>28:40</b>Time
        </span>
        <span>
          <b>5'31"</b>Pace
        </span>
        <span>
          <b>312</b>kcal
        </span>
      </div>
    </div>
  </>,
  <>
    <div className="ex ex-travel">
      <div className="img"></div>
      <div className="body">
        <div className="h4">Lisbon to Porto</div>
        <div className="leg">
          <span>Sat 14 Jun</span>
          <span>2 h 49 m</span>
        </div>
        <div className="cta">Choose seats</div>
      </div>
    </div>
    <div className="ex ex-onb">
      <div className="blob"></div>
      <div className="h4">Welcome to Tidy</div>
      <p>Ten minutes a day, one room at a time.</p>
      <div className="cta">Get started</div>
    </div>
    <div className="ex ex-blog">
      <div className="topbar">
        <span>Field notes</span>
        <span>Archive</span>
      </div>
      <div className="h4">What a year of slow mornings taught me</div>
      <div className="lines">
        <i></i>
        <i style={{ width: '92%' }}></i>
        <i style={{ width: '80%' }}></i>
        <i style={{ width: '88%' }}></i>
      </div>
      <div className="sub-form">
        <span>you@example.com</span>
        <b>Subscribe</b>
      </div>
    </div>
    <div className="ex ex-studio">
      <div className="top">
        <span>Field &amp; Fern</span>
        <span>Gardens</span>
      </div>
      <div className="h4">Planted slowly.</div>
      <div className="pics">
        <i></i>
        <i></i>
      </div>
    </div>
  </>,
];

const durations = ['52s', '44s', '58s', '48s'];

export function ReferenceWall({ paused }: { paused: boolean }) {
  return (
    <div className="wall" id="ul-wall" data-paused={paused} aria-hidden="true">
      <svg width="0" height="0" className="absolute">
        <symbol
          id="ul-topo"
          viewBox="0 0 240 300"
          preserveAspectRatio="xMidYMid slice"
        >
          <g
            fill="none"
            stroke="var(--ul-art-wall-11)"
            strokeWidth="1.2"
            opacity=".55"
          >
            <path d="M120 300c10-40 70-30 90-80s-20-90 30-120" />
            <path d="M90 300c14-52 86-38 104-96s-26-100 46-130" />
            <path d="M60 300c18-62 104-48 118-112S146 70 240 40" />
            <path d="M30 300c24-74 120-58 132-128S126 56 240 18" />
            <path d="M0 290c30-86 138-68 146-144S110 36 230 0" />
            <path d="M0 250c30-80 116-70 120-136S92 22 190 0" />
            <path d="M0 206c28-70 96-66 96-122S78 12 150 0" />
            <ellipse cx="196" cy="214" rx="18" ry="11" />
            <ellipse cx="196" cy="214" rx="34" ry="22" />
          </g>
        </symbol>
      </svg>
      <div className="wall-tilt">
        {columns.map((column, index) => (
          <div className="col" key={durations[index]}>
            <div className="track">
              {column}
              {column}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const cards = [
  {
    className: 'fl near f-trail',
    depth: 1,
    target: 'web',
    prompt:
      'A weekend trail guide with three featured routes and a mountain sunset illustration.',
    label: 'Use the prompt: A weekend trail guide with three featured routes',
    art: (
      <span className="card c-trail" aria-hidden="true">
        <span className="photo">
          <svg viewBox="0 0 100 220" preserveAspectRatio="xMidYMid slice">
            <circle cx="58" cy="70" r="16" fill="var(--ul-art-night-1)" />
            <path
              d="M-10 230V128L22 92 44 116 70 80 110 128V230Z"
              fill="var(--ul-art-night-2)"
            />
            <path
              d="M-10 230V150L30 120 56 142 80 124 110 150V230Z"
              fill="var(--ul-art-night-3)"
            />
            <path
              d="M-10 230V178C20 166 50 172 110 160V230Z"
              fill="var(--ul-art-night-4)"
            />
          </svg>
        </span>
        <span className="body">
          <span className="t">Three trails for this weekend</span>
          <span className="trail-rows">
            <span className="trail-row">
              01
              <span>
                <b>Ridge Loop</b>
                <i style={{ width: '70%' }}></i>
              </span>
            </span>
            <span className="trail-row">
              02
              <span>
                <b>Cedar Falls</b>
                <i style={{ width: '52%' }}></i>
              </span>
            </span>
            <span className="trail-row">
              03
              <span>
                <b>Lantern Bay</b>
                <i style={{ width: '62%' }}></i>
              </span>
            </span>
          </span>
        </span>
      </span>
    ),
  },
  {
    className: 'fl mid f-read',
    depth: 0.55,
    target: 'web',
    prompt:
      'A library browse page for a neighbourhood reading room, with a shelf illustration.',
    label:
      'Use the prompt: A library browse page for a neighbourhood reading room',
    art: (
      <span className="card c-read" aria-hidden="true">
        <span className="bar3">
          <i></i>
          <i></i>
          <i></i>
        </span>
        <span className="in">
          <span className="nav">
            <span>Reading room</span>
            <span>Library · Events</span>
          </span>
          <span className="t" style={{ display: 'block' }}>
            Make time for reading.
          </span>
          <span className="shelf">
            <i
              style={{ height: '78%', background: 'var(--ul-art-wall-5)' }}
            ></i>
            <i
              style={{ height: '60%', background: 'var(--ul-art-wall-6)' }}
            ></i>
            <i
              style={{ height: '94%', background: 'var(--ul-art-wall-7)' }}
            ></i>
            <i
              style={{ height: '56%', background: 'var(--ul-art-wall-8)' }}
            ></i>
            <i
              style={{ height: '84%', background: 'var(--ul-art-wall-9)' }}
            ></i>
          </span>
        </span>
      </span>
    ),
  },
  {
    className: 'fl far f-poster',
    depth: 0.25,
    target: 'web',
    prompt: 'A bold poster-style page for a Friday night market at the pier.',
    label: 'Use the prompt: A poster-style page for a Friday night market',
    art: (
      <span className="card c-poster" aria-hidden="true">
        <span className="t" style={{ display: 'block' }}>
          Night market
        </span>
        <span className="dots"></span>
        <span className="m">
          <span>Fri 8 pm</span>
          <span>Pier 4</span>
        </span>
      </span>
    ),
  },
  {
    className: 'fl near f-studio',
    depth: 0.85,
    target: 'web',
    prompt:
      'A portfolio site for a small garden design studio, with rolling hills and leafy plants.',
    label: 'Use the prompt: A portfolio site for a garden design studio',
    art: (
      <span className="card c-studio" aria-hidden="true">
        <span className="bar3">
          <i></i>
          <i></i>
          <i></i>
        </span>
        <span className="in">
          <span className="pills">
            <i></i>
            <i></i>
            <i></i>
            <i></i>
          </span>
          <span className="t" style={{ display: 'block' }}>
            Field &amp; Fern
            <br />
            Gardens
          </span>
          <svg viewBox="0 0 400 160" preserveAspectRatio="none">
            <path
              d="M0 160V96C60 60 120 54 180 84S300 120 400 70V160Z"
              fill="var(--ul-art-night-5)"
            />
            <path
              d="M0 160v-34c70-30 140-26 210-4s130 22 190-6v44Z"
              fill="var(--ul-art-night-6)"
            />
            <path
              d="M0 160v-14c90-20 180-16 260 0s110 6 140-2v16Z"
              fill="var(--ul-art-night-7)"
            />
          </svg>
          <svg
            viewBox="0 0 400 160"
            preserveAspectRatio="xMaxYMax meet"
            style={{ height: '62%' }}
          >
            <g fill="var(--ul-art-night-8)">
              <rect x="318" y="40" width="7" height="120" rx="3" />
              <ellipse
                cx="300"
                cy="70"
                rx="24"
                ry="9"
                transform="rotate(-30 300 70)"
              />
              <ellipse
                cx="344"
                cy="58"
                rx="26"
                ry="9"
                transform="rotate(28 344 58)"
              />
              <ellipse
                cx="302"
                cy="104"
                rx="22"
                ry="8"
                transform="rotate(-22 302 104)"
              />
              <ellipse
                cx="342"
                cy="96"
                rx="24"
                ry="8"
                transform="rotate(24 342 96)"
              />
              <ellipse cx="322" cy="34" rx="9" ry="20" />
            </g>
          </svg>
        </span>
      </span>
    ),
  },
  {
    className: 'fl mid f-pod',
    depth: 0.6,
    target: 'web',
    prompt:
      'A landing page for a podcast about the quiet internet, with a soft gradient and an episode player.',
    label: 'Use the prompt: A podcast landing page',
    art: (
      <span className="card c-pod" aria-hidden="true">
        <span className="ep">Ep. 42</span>
        <span className="t" style={{ display: 'block' }}>
          Slow Signal: the quiet internet
        </span>
        <span className="wave">
          <i style={{ height: '40%' }}></i>
          <i style={{ height: '80%' }}></i>
          <i style={{ height: '55%' }}></i>
          <i style={{ height: '100%' }}></i>
          <i style={{ height: '65%' }}></i>
          <i style={{ height: '35%' }}></i>
          <i style={{ height: '75%' }}></i>
          <i style={{ height: '50%' }}></i>
        </span>
      </span>
    ),
  },
  {
    className: 'fl far f-kiln',
    depth: 0.3,
    target: 'web',
    prompt:
      'A booking screen for pottery wheel classes with two evening time slots.',
    label: 'Use the prompt: A booking screen for pottery classes',
    art: (
      <span className="card c-kiln" aria-hidden="true">
        <span className="t" style={{ display: 'block' }}>
          Book a wheel class
        </span>
        <span className="rows">
          <i></i>
          <i></i>
        </span>
      </span>
    ),
  },
  {
    className: 'fl far f-notes',
    depth: 0.35,
    target: 'app',
    prompt: 'A daily notes app with a quick capture button and recent notes.',
    label: 'Use the prompt: A daily notes app',
    art: (
      <span className="card c-notes" aria-hidden="true">
        <span className="t" style={{ display: 'block' }}>
          Today’s notes
        </span>
        <span className="n" style={{ display: 'block' }}></span>
        <span className="n" style={{ display: 'block' }}></span>
      </span>
    ),
  },
] as const;

export function ReferenceNightCards({
  onChoose,
}: {
  onChoose: (prompt: string, target: 'web' | 'app') => void;
}) {
  return (
    <>
      {cards.map(({ className, depth, target, prompt, label, art }) => (
        <button
          key={label}
          className={className}
          type="button"
          data-depth={depth}
          aria-label={label}
          onClick={() => onChoose(prompt, target)}
        >
          {art}
          <span className="use" aria-hidden="true">
            Use this prompt ↗
          </span>
        </button>
      ))}
    </>
  );
}
