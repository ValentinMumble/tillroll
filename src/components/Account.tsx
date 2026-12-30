import {bankName} from '../banks';
import type {Outage} from '../api';
import type {Connection} from '../types';
import type {AppData} from '../useData';
import {Name} from './Name';

/*
 * The account part (where the data comes from, sync, import, owner links): in the sidebar on wide screens, in the
 * header and the footer on a phone and on the first screen.
 */

/** The sync's words in the sidebar and the ⋯ menu when the last one did not get through. */
const RETRY: Record<Outage, string> = {connection: 'No connection, retry', server: 'Sync failed, retry'};

/** The banks whose access has run out, each with its button: these stay in view on a phone. */
export function Reconnect({expired, busy, connect}: {expired: Connection[]} & Pick<AppData, 'busy' | 'connect'>) {
  return expired.map(item => (
    <button
      key={item.id}
      type="button"
      className="button is-primary"
      disabled={busy !== null}
      onClick={() => void connect({name: item.bank, country: item.id.split('|')[1] ?? 'FR'})}
    >
      <span>
        Reconnect <Name>{bankName(item.bank)}</Name>
      </span>
    </button>
  ));
}

export function SyncButton({
  words = 'Sync',
  className = 'button',
  busy,
  outage,
  sync,
}: {words?: string; className?: string} & Pick<AppData, 'busy' | 'outage' | 'sync'>) {
  return (
    <button type="button" className={className} disabled={busy !== null} onClick={() => void sync()}>
      {busy === 'sync' ? 'Syncing…' : outage ? RETRY[outage] : words}
    </button>
  );
}

export function AddBank({connected, busy, onOpen}: {connected: boolean; onOpen: () => void} & Pick<AppData, 'busy'>) {
  return (
    <button
      type="button"
      className={`button${connected ? ' is-quiet' : ' is-primary'}`}
      disabled={busy !== null}
      onClick={onOpen}
    >
      {connected ? 'Manage banks' : 'Connect a bank'}
    </button>
  );
}

/** The files to import, with how many are missing, and the way out for a visitor's data. */
export function DataActions({
  hasData,
  late,
  isOwner,
  data,
  busy,
  clearLocal,
  onFiles,
}: {hasData: boolean; late: number; onFiles: () => void} & Pick<AppData, 'isOwner' | 'data' | 'busy' | 'clearLocal'>) {
  return (
    <>
      {hasData && (
        <button type="button" className="button files-button" disabled={busy === 'import'} onClick={onFiles}>
          {busy === 'import' ? 'Reading…' : 'Import files'}
          {late > 0 && (
            <span className="badge">
              {late}
              <span className="visually-hidden"> missing</span>
            </span>
          )}
        </button>
      )}
      {!isOwner && data && (
        <button type="button" className="button is-quiet" onClick={clearLocal}>
          {data.source === 'sample' ? 'Leave sample' : 'Remove data'}
        </button>
      )}
    </>
  );
}

/** The owner's way in or out. */
export function OwnerLink({
  isOwner,
  enterOwnerKey,
  leaveOwnerView,
}: Pick<AppData, 'isOwner' | 'enterOwnerKey' | 'leaveOwnerView'>) {
  return isOwner ? (
    <button type="button" className="link-button" onClick={() => void leaveOwnerView()}>
      Leave owner view
    </button>
  ) : (
    <button type="button" className="link-button" onClick={() => void enterOwnerKey()}>
      Owner key
    </button>
  );
}

/**
 * The currency, when there are several: in the sidebar on a wide screen, in the ⋯ menu on a phone. A click on the list
 * must not close the menu before a currency is picked.
 */
export function CurrencyField({
  className,
  currencies,
  currency,
  onChange,
}: {
  className: string;
  currencies: string[];
  currency: string;
  onChange: (currency: string) => void;
}) {
  if (currencies.length < 2) return null;
  return (
    <label className={className} onClick={event => event.stopPropagation()}>
      Currency
      <select className="select" value={currency} onChange={event => onChange(event.target.value)}>
        {currencies.map(item => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </label>
  );
}
