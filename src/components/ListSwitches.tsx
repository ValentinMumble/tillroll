import {savePaymentsEverything, savePaymentsIncoming, savePaymentsOwn} from '../storage';
import {CategoryIcon} from './CategoryIcon';

interface Props {
  moneyIn: boolean;
  own: boolean;
  incoming: boolean;
  /** The period's moves between one's own accounts. */
  moves: number;
  onMoneyIn: (on: boolean) => void;
  onOwn: (on: boolean) => void;
  onIncoming: (on: boolean) => void;
}

/**
 * What the payment list shows besides spending: what is not spending (pay, payments ignored), the moves between one's
 * own accounts, and the payments that brought money in (on at first: off, the list shows only money going out).
 * The choices are remembered in each browser. The overview's latest payments always show everything.
 */
export function ListSwitches({moneyIn, own, incoming, moves, onMoneyIn, onOwn, onIncoming}: Props) {
  return (
    <div className="list-switches" role="group" aria-label="Also show">
      <button
        type="button"
        className="chip"
        aria-pressed={moneyIn}
        aria-label="Not spending"
        title="Not spending: money in (pay, a friend paying back, a sale) and payments ignored"
        onClick={() => {
          onMoneyIn(!moneyIn);
          savePaymentsEverything(!moneyIn);
        }}
      >
        <CategoryIcon icon="💶" />
        <span className="long">Not spending</span>
      </button>
      <button
        type="button"
        className="chip"
        aria-pressed={own}
        aria-label={`My accounts${moves > 0 ? `, ${moves}` : ''}`}
        title="My accounts: moves between them, to and from savings (Savings), pockets, top-ups, another bank of yours. In no total."
        onClick={() => {
          onOwn(!own);
          savePaymentsOwn(!own);
        }}
      >
        <CategoryIcon icon="🔁" />
        <span className="long">My accounts</span>
        {moves > 0 && <span className="chip-count">{moves}</span>}
      </button>
      <button
        type="button"
        className="chip"
        aria-pressed={incoming}
        aria-label="Money in"
        title="Money in: refunds, paybacks, sales, and pay with Not spending on. Off, only money going out."
        onClick={() => {
          onIncoming(!incoming);
          savePaymentsIncoming(!incoming);
        }}
      >
        <CategoryIcon icon="📥" />
        <span className="long">Money in</span>
      </button>
    </div>
  );
}
