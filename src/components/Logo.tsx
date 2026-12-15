import type {CSSProperties} from 'react';

interface Props {
  /** New payments are on their way: the knob turns back and forth. */
  busy?: boolean;
}

/** The eleven marks around the knob, in degrees from the top: the first at the lower left, the last at the lower right. */
const MARKS = Array.from({length: 11}, (_item, index) => -135 + 27 * index);

/**
 * Tillroll's mark, as on its icon: an orange knob with an amplifier's marks around it, each lit once the knob has turned
 * past it (see .brand-mark). Beside the name, the marks show only while something loads.
 */
export function Logo({busy = false}: Props) {
  return (
    <svg className={`brand-mark${busy ? ' is-busy' : ''}`} viewBox="0 0 32 32" aria-hidden="true">
      <g className="brand-marks">
        {MARKS.map(angle => (
          <g key={angle} transform={`rotate(${angle} 16 17)`} style={{'--at': angle} as CSSProperties}>
            <path d="M16 4.6V1.6" />
            <path className="is-lit" d="M16 4.6V1.6" />
          </g>
        ))}
      </g>
      <g className="brand-knob">
        <circle cx="16" cy="17" r="9.4" />
        <path d="M16 13.2V10.2" />
      </g>
    </svg>
  );
}
