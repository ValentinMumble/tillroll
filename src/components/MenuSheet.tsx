import type {ReactNode} from 'react';
import {useDialog} from '../useDialog';

interface Props {
  title: string;
  /** Its content's own look: "menu-items" or "category-filter-list". */
  className: string;
  onClose: () => void;
  /** A tap on anything inside. */
  onPick?: () => void;
  children: ReactNode;
}

/** A menu on a phone: a sheet from the bottom, like the dialogs. */
export function MenuSheet({title, className, onClose, onPick, children}: Props) {
  const {ref, onKeyDown, close} = useDialog();
  return (
    <dialog ref={ref} className="dialog menu-sheet" aria-label={title} onKeyDown={onKeyDown} onClose={onClose}>
      <div className="dialog-head">
        <h2>{title}</h2>
        <button type="button" className="dialog-close" aria-label="Close" onClick={close}>
          ✕
        </button>
      </div>
      <div className={className} onClick={onPick}>
        {children}
      </div>
    </dialog>
  );
}
