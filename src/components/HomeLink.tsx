import {Logo} from './Logo';

interface Props {
  /** Something loads: the logo moves. */
  busy?: boolean;
  /** Opens the overview in place, with no page load. */
  onHome: () => void;
}

/** The logo and the app's name, which open the overview. Still a link, so Cmd+click opens a new browser tab. */
export function HomeLink({busy = false, onHome}: Props) {
  return (
    <a
      className="brand"
      href="/"
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onHome();
      }}
    >
      <Logo busy={busy} />
      Tillroll
    </a>
  );
}
