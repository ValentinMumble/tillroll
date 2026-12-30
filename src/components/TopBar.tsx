import type {ReactNode} from 'react';
import {MENU_ONLY, type Tab, TABS} from '../tabs';
import {HomeLink} from './HomeLink';
import {Logo} from './Logo';
import {Menu} from './Menu';

interface Props {
  tab: Tab;
  onTab: (tab: Tab) => void;
  onHome: () => void;
  hasData: boolean;
  fetching: boolean;
  /** Where a visitor's data comes from; none for the owner. */
  status: string | null;
  /** The owner's banks, each with its last sync. */
  bankStatus: ReactNode;
  /** The banks to connect again. */
  reconnect: ReactNode;
  /** How many files are missing, on the ⋯ menu. */
  late: number;
  /** The menu's data and account actions, after the views. */
  children: ReactNode;
}

/** The header: a phone's on every view, and the first screen's. */
export function TopBar({
  tab,
  onTab: openTab,
  onHome: openHome,
  hasData,
  fetching,
  status,
  bankStatus,
  reconnect,
  late,
  children,
}: Props) {
  // With payments to show, the header (a phone's) names the view in large type, as an iPhone app does; the overview,
  // the app's home, and the first screen show the app's name instead.
  const title = hasData && tab !== 'overview' ? TABS.find(item => item.key === tab)?.label : undefined;
  return (
    <header className="top">
      {title ? (
        <h1 className="brand">
          <Logo busy={fetching} />
          {title}
        </h1>
      ) : (
        <HomeLink busy={fetching} onHome={openHome} />
      )}
      <div className="top-actions">
        {/* The owner's banks, each with its last sync: too long for a phone's header, they open the ⋯ menu there. */}
        {status && <span className="status">{status}</span>}
        {reconnect}
        {/* The views first (the phone's tab bar has only four), then the data and the account, after a rule. */}
        <Menu label="More" count={late} counted="missing files">
          {hasData &&
            TABS.filter(item => MENU_ONLY.includes(item.key)).map(item => (
              <button
                key={item.key}
                type="button"
                className={`button is-quiet${tab === item.key ? ' is-current' : ''}`}
                onClick={() => {
                  openTab(item.key);
                  window.scrollTo({top: 0});
                }}
              >
                {item.label}
              </button>
            ))}
          {hasData && <hr className="menu-rule" />}
          {bankStatus && <div className="menu-status">{bankStatus}</div>}
          {children}
        </Menu>
      </div>
    </header>
  );
}
