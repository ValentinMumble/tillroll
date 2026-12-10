import {savePaymentsEverything, savePaymentsOwn} from '../storage';

interface Props {
  moneyIn: boolean;
  own: boolean;
  /** The period's moves between one's own accounts. */
  moves: number;
  onMoneyIn: (on: boolean) => void;
  onOwn: (on: boolean) => void;
}

/**
 * What the payment list shows besides spending: what is not spending (money in, payments ignored), and the moves
 * between one's own accounts.
 * Both choices are remembered in each browser. The overview's latest payments always show both.
 */
export function ListSwitches({moneyIn, own, moves, onMoneyIn, onOwn}: Props) {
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
        <span aria-hidden="true">💶</span>
        <span className="long">Not spending</span>
      </button>
      <button
        type="button"
        className="chip"
        aria-pressed={own}
        aria-label={`My accounts${moves > 0 ? `, ${moves}` : ''}`}
        title="My accounts: moves between them, savings, pockets, top-ups, another bank of yours. In no total."
        onClick={() => {
          onOwn(!own);
          savePaymentsOwn(!own);
        }}
      >
        <span aria-hidden="true">🔁</span>
        <span className="long">My accounts</span>
        {moves > 0 && <span className="chip-count">{moves}</span>}
      </button>
    </div>
  );
}
