import type {Uses} from '../../src/types';
import {FLIGHTDOWN_SORTIES, redis, USES} from './store.js';

/*
 * How much the hobbies are used, for what each use costs (src/hobbies.ts): the km ridden, from Statva's activities, and
 * the flights, from Flightdown's sorties. The owner's other apps keep them on the same store, read only. Statva's list
 * weighs 3 MB, so Redis adds it up itself: only the months' totals leave it, once a day.
 */

/** Statva keeps each rider's activities under their own key. */
const ACTIVITIES = 'athlete:*:activities';
/** The daily run adds them up; the page only does when that run has missed a day. */
const CHECK_AFTER = 26 * 3_600_000;

/**
 * Adds up, by month ("2026-07"), the km of the rides in the first key and the packs flown in the second. JSON text, as
 * an empty Lua table has no way to say whether it is a list.
 */
export const ADD_UP = `local uses = {km = {}, flights = {}}
local function add(name, day, count)
  local month = string.sub(type(day) == 'string' and day or '', 1, 7)
  if string.match(month, '^%d%d%d%d%-%d%d$') then uses[name][month] = (uses[name][month] or 0) + count end
end
for _, text in ipairs(redis.call('HVALS', KEYS[1])) do
  local item = cjson.decode(text)
  if string.find(tostring(item.sport_type or item.type), 'Ride') then
    add('km', item.start_date_local or item.start_date, (tonumber(item.distance) or 0) / 1000)
  end
end
for _, text in ipairs(redis.call('HVALS', KEYS[2])) do
  local item = cjson.decode(text)
  add('flights', item.date, tonumber(item.packs) or 0)
end
return cjson.encode(uses)`;

/** The key of the rider with the most activities: the owner, should a friend sign in to Statva too. */
async function activitiesKey() {
  const store = redis();
  const keys: string[] = [];
  let cursor = '0';
  do {
    const [next, found] = await store.scan(cursor, {match: ACTIVITIES, count: 1000});
    keys.push(...found);
    cursor = String(next);
  } while (cursor !== '0');
  const sizes = await Promise.all(keys.map(key => store.hlen(key)));
  return keys[sizes.indexOf(Math.max(...sizes))] ?? null;
}

const rounded = (months: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(months)
      .sort(([first], [second]) => (first < second ? -1 : 1))
      .map(([month, count]) => [month, Math.round(count)]),
  );

/** Adds the uses up again. `due`: only when the daily run has missed a day. */
export async function refreshUses({due}: {due: boolean}) {
  const store = redis();
  const kept = due ? await store.get<Uses>(USES) : null;
  if (kept && Date.now() - Date.parse(kept.checkedAt) < CHECK_AFTER) return;
  const key = await activitiesKey();
  const answer = await store.evalRo<[], string | Pick<Uses, 'km' | 'flights'>>(
    ADD_UP,
    [key ?? 'athlete:none:activities', FLIGHTDOWN_SORTIES],
    [],
  );
  // The client reads JSON text by itself.
  const {km, flights} = typeof answer === 'string' ? (JSON.parse(answer) as Pick<Uses, 'km' | 'flights'>) : answer;
  await store.set(USES, {checkedAt: new Date().toISOString(), km: rounded(km), flights: rounded(flights)});
}
