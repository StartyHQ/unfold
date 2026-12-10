// Fullscreen can be denied or hang inside an embedded preview. Do not let a
// request that completes late take over after a user has already left.
export async function requestFrameFullscreen(
  node: HTMLElement,
  fallback: () => void
) {
  let timedOut = false;
  let timer: number | undefined;
  try {
    if (!document.fullscreenEnabled || !node.requestFullscreen)
      throw new Error();
    const request = node.requestFullscreen().then(() => {
      if (
        (timedOut || !node.isConnected) &&
        document.fullscreenElement === node
      )
        void document.exitFullscreen().catch(() => {});
    });
    await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => {
          timedOut = true;
          reject(new Error());
        }, 1000);
      }),
    ]);
  } catch {
    if (node.isConnected) fallback();
  } finally {
    window.clearTimeout(timer);
  }
}
