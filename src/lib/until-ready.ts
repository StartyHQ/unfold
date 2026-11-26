// Runs as an inline <script> before the app's code loads, so it must stay self-contained.
function holdUntilReady() {
  const ready = () => document.documentElement.dataset.hydrated === 'true';
  const hold = (event: Event) => {
    if (ready()) return;
    const control =
      event.target instanceof Element &&
      event.target.closest(
        'button, [role="button"], input[type="submit"], input[type="button"]'
      );
    if (event.type === 'submit' || control) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  document.addEventListener('click', hold, true);
  document.addEventListener('submit', hold, true);
}

export const HOLD_UNTIL_READY_SCRIPT = `(${holdUntilReady.toString()})()`;
