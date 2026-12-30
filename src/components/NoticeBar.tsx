import type {Notice} from '../data/model';
import {WithNames} from './Name';

/** What just happened, or went wrong, at the bottom of the screen, with its Undo when it has one. */
export function NoticeBar({notice, onClose}: {notice: Notice; onClose: () => void}) {
  return (
    <div className={`notice is-${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <p>
        <WithNames text={notice.text} names={notice.names} />
      </p>
      {notice.action && (
        <button type="button" className="notice-action" onClick={notice.action.run}>
          {notice.action.label}
        </button>
      )}
      <button type="button" aria-label="Close" onClick={onClose}>
        ✕
      </button>
    </div>
  );
}
