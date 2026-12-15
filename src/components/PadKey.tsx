import type {ButtonHTMLAttributes} from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Black by default; light grey for what helps (today, clear), blue for the one that does the job (sync, save). */
  tone?: 'grey' | 'blue';
  /** It can be on: it carries a light, orange when it is. */
  on?: boolean;
}

/** A square plastic key in its black bed, as on a tape machine: the transport keys and the keypads'. */
export function PadKey({tone, on, className = '', children, ...button}: Props) {
  return (
    <button
      type="button"
      className={`pad${tone ? ` is-${tone}` : ''}${on === undefined ? '' : ' has-light'}${className ? ` ${className}` : ''}`}
      aria-pressed={on}
      {...button}
    >
      {children}
    </button>
  );
}

const SHAPES = {
  /** To the one before, as a player's. */
  back: 'M6.5 6v12M18.5 6.5v11L9.5 12z',
  next: 'M17.5 6v12M5.5 6.5v11l9-5.5z',
  erase: 'M9 6h11v12H9l-5-6zM12 9.5l5 5M17 9.5l-5 5',
};

export function PadIcon({shape}: {shape: keyof typeof SHAPES}) {
  return (
    <svg className={`pad-icon is-${shape}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={SHAPES[shape]} />
    </svg>
  );
}
