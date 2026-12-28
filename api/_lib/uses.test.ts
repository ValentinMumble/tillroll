import {beforeEach, describe, expect, it, vi} from 'vitest';

const kept: {uses: unknown} = {uses: null};
const asked: string[][] = [];

vi.mock('@upstash/redis', () => ({
  Redis: class {
    get = async () => kept.uses;
    set = async (_key: string, value: unknown) => {
      kept.uses = value;
    };
    scan = async (cursor: string) =>
      cursor === '0' ? ['7', ['athlete:1:activities']] : ['0', ['athlete:2:activities']];
    hlen = async (key: string) => (key === 'athlete:2:activities' ? 900 : 3);
    evalRo = async (_script: string, keys: string[]) => {
      asked.push(keys);
      return {km: {'2026-05': 120.6, '2026-04': 80.2}, flights: {}};
    };
  },
}));

process.env.KV_REST_API_URL = 'https://example.com';
process.env.KV_REST_API_TOKEN = 'made-up';

const {refreshUses} = await import('./uses.js');

beforeEach(() => {
  kept.uses = null;
  asked.length = 0;
});

describe('refreshUses', () => {
  it('adds up the activities of the rider with the most, in whole numbers, oldest month first', async () => {
    await refreshUses({due: false});
    expect(asked).toEqual([['athlete:2:activities', 'flightdown:sorties']]);
    expect(kept.uses).toMatchObject({km: {'2026-04': 80, '2026-05': 121}, flights: {}});
  });

  it('waits for the daily run when the totals are a day old at most', async () => {
    kept.uses = {checkedAt: new Date(Date.now() - 3_600_000).toISOString(), km: {}, flights: {}};
    await refreshUses({due: true});
    expect(asked).toEqual([]);
    await refreshUses({due: false});
    expect(asked).toHaveLength(1);
  });
});
