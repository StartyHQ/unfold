// The capability returns a whole section. Replay its real text, without
// changing the persisted document or handing the iframe script permission.
export function replaySlide(frame: HTMLIFrameElement) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const doc = frame.contentDocument;
  const stage = doc?.querySelector('.stage-content');
  if (!doc || !stage) return;
  const walker = doc.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  const text: { node: Text; value: string }[] = [];
  for (let next = walker.nextNode(); next; next = walker.nextNode()) {
    if (next instanceof Text || next.nodeType === 3) {
      const node = next as Text;
      if (
        node.data.trim() &&
        !node.parentElement?.closest('svg,[data-picture-pending]')
      ) {
        text.push({ node, value: node.data });
        node.data = '';
      }
    }
  }
  if (!text.length) return;
  const caret = doc.createElement('span');
  caret.className = 'ai-caret';
  caret.setAttribute('aria-hidden', 'true');
  const tag = doc.createElement('span');
  tag.textContent = 'AI writing';
  caret.appendChild(tag);
  const styles = doc.createElement('style');
  styles.textContent = `.ai-caret{display:inline-block;position:relative;width:2px;height:.9em;background:var(--accent);margin-left:.1em}.ai-caret span{position:absolute;top:100%;left:0;background:var(--ink);color:var(--bg);font:700 24px/1.2 var(--font-body);padding:6px 12px;white-space:nowrap;border-radius:0 6px 6px 6px}`;
  doc.head.appendChild(styles);
  let index = 0;
  let cursor = 0;
  let count = 0;
  const started = performance.now();
  function tick(now: number) {
    if (!frame.isConnected || frame.contentDocument !== doc) return;
    let budget = Math.max(1, Math.floor((now - started) / 25) + 1);
    while (index < text.length && count < budget) {
      const current = text[index]!;
      const add = Math.min(current.value.length - cursor, budget - count);
      cursor += add;
      count += add;
      current.node.data = current.value.slice(0, cursor);
      current.node.parentNode?.insertBefore(caret, current.node.nextSibling);
      if (cursor === current.value.length) {
        cursor = 0;
        index++;
      }
      budget = Math.floor((now - started) / 25) + 1;
    }
    if (index < text.length) requestAnimationFrame(tick);
    else caret.remove();
  }
  requestAnimationFrame(tick);
}
