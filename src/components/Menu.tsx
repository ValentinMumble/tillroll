import {type ReactNode, useEffect, useRef, useState} from 'react';

interface Props {
  label: string;
  /** How many of something inside need a look, on the button's corner, and what they are ("missing files"). */
  count?: number;
  counted?: string;
  children: ReactNode;
}

/** A ⋯ button with a small panel of actions, for the phone header. */
export function Menu({label, count = 0, counted = '', children}: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div className="menu" ref={box}>
      <button
        type="button"
        className="menu-button"
        aria-label={count > 0 ? `${label}, ${counted}: ${count}` : label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ⋯
        {count > 0 && (
          <span className="menu-count" aria-hidden="true">
            {count}
          </span>
        )}
      </button>
      <div className="menu-panel" hidden={!open} onClick={() => setOpen(false)}>
        {children}
      </div>
    </div>
  );
}
