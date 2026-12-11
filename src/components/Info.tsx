import {type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState} from 'react';

/**
 * An ⓘ beside a title or a figure, holding how it is worked out or what it means, so the card shows only its figures.
 * The note shows on hover and on keyboard focus, and a tap or click pins it (a phone has no hover) until a tap
 * elsewhere, a scroll or Escape. It sits in the page's top layer (a popover), so no card or scroll box cuts it, under
 * the ⓘ (above it near the bottom of the screen) and kept inside the screen.
 */
export function Info({label = 'How this is worked out', children}: {label?: string; children: ReactNode}) {
  const [shown, setShown] = useState<'hover' | 'pinned' | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const tip = note.current;
    const anchor = button.current;
    if (!shown || !tip || !anchor) return;
    tip.showPopover?.();
    const place = anchor.getBoundingClientRect();
    const left = place.left + place.width / 2 - tip.offsetWidth / 2;
    const below = place.bottom + 6;
    tip.style.left = `${Math.max(8, Math.min(left, window.innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${below + tip.offsetHeight > window.innerHeight - 8 ? place.top - tip.offsetHeight - 6 : below}px`;
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    const close = (event: Event) => {
      if (event.type === 'pointerdown' && button.current?.contains(event.target as Node)) return;
      setShown(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShown(null);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [shown]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="info"
        aria-label={label}
        aria-expanded={shown !== null}
        aria-describedby={shown ? id : undefined}
        onPointerEnter={event => {
          if (event.pointerType === 'mouse') setShown(current => current ?? 'hover');
        }}
        onPointerLeave={event => {
          if (event.pointerType === 'mouse') setShown(current => (current === 'hover' ? null : current));
        }}
        onFocus={() => setShown(current => current ?? 'hover')}
        onBlur={() => setShown(null)}
        onClick={event => {
          // Inside a fold's summary, a tap on the ⓘ must not open or close the fold.
          event.preventDefault();
          event.stopPropagation();
          setShown(current => (current === 'pinned' ? null : 'pinned'));
        }}
      >
        <span aria-hidden="true">i</span>
      </button>
      {shown && (
        <span ref={note} id={id} role="tooltip" popover="manual" className="info-tip">
          {children}
        </span>
      )}
    </>
  );
}
