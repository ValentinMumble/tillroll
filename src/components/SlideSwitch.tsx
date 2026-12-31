import {type CSSProperties, type PointerEvent, useId} from 'react';

interface Props {
  scopes: {key: string; label: string; detail?: string}[];
  /** The one picked. */
  scope: string;
  onPick: (scope: string) => void;
}

/**
 * Where a category applies: a slide switch with a place for each choice, its name under it, and what it changes when
 * no screen above shows it. A tap on a place or a drag moves it, and the arrow keys too.
 */
export function SlideSwitch({scopes, scope, onPick}: Props) {
  const name = useId();
  const at = scopes.findIndex(item => item.key === scope);

  function drag(event: PointerEvent<HTMLFieldSetElement>) {
    if (!event.buttons) return;
    const {left, width} = event.currentTarget.getBoundingClientRect();
    const place = Math.floor(((event.clientX - left) / width) * scopes.length);
    const under = scopes[Math.min(scopes.length - 1, Math.max(0, place))];
    if (under.key !== scope) onPick(under.key);
  }

  return (
    <fieldset
      className="slide-switch"
      style={{'--places': scopes.length, '--at': at} as CSSProperties}
      onPointerMove={drag}
    >
      <legend className="visually-hidden">Applies to</legend>
      <span className="slide-slot" aria-hidden="true">
        <span className="slide-cap" />
      </span>
      {scopes.map(item => (
        <label key={item.key}>
          <input
            type="radio"
            className="visually-hidden"
            name={name}
            checked={item.key === scope}
            onChange={() => onPick(item.key)}
          />
          <span className="slide-name">{item.label}</span>
          {item.detail && <span className="slide-detail">{item.detail}</span>}
        </label>
      ))}
    </fieldset>
  );
}
