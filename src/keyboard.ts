/** Shorter than this, what is covered is a browser's bar coming or going, not a keyboard. */
const KEYBOARD_MIN = 120;

type SeenPart = Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>;

/**
 * How much of the screen's bottom the phone's keyboard covers: an iPhone lays it over the page, which keeps its height,
 * and only the part still seen (the visual viewport) says so. None while the page is zoomed in: it shows less then too.
 */
export function keyboardHeight(pageHeight: number, seen: SeenPart) {
  if (seen.scale > 1.01) return 0;
  const covered = Math.round(pageHeight - seen.offsetTop - seen.height);
  return covered < KEYBOARD_MIN ? 0 : covered;
}

/** Scrolls a dialog's content until the field being typed in shows, once the keyboard took some of its room. */
function showField(field: Element | null) {
  if (!field?.matches('dialog input, dialog textarea')) return;
  for (let part = field.parentElement; part; part = part.parentElement) {
    const box = part.getBoundingClientRect();
    const place = field.getBoundingClientRect();
    const room = parseFloat(getComputedStyle(part).paddingBottom) + 12;
    const under = place.bottom - (box.bottom - room);
    if (part.scrollHeight > part.clientHeight && under > 0) part.scrollTop += under;
    if (part.matches('dialog')) return;
  }
}

/** Keeps `--keyboard` on the page at the keyboard's height, so what sits at the bottom of a phone stays above it. */
export function followKeyboard() {
  const seen = window.visualViewport;
  if (!seen) return;
  const root = document.documentElement;
  let last = 0;
  const follow = () => {
    const height = keyboardHeight(root.clientHeight, seen);
    if (height === last) return;
    last = height;
    if (height === 0) {
      root.style.removeProperty('--keyboard');
      return;
    }
    root.style.setProperty('--keyboard', `${height}px`);
    showField(document.activeElement);
  };
  seen.addEventListener('resize', follow);
  seen.addEventListener('scroll', follow);
}
