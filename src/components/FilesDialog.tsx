import {type DragEvent, useState} from 'react';
import {bankName} from '../banks';
import type {BankFiles, FilesOverview, WantedFile} from '../files';
import {timeAgo} from '../format';
import {dayLabel} from '../periods';
import {useDialog} from '../useDialog';
import {BankBadge} from './BankBadge';
import {ImportButton} from './ImportButton';
import {Name, WithNames} from './Name';

interface Props {
  files: FilesOverview;
  /** The sample data is on: a first statement takes its place. */
  isSample: boolean;
  busy: boolean;
  onFiles: (files: File[]) => void;
  /** "I don't have it", or asked for again. */
  onSkip: (key: string, skipped: boolean) => void;
  onClose: () => void;
}

/** "Since 4 Jan 2025", or "4 Jan 2025 to 7 Jul 2025" for a bank that only comes from files. */
const bankSpan = ({from, to}: BankFiles) =>
  to ? `${dayLabel(from, true)} to ${dayLabel(to, true)}` : `Since ${dayLabel(from, true)}`;

function bankState({connection, to}: BankFiles) {
  if (!connection) return to ? 'From files, it does not sync' : 'Not connected any more';
  if (connection.expired) return 'Access expired: reconnect it to sync again';
  return connection.syncedAt ? `Syncs, last ${timeAgo(connection.syncedAt)}` : 'Syncs';
}

/** The files missing from a kind or a bank, each with a way to say one does not have it. */
function Wanted({wanted, onSkip}: {wanted: WantedFile[]; onSkip: Props['onSkip']}) {
  if (wanted.length === 0) return null;
  return (
    <ul className="files-wanted">
      {wanted.map(({key, name, why, late, skipped}) => (
        <li key={key} className={skipped ? 'is-skipped' : late ? 'is-late' : undefined}>
          <span>
            <strong>{name}</strong>
            <span className="muted">{skipped ? "You don't have it" : why}</span>
          </span>
          <button
            type="button"
            className="link-button"
            aria-label={skipped ? `Ask for ${name} again` : `I don't have ${name}`}
            onClick={() => onSkip(key, !skipped)}
          >
            {skipped ? 'Undo' : "I don't have it"}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Every file Tillroll reads: for each kind and each bank, what is in, what comes next and what is missing, then the
 * file picker. Files dropped on the window come in too. It closes once files are picked: the notice under it says
 * what they held.
 */
export function FilesDialog({files, isSample, busy, onFiles, onSkip, onClose}: Props) {
  const {ref: dialogRef, onKeyDown: onDialogKeyDown, close: closeDialog} = useDialog();
  const [dropping, setDropping] = useState(false);

  function take(picked: File[]) {
    if (busy || picked.length === 0) return;
    onFiles(picked);
    closeDialog();
  }

  // The whole window takes a drop, the dimmed page too: missing it would open the file in the browser instead.
  function onDragOver(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropping(true);
  }
  function onDragLeave(event: DragEvent<HTMLDialogElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
  }
  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDropping(false);
    take([...event.dataTransfer.files]);
  }

  return (
    <dialog
      ref={dialogRef}
      onKeyDown={onDialogKeyDown}
      className={`dialog files-dialog${dropping ? ' is-dropping' : ''}`}
      aria-labelledby="files-dialog-title"
      onClose={onClose}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <header className="dialog-head">
        <h2 id="files-dialog-title">Import files</h2>
        <button type="button" className="dialog-close" aria-label="Close" onClick={closeDialog}>
          ✕
        </button>
        <p className="hint">
          Pick several at once, of any kind: each goes where it belongs. A file imported twice counts once.
        </p>
      </header>
      <div className="files-body">
        <section aria-labelledby="files-documents">
          <h3 id="files-documents">Documents, as PDFs</h3>
          <ul className="files-list">
            {files.kinds.map(({name, have, next, wanted}) => (
              <li key={name}>
                <p className="files-line">
                  <span>
                    <WithNames text={name} names={['BPCE Vie', 'PEA']} />
                  </span>
                  <span className={have ? undefined : 'muted'}>{have ?? 'None yet'}</span>
                </p>
                {next && <p className="hint">Next: {next}</p>}
                <Wanted wanted={wanted} onSkip={onSkip} />
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="files-banks">
          <h3 id="files-banks">Bank statements, as CSV or Excel</h3>
          {files.banks.length > 0 && (
            <ul className="files-list">
              {files.banks.map(item => (
                <li key={item.bank}>
                  <p className="files-line">
                    <span>
                      <span aria-hidden="true">
                        <BankBadge bank={item.bank} />
                      </span>
                      <Name>{bankName(item.bank)}</Name>
                    </span>
                    <span>{bankSpan(item)}</span>
                  </p>
                  <p className={`hint${item.connection?.expired ? ' is-expired' : ''}`}>{bankState(item)}</p>
                  <Wanted wanted={item.wanted} onSkip={onSkip} />
                </li>
              ))}
            </ul>
          )}
          <p className="hint files-read">
            {isSample && 'Your first statement takes the place of the sample data. '}
            Tillroll reads statements from <Name>Revolut</Name>, <Name>Crédit Coopératif</Name> and <Name>PayPal</Name>.
          </p>
        </section>
      </div>
      <footer className="dialog-foot">
        <p className="hint files-drop">Or drop files on this window</p>
        <ImportButton label="Choose files" busy={busy} onFiles={take} className="button is-primary" withPdf />
      </footer>
    </dialog>
  );
}
