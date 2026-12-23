import {afterEach, expect, it, vi} from 'vitest';
import {outageOf, signOut} from './api';

const outageWhen = async (answer: () => Promise<Response>) => {
  vi.stubGlobal('fetch', answer);
  return outageOf(await signOut().catch((error: unknown) => error));
};

afterEach(() => vi.unstubAllGlobals());

it('tells an outage from an error that says what is wrong', async () => {
  expect(await outageWhen(() => Promise.reject(new TypeError('Load failed')))).toBe('connection');
  expect(await outageWhen(async () => new Response('<html>Wi-Fi login</html>'))).toBe('connection');
  expect(await outageWhen(async () => Response.json({error: 'Something went wrong'}, {status: 500}))).toBe('server');
  expect(await outageWhen(async () => new Response('A server error has occurred', {status: 504}))).toBe('server');
  expect(await outageWhen(async () => Response.json({error: 'Access expired'}, {status: 409}))).toBeNull();
  expect(await outageWhen(async () => Response.json({error: 'No such bank'}, {status: 502}))).toBeNull();
});
