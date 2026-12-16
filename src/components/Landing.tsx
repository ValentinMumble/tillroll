import {ImportButton} from './ImportButton';
import {Name} from './Name';

const REPOSITORY = 'https://github.com/ValentinMumble/tillroll';

interface Props {
  isOwner: boolean;
  busy: string | null;
  onSample: () => void;
  onImport: (files: File[]) => void;
  onConnect: () => void;
}

/** The first screen, before there is any data. */
export function Landing({isOwner, busy, onSample, onImport, onConnect}: Props) {
  return (
    <section className="landing">
      <div className="landing-copy">
        <p className="eyebrow">Your money, on one till roll</p>
        <h1>See where your money goes.</h1>
        <p className="lede">
          Statements from <Name>Revolut</Name>, <Name>Crédit Coopératif</Name> or <Name>PayPal</Name>, read in your
          browser: every payment sorted by store and category, each week, month and year against your usual ones, what
          came in and what you kept, your savings, your trips and a calendar of every day.
        </p>
        <div className="landing-actions">
          {isOwner ? (
            <button type="button" className="button is-primary" disabled={busy !== null} onClick={onConnect}>
              {busy === 'connect' ? 'Opening the bank…' : 'Connect a bank'}
            </button>
          ) : (
            <button type="button" className="button is-primary" onClick={onSample}>
              Try it with sample data
            </button>
          )}
          <ImportButton label="Import statements" busy={busy === 'import'} onFiles={onImport} />
        </div>
      </div>
      <div className="landing-side">
        <div className="card">
          <h2>Get your statement</h2>
          <ol className="steps">
            <li>
              <Name>Revolut</Name>: in the app, open your account, tap ···, then Statement, as Excel or CSV.
            </li>
            <li>
              <Name>Crédit Coopératif</Name>: the CSV export of your account or your card.
            </li>
            <li>
              <Name>PayPal</Name>: Activity, Statements, Activity download, as CSV.
            </li>
            <li>Import it here, or several at once. Add more months any time: Tillroll skips what it already has.</li>
          </ol>
        </div>
        {!isOwner && (
          <div className="card">
            <h2>Live bank sync</h2>
            <p>
              This site syncs live with its owner's bank only. To sync yours, run your own copy: about 15 minutes, all
              free.
            </p>
            <a href={`${REPOSITORY}#run-your-own`}>How to set it up</a>
          </div>
        )}
      </div>
    </section>
  );
}
