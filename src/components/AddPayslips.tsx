import {useRef} from 'react';
import type {Props} from './Career';

/** The button that picks payslip and tax notice PDFs, several at once: each goes where it belongs. */
export function AddPayslips({
  busy,
  onAdd,
  small = false,
  label = 'Add payslips',
}: Pick<Props, 'busy' | 'onAdd'> & {small?: boolean; label?: string}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={small ? 'button is-quiet career-add' : 'button'}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? 'Reading…' : label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept=".pdf,application/pdf"
        onChange={event => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) onAdd(files);
        }}
      />
    </>
  );
}
