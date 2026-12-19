import {useEffect, useRef, useState} from 'react';
import {isHomeScreenApp} from '../device';
import {Logo} from './Logo';

/** How far to pull (half the finger's drag) before letting go refreshes. */
const THRESHOLD = 64;

interface Props {
  /** What a refresh does: sync the banks for the owner, load the page again otherwise. */
  onRefresh: () => Promise<unknown>;
  /** A refresh syncs the banks: the words say so. */
  syncs: boolean;
}

/** Where a pull is: on its way down (or none), far enough to let go, or let go with the refresh running. */
type Phase = 'pull' | 'ready' | 'running';

/**
 * Pull to refresh, in the home-screen app only: at the top of the page, a drag down brings a pill down with the finger
 * (--pull on the page, from 0 to 1), with the logo and what comes next ("Pull to sync", then "Let go to sync"). The
 * logo's knob turns up on the way. Let go there and a sync leaves at once: the header's knob, the Sync key's light and
 * the level meter already show it running. A reload keeps the pill, its knob turning, until the page goes. Never under
 * an open dialog.
 */
export function PullToRefresh({onRefresh, syncs}: Props) {
  const [phase, setPhase] = useState<Phase>('pull');
  // The latest refresh, so the touch listeners added once always call it.
  const refresh = useRef(onRefresh);
  useEffect(() => {
    refresh.current = onRefresh;
  });

  useEffect(() => {
    if (!isHomeScreenApp()) return;
    const page = document.documentElement;
    let startY: number | null = null;
    let startX = 0;
    let distance = 0;
    let busy = false;

    function show(pull: number) {
      if (pull > 0) page.style.setProperty('--pull', String(Math.min(pull / THRESHOLD, 1)));
      else page.style.removeProperty('--pull');
      page.classList.toggle('is-pulling', pull > 0);
    }
    function onStart(event: TouchEvent) {
      if (busy || window.scrollY > 0 || event.touches.length !== 1 || document.querySelector('dialog[open]')) return;
      startY = event.touches[0].clientY;
      startX = event.touches[0].clientX;
    }
    function onMove(event: TouchEvent) {
      if (startY === null) return;
      const drag = event.touches[0].clientY - startY;
      const across = Math.abs(event.touches[0].clientX - startX);
      // A drag up, a swipe sideways (to another tab), or the page scrolling after all: no pull.
      distance = drag > across && window.scrollY <= 0 ? Math.min(drag / 2, THRESHOLD * 1.4) : 0;
      show(distance);
      setPhase(distance >= THRESHOLD ? 'ready' : 'pull');
    }
    async function onEnd() {
      if (startY === null) return;
      startY = null;
      show(0);
      if (distance < THRESHOLD) return;
      busy = true;
      setPhase('running');
      try {
        await refresh.current();
      } finally {
        busy = false;
        distance = 0;
        setPhase('pull');
      }
    }
    const end = () => void onEnd();
    window.addEventListener('touchstart', onStart, {passive: true});
    window.addEventListener('touchmove', onMove, {passive: true});
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => {
      show(0);
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, []);

  if (!isHomeScreenApp()) return null;
  const words = syncs
    ? {pull: 'Pull to sync', ready: 'Let go to sync', running: 'Syncing'}
    : {pull: 'Pull to refresh', ready: 'Let go to refresh', running: 'Refreshing'};
  // Hidden from a screen reader: the page says "Getting new payments" to it.
  return (
    <p className={`pull-mark is-${phase}${syncs && phase === 'running' ? ' is-gone' : ''}`} aria-hidden="true">
      <Logo busy={phase === 'running'} />
      {words[phase]}
    </p>
  );
}
