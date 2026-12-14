import {bankName} from '../banks';
import {timeAgo} from '../format';
import type {Connection} from '../types';
import {BankBadge} from './BankBadge';

/** The owner's banks, one a row: the bank's letter, its name, and when it last synced (or that its access ended). */
export function BankStatus({connections}: {connections: Connection[]}) {
  return (
    <ul className="bank-status" aria-label="Banks">
      {connections.map(item => (
        <li key={item.id} className={item.expired ? 'is-expired' : undefined}>
          <span aria-hidden="true">
            <BankBadge bank={item.bank} />
          </span>
          <span className="bank-status-name">{bankName(item.bank)}</span>
          <span className="bank-status-time">
            {item.expired ? 'Access expired' : item.syncedAt ? timeAgo(item.syncedAt) : 'Not synced yet'}
          </span>
        </li>
      ))}
    </ul>
  );
}
