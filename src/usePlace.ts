import {useEffect, useState} from 'react';
import type {Focus} from './components/Breakdown';
import type {Spot} from './spot';
import {saveCategoryView, savePaymentSort} from './storage';
import {type Tab, tabOf} from './tabs';
import type {GroupKey} from './types';

/** Where the page is: its view, and the filter of the payment list. One step of the browser's history each. */
interface Place {
  tab: Tab;
  focus: Focus | null;
}

/**
 * The place this history step holds (a reload keeps it), else the view in the address (#payments), else the
 * overview.
 */
function placeFromHistory(): Place {
  const saved = window.history.state as Place | null;
  // A category filter saved before it held several: its one category.
  const focus = saved?.focus as (Focus & {key?: string}) | null | undefined;
  // A view saved under an older name (Savings is Money now): the view that took its place.
  const tab = saved?.tab ? tabOf(saved.tab) : null;
  if (saved && tab && focus?.type === 'category' && !Array.isArray(focus.keys)) {
    return {tab, focus: focus.key ? {type: 'category', keys: [focus.key]} : null};
  }
  if (saved && tab) return {...saved, tab};
  return {tab: tabOf(window.location.hash.slice(1)) ?? 'overview', focus: null};
}

/** The view open, the payment list's filter and where that list opens, each step kept in the browser's history. */
export function usePlace() {
  const [focus, setFocus] = useState<Focus | null>(() => placeFromHistory().focus);
  // One view at a time: picked in the sidebar on wide screens, in the tab bar on a phone.
  const [tab, setTab] = useState<Tab>(() => placeFromHistory().tab);
  // The group whose channel Categories shows, the biggest with none: it stays picked while its payments are open.
  const [group, setGroup] = useState<GroupKey | null>(null);
  // Bumped to start the payment list over: a new key gives it a fresh search and no ticks.
  const [paymentsRun, setPaymentsRun] = useState(0);
  // Where the payment list opens around (see Payments' openAt): the payment a money in pays back, from the overview's
  // tag, or a Colisée order's payments.
  const [openAt, setOpenAt] = useState<Spot | null>(null);

  /** A view picked in the sidebar or the tab bar. Picking Payments again clears its filter and search, newest first. */
  function openTab(next: Tab) {
    if (next === 'payments' && tab === 'payments') {
      setFocus(null);
      savePaymentSort({key: 'date', descending: true});
      setPaymentsRun(run => run + 1);
      window.scrollTo({top: 0});
    }
    if (next === 'categories') setGroup(null);
    setTab(next);
  }

  /** One of the overview's knobs: Categories, its mixer on that group's channel. */
  function openGroup(next: GroupKey) {
    setGroup(next);
    saveCategoryView('list');
    setTab('categories');
    window.scrollTo({top: 0});
  }

  // Each view and filter is a step of the browser's history, in the address too (#payments): Back and Forward move
  // between them. The step Back lands on already holds the place, so it adds none.
  useEffect(() => {
    const place: Place = {tab, focus};
    if (JSON.stringify(window.history.state) === JSON.stringify(place)) return;
    const address = `${window.location.pathname}${window.location.search}${tab === 'overview' ? '' : `#${tab}`}`;
    if (window.history.state === null) window.history.replaceState(place, '', address);
    else window.history.pushState(place, '', address);
  }, [tab, focus]);

  useEffect(() => {
    function onPopState() {
      const place = placeFromHistory();
      setTab(place.tab);
      setFocus(place.focus);
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return {tab, setTab, focus, setFocus, group, setGroup, paymentsRun, openAt, setOpenAt, openTab, openGroup};
}

export type PlaceNow = ReturnType<typeof usePlace>;
