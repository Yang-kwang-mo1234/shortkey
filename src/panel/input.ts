const MAX_TRIES = 10;

const animationFrame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

/**
 * Connects the search field to the macOS input source, so that switching
 * between Korean and English works. WebKit reports the focused field to the app
 * a frame or more later, and there is nothing to connect before that.
 */
export async function connectKeyboard(
  activate: () => Promise<boolean>,
  nextFrame: () => Promise<void> = animationFrame,
): Promise<boolean> {
  for (let i = 0; i < MAX_TRIES; i++) {
    await nextFrame();
    if (await activate()) return true;
  }
  return false;
}
