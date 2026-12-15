import {type KeyboardEvent, type ReactNode, useState} from 'react';
import {parseAmount} from '../format';
import {PLACES, typedAmount, typeKey} from '../keypad';
import {useDialog} from '../useDialog';
import {Readout} from './Digits';
import {PadIcon, PadKey} from './PadKey';

interface Props {
  title: string;
  hint: string;
  /** What the amount is, over its digits: "EUR a month". */
  label: string;
  /** The amount there is already, shown until a key is pressed. */
  current: number | null;
  /** False while something else is missing (a category). */
  ready?: boolean;
  onSave: (amount: number) => void;
  /** The key that takes the amount off ("No budget"), when there is one to take off. */
  none: string;
  onNone?: () => void;
  onClose: () => void;
  /** What the amount is for, picked above the keys. */
  children: ReactNode;
}

/**
 * An amount typed on big keys, in red digits, instead of the phone's keyboard: a budget, the savings goal. A computer's
 * own keys work too (digits, comma, backspace, Enter to save).
 */
export function AmountKeypad(props: Props) {
  const {title, hint, label, current, ready = true, onSave, none, onNone, onClose, children} = props;
  const {ref, onKeyDown, close} = useDialog();
  // Null until a key is pressed: the first one starts a new amount over the one there is.
  const [typed, setTyped] = useState<string | null>(null);
  const shown = typed ?? (current ? typedAmount(current) : '');
  const amount = typed === null ? null : parseAmount(typed.replace(/,$/, ''));
  const canSave = ready && amount !== null && amount > 0;
  const press = (key: string) => setTyped(now => typeKey(now ?? (key === 'erase' ? shown : ''), key));

  function save() {
    if (!canSave || amount === null) return;
    onSave(amount);
    close();
  }

  function onKeys(event: KeyboardEvent<HTMLDialogElement>) {
    onKeyDown(event);
    // The list above the keys has its own use for them, and so has the browser with a modifier.
    if (event.target instanceof HTMLSelectElement || event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === ',' || event.key === '.') press(',');
    else if (event.key === 'Backspace') press('erase');
    else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) save();
  }

  const digit = (key: string) => (
    <PadKey key={key} onClick={() => press(key)}>
      {key}
    </PadKey>
  );
  return (
    <dialog ref={ref} className="dialog amount-keypad" onKeyDown={onKeys} onClose={onClose}>
      <div className="dialog-head">
        <h2>{title}</h2>
        <button type="button" className="dialog-close" aria-label="Close" onClick={close}>
          ✕
        </button>
        <p className="hint">{hint}</p>
      </div>
      <div className="keypad-top">
        {children}
        <output aria-live="polite">
          <Readout label={label} value={shown} places={PLACES} windowed />
        </output>
      </div>
      <div className="keypad is-amount">
        {['7', '8', '9'].map(digit)}
        <PadKey tone="grey" onClick={() => setTyped('')}>
          Clear
        </PadKey>
        {['4', '5', '6'].map(digit)}
        <PadKey
          tone="grey"
          disabled={!onNone}
          onClick={() => {
            onNone?.();
            close();
          }}
        >
          {none}
        </PadKey>
        {['1', '2', '3'].map(digit)}
        <PadKey tone="blue" className="is-tall" disabled={!canSave} onClick={save}>
          Save
        </PadKey>
        {digit(',')}
        {digit('0')}
        <PadKey aria-label="Take off the last digit" disabled={!shown} onClick={() => press('erase')}>
          <PadIcon shape="erase" />
        </PadKey>
      </div>
    </dialog>
  );
}
