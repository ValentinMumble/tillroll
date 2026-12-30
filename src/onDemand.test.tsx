// @vitest-environment happy-dom
import {act, useState} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {loadTheRest, onDemand} from './onDemand';

function Counter({name}: {name: string}) {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {name} {count}
    </button>
  );
}

let root: Root;
let page: HTMLElement;
let uncaught: unknown[] = [];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  uncaught = [];
  page = document.createElement('div');
  root = createRoot(page, {onUncaughtError: error => uncaught.push(error), onCaughtError: () => undefined});
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe('a view loaded when it opens', () => {
  it('shows once its code is there, and keeps what was done in it', async () => {
    const View = onDemand(async () => Counter);
    await act(async () => root.render(<View name="Taps" />));
    await act(async () => page.querySelector('button')?.click());
    await act(async () => root.render(<View name="Clicks" />));
    expect(page.textContent).toBe('Clicks 1');
  });

  it('shows at once when it was loaded in the background', async () => {
    const View = onDemand(async () => Counter);
    await loadTheRest();
    act(() => root.render(<View name="Taps" />));
    expect(page.textContent).toBe('Taps 0');
  });

  it('says so when its code does not come', async () => {
    const View = onDemand<{name: string}>(() =>
      Promise.reject(new TypeError('Failed to fetch dynamically imported module')),
    );
    await act(async () => root.render(<View name="Taps" />));
    expect(page.textContent).toContain('This view did not load');
    expect(uncaught).toEqual([]);
  });

  it('never blames the connection for a view that breaks', async () => {
    const View = onDemand(async () => (): never => {
      throw new Error('broken');
    });
    await expect(act(async () => root.render(<View />))).rejects.toThrow('broken');
    expect(page.textContent).not.toContain('did not load');
  });
});
