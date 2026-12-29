import type {InputHTMLAttributes} from 'react';
import {parseAmount} from '../format';
import {typedCents} from '../keypad';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onPaste' | 'inputMode'> {
  value: string;
  onValue: (text: string) => void;
}

/**
 * A field for an amount of money to the cent: only its digits are typed, the comma places itself before the last two.
 * An amount pasted is taken as it is written ("62 888" is not €628.88).
 */
export function MoneyInput({value, onValue, ...rest}: Props) {
  return (
    <input
      {...rest}
      className="text-input"
      inputMode="numeric"
      value={value}
      onChange={event => onValue(typedCents(event.target.value))}
      onPaste={event => {
        event.preventDefault();
        const amount = parseAmount(event.clipboardData.getData('text'));
        if (amount !== null) onValue(amount.toFixed(2).replace('.', ','));
      }}
    />
  );
}
