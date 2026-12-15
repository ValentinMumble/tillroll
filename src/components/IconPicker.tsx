import {useEffect, useRef, useState} from 'react';
import {DEFAULT_ICON} from '../categories';
import {ICON_SHAPES} from '../icon-shapes';
import {iconShape} from '../icons';
import {CategoryIcon} from './CategoryIcon';

interface Props {
  /** The emoji picked, none yet when empty. */
  icon: string;
  /** What it is the icon of, for screen readers. */
  label: string;
  onPick: (icon: string) => void;
}

/** A category's icon as a key: it opens every icon under its row, and closes them once one is picked. */
export function IconPicker({icon, label, onPick}: Props) {
  const [open, setOpen] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const picked = iconShape(icon)?.emoji;
  useEffect(() => {
    if (open) gridRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({block: 'nearest'});
  }, [open]);
  return (
    <>
      <button
        type="button"
        className={`icon-key${icon ? '' : ' is-empty'}`}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <CategoryIcon icon={icon || DEFAULT_ICON} />
      </button>
      {open && (
        <div ref={gridRef} className="icon-grid" role="group" aria-label={label}>
          {ICON_SHAPES.map(shape => (
            <button
              key={shape.emoji}
              type="button"
              aria-label={shape.name}
              title={shape.name}
              aria-pressed={shape.emoji === picked}
              onClick={() => {
                if (shape.emoji !== picked) onPick(shape.emoji);
                setOpen(false);
              }}
            >
              <CategoryIcon icon={shape.emoji} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
