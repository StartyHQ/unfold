export function directHistory(initial: string) {
  return { current: initial, past: [] as string[], future: [] as string[] };
}

export function recordDirectHistory(
  history: ReturnType<typeof directHistory>,
  next: string
) {
  if (next === history.current) return false;
  history.past = [...history.past.slice(-49), history.current];
  history.current = next;
  history.future = [];
  return true;
}

export function stepDirectHistory(
  history: ReturnType<typeof directHistory>,
  redo: boolean
) {
  const next = (redo ? history.future : history.past).pop();
  if (next === undefined) return null;
  (redo ? history.past : history.future).push(history.current);
  history.current = next;
  return next;
}
