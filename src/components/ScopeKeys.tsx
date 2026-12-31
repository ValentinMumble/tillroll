interface Props {
  scopes: {key: string; label: string; detail: string}[];
  /** The one picked. */
  scope: string;
  onPick: (scope: string) => void;
}

/** Where a category applies: a key for each choice, as wide as the others, with what it changes under its name. */
export function ScopeKeys({scopes, scope, onPick}: Props) {
  return (
    <div className="scope-keys" role="group" aria-labelledby="scope-keys-title">
      <span id="scope-keys-title" className="scope-keys-title">
        Apply to
      </span>
      <div className="scope-keys-row">
        {scopes.map(item => (
          <button
            key={item.key}
            type="button"
            className="button scope-key"
            aria-pressed={item.key === scope}
            onClick={() => onPick(item.key)}
          >
            <span className="scope-key-name">{item.label}</span>
            <span className="scope-key-detail">{item.detail}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
