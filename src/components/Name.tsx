import type {ReactNode} from 'react';

/**
 * A store's or a payment's name, with the capitals its bank or its owner gave it: the one thing the page's lowercase
 * leaves alone (see base.css).
 */
export function Name({children}: {children: ReactNode}) {
  return <span className="as-written">{children}</span>;
}

/** A sentence put together elsewhere (a note, a fact, a notice), the names in it as written. */
export function WithNames({text, names = []}: {text: string; names?: string[]}) {
  // The longest first: a name can start with another.
  const wanted = names
    .filter(Boolean)
    .sort((first, second) => second.length - first.length)
    .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (wanted.length === 0) return text;
  // Split on a group, the odd pieces are the names.
  return text
    .split(new RegExp(`(${wanted.join('|')})`))
    .map((piece, index) => (index % 2 ? <Name key={index}>{piece}</Name> : piece));
}
