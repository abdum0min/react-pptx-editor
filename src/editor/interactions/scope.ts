/**
 * Which mounted editor owns the keyboard.
 *
 * Shortcuts and the image-paste handler listen on `window`, because an editor
 * has to respond to keys pressed over the canvas, the slide list or the empty
 * chrome around them — none of which are focusable. Listening globally without
 * scoping, though, meant that with two editors on one page `Ctrl+Z` undid in
 * both and a pasted image landed in both: the *state* was per-instance, the
 * *input* was not.
 *
 * The rule here is deliberately small:
 *
 *  - one editor on the page → it is always active, exactly as before;
 *  - two or more → the one whose root last received a pointerdown or a focus
 *    owns the keyboard, and clicking outside all of them leaves none active.
 *
 * Registration is refcounted because `useKeyboardShortcuts` is public and a
 * host may legitimately call it twice against the same root.
 */

const roots = new Map<HTMLElement, number>();
let active: HTMLElement | null = null;
let listening = false;

function onInteract(event: Event): void {
  const target = event.target;
  if (!(target instanceof Node)) return;

  for (const root of roots.keys()) {
    if (root === target || root.contains(target)) {
      active = root;
      return;
    }
  }
  active = null;
}

function startListening(): void {
  if (listening || typeof window === 'undefined') return;
  // Capture, so a handler that stops propagation cannot hide the interaction.
  window.addEventListener('pointerdown', onInteract, true);
  window.addEventListener('focusin', onInteract, true);
  listening = true;
}

function stopListening(): void {
  if (!listening || typeof window === 'undefined') return;
  window.removeEventListener('pointerdown', onInteract, true);
  window.removeEventListener('focusin', onInteract, true);
  listening = false;
}

/** Track `root` as an editor scope. Returns the matching unregister. */
export function registerScope(root: HTMLElement): () => void {
  roots.set(root, (roots.get(root) ?? 0) + 1);
  startListening();

  let released = false;
  return () => {
    if (released) return;
    released = true;

    const count = (roots.get(root) ?? 0) - 1;
    if (count > 0) {
      roots.set(root, count);
      return;
    }

    roots.delete(root);
    if (active === root) active = null;
    if (roots.size === 0) stopListening();
  };
}

/**
 * Should the editor rooted at `root` act on a global keyboard or paste event?
 * An unscoped caller (`null`) always may — that is the pre-existing behaviour
 * for hosts composing their own chrome.
 */
export function isScopeActive(root: HTMLElement | null): boolean {
  if (!root) return true;
  if (roots.size <= 1) return true;
  return active === root;
}
