/** The pencil at the end of a row (a store's, a budget's): opens what it changes. */
export function EditButton({label, onClick}: {label: string; onClick: () => void}) {
  return (
    <button type="button" className="row-edit" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
      </svg>
    </button>
  );
}
