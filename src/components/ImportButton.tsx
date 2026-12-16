import {useRef} from 'react';

interface Props {
  label: string;
  busy: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
  /** Also PDFs (payslips, tax notices, BPCE Vie statements, PEA trade notices), once there is data for them to join. */
  withPdf?: boolean;
}

/** A button that opens the file picker, for one file or several: statements (CSV or Excel), and PDFs. */
export function ImportButton({label, busy, onFiles, className = 'button', withPdf = false}: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Reading…' : label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={`.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet${
          withPdf ? ',.pdf,application/pdf' : ''
        }`}
        onChange={event => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
  );
}
