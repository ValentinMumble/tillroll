import {Component, type ComponentType, lazy, type ReactNode, Suspense, useState} from 'react';

/** Whether the page is about to reload for a new deploy (see main.tsx): a view then waits for it, with nothing to say. */
export const leaving = {reload: false};

/** The views that load apart, to fetch in the background once the page is up (see loadTheRest). */
const waiting: (() => Promise<unknown>)[] = [];

/**
 * A view whose code loads apart from the page's: when it opens, or before, in the background (see loadTheRest). Once
 * loaded it shows at once, with no blank in between. When its code does not come (no network), it says so.
 */
export function onDemand<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let loaded: ComponentType<Props> | null = null;
  const fetchView = async () => {
    try {
      loaded = await load();
    } catch (error) {
      if (leaving.reload) await new Promise(() => undefined);
      throw error;
    }
    return {default: loaded};
  };
  waiting.push(fetchView);

  return function OnDemand(props: Props) {
    // Settled when it opens: a view that changed from one to the other while open would forget what was picked in it.
    const [View] = useState<ComponentType<Props>>(() => loaded ?? (lazy(fetchView) as unknown as ComponentType<Props>));
    return (
      <LoadProblem>
        <Suspense fallback={<div className="view-loading" aria-busy="true" />}>
          <View {...props} />
        </Suspense>
      </LoadProblem>
    );
  };
}

let inBackground = false;

/** True while views load in the background: one that does not come is no reason to reload the page (see main.tsx). */
export const loadingInBackground = () => inBackground;

/** Loads every view that has not opened yet, one at a time: each then opens at once, with no network too. */
export async function loadTheRest() {
  inBackground = true;
  try {
    for (const fetchView of waiting) await fetchView();
  } catch {
    // No network, or a new deploy: the view loads when it opens.
  } finally {
    inBackground = false;
  }
}

/** What shows in place of a view whose code did not come. */
class LoadProblem extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false};

  static getDerivedStateFromError(error: unknown) {
    // Only a file that did not load: a view that breaks on its own is another problem, never hidden as this one.
    if (!isLoadError(error)) throw error;
    return {failed: true};
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="card">
        <p className="empty">This view did not load. Check your connection, then try again.</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </section>
    );
  }
}

/** Whether an error is a script the browser could not fetch: each browser words it its own way. */
export const isLoadError = (error: unknown) =>
  error instanceof TypeError && /import|module|fetch|load failed/i.test(error.message);
