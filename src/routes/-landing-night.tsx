import { useEffect, useRef, type ReactNode } from 'react';

import { ReferenceNightCards } from './-landing-reference-art';
import type { LandingTarget } from './-landing-prompt';

export function LandingStars({ count }: { count: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dots = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random() ** 1.55,
      radius: 0.35 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
    }));
    let width = 1;
    let height = 1;
    let visible = false;
    let frame = 0;
    function draw(time = 0) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      for (const dot of dots) {
        ctx.globalAlpha = 0.38 + 0.27 * Math.sin(time * 0.0012 + dot.phase);
        ctx.beginPath();
        ctx.arc(dot.x * width, dot.y * height, dot.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    function resize() {
      if (!canvas || !ctx) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * density;
      canvas.height = height * density;
      ctx.scale(density, density);
      ctx.fillStyle = window.getComputedStyle(canvas).color;
      draw();
    }
    function animate(time: number) {
      draw(time);
      frame = window.requestAnimationFrame(animate);
    }
    function sync() {
      window.cancelAnimationFrame(frame);
      if (visible && !reduce.matches)
        frame = window.requestAnimationFrame(animate);
      else draw();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      sync();
    });
    const size = new ResizeObserver(resize);
    resize();
    size.observe(canvas);
    observer.observe(canvas);
    reduce.addEventListener('change', sync);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      size.disconnect();
      reduce.removeEventListener('change', sync);
    };
  }, [count]);
  return <canvas ref={canvasRef} className="night-stars" aria-hidden="true" />;
}

export function LandingNight({
  onChoose,
  action,
}: {
  onChoose: (prompt: string, target: LandingTarget) => void;
  action: ReactNode;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cards = Array.from(
      section.querySelectorAll<HTMLElement>('[data-depth]')
    );
    let visible = false;
    let frame = 0;
    let cx = 0;
    let cy = 0;
    let tx = 0;
    let ty = 0;
    function move() {
      frame = 0;
      if (!section || reduce.matches || !visible) return;
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      const bounds = section.getBoundingClientRect();
      const progress =
        (window.innerHeight / 2 - bounds.top - bounds.height / 2) /
        (window.innerHeight + bounds.height);
      for (const card of cards) {
        const depth = Number(card.dataset.depth);
        card.style.setProperty('--px', `${-cx * depth * 56}px`);
        if (card.dataset.axis !== 'x')
          card.style.setProperty(
            '--py',
            `${depth * (-cy * 36 + progress * 110)}px`
          );
      }
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001) queue();
    }
    function queue() {
      if (visible && !frame && !reduce.matches)
        frame = window.requestAnimationFrame(move);
    }
    function point(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !section) return;
      const bounds = section.getBoundingClientRect();
      tx = (event.clientX - bounds.left) / bounds.width - 0.5;
      ty = (event.clientY - bounds.top) / bounds.height - 0.5;
      queue();
    }
    function reset() {
      tx = 0;
      ty = 0;
      queue();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      queue();
    });
    observer.observe(section);
    section.addEventListener('pointermove', point);
    section.addEventListener('pointerleave', reset);
    window.addEventListener('scroll', queue, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      section.removeEventListener('pointermove', point);
      section.removeEventListener('pointerleave', reset);
      window.removeEventListener('scroll', queue);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="examples"
      className="night"
      aria-labelledby="night-title"
    >
      <LandingStars count={220} />
      <img
        src="/images/unfold-landing/night-clouds.svg"
        alt=""
        width={1600}
        height={460}
        className="clouds"
        loading="lazy"
      />
      <div className="night-head">
        <h2 id="night-title">What will you design?</h2>
        <p>
          Start with the one screen you want to see. Preview it in Unfold and
          export the HTML with Pro or Team.
        </p>
        {action}
      </div>
      <div
        className="sky"
        role="group"
        aria-label="Illustrative examples. Choose a screen to try its prompt."
      >
        <ReferenceNightCards onChoose={onChoose} />
      </div>
      <div className="figure" data-depth=".18" data-axis="x" aria-hidden="true">
        <img
          src="/images/unfold-landing/night-figure.svg"
          alt=""
          width={600}
          height={560}
          loading="lazy"
        />
      </div>
      <div className="grain" aria-hidden="true" />
    </section>
  );
}
