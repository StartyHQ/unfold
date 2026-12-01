// Frame-only. The clean design used for paid exports never receives these listeners or styles.
export function lockDesignScroll(doc: Document) {
  const style = doc.createElement('style');
  style.textContent = 'html, body { overflow: hidden !important; }';
  doc.head.appendChild(style);
  const stop = (event: Event) => event.preventDefault();
  const touch = (event: TouchEvent) => {
    if (event.touches.length === 1) event.preventDefault();
  };
  const reset = (event?: Event) => {
    const target = event?.target;
    if (target && 'scrollTop' in target && 'scrollLeft' in target) {
      target.scrollTop = 0;
      target.scrollLeft = 0;
    } else {
      doc.defaultView?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  };
  reset();
  doc.addEventListener('wheel', stop, { passive: false, capture: true });
  doc.addEventListener('touchmove', touch, { passive: false, capture: true });
  doc.addEventListener('scroll', reset, true);
  return () => {
    doc.removeEventListener('wheel', stop, true);
    doc.removeEventListener('touchmove', touch, true);
    doc.removeEventListener('scroll', reset, true);
    style.remove();
  };
}
