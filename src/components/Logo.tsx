interface Props {
  /** New payments are on their way: the knob turns back and forth. */
  busy?: boolean;
}

/**
 * Tillroll's mark, as on its icon: an orange knob in a ring of three categories' colours. Beside the name, the ring
 * lights up only while something loads (see .brand).
 */
export function Logo({busy = false}: Props) {
  return (
    <svg className={`brand-mark${busy ? ' is-busy' : ''}`} viewBox="0 0 32 32" aria-hidden="true">
      <g className="brand-ring">
        <path d="M7.16 25.84A12.5 12.5 0 0 1 7.64 7.71" stroke="var(--cat-1)" />
        <path d="M9.38 6.40A12.5 12.5 0 0 1 24.03 7.42" stroke="var(--cat-4)" />
        <path d="M25.58 8.97A12.5 12.5 0 0 1 28.43 15.69" stroke="var(--cat-3)" />
        <path d="M28.47 17.87A12.5 12.5 0 0 1 24.84 25.84" stroke="var(--axis)" />
      </g>
      <g className="brand-knob">
        <circle cx="16" cy="17" r="8" fill="var(--orange)" />
        <path d="M16 14.5V11.5" stroke="var(--on-orange)" />
      </g>
    </svg>
  );
}
