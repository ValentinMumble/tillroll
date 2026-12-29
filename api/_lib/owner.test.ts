import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {isOwner, ownerCookies} from './owner';

const KEY = 'a-test-owner-key';
const request = (headers: Record<string, string> = {}) =>
  new Request('https://tillroll.vumble.dev/api/data', {headers});

describe('the owner check', () => {
  beforeEach(() => void vi.stubEnv('OWNER_KEY', KEY));
  afterEach(() => void vi.unstubAllEnvs());

  it('takes the key as a bearer token or the session cookie, and nothing else', () => {
    const cookie = ownerCookies(request(), true)[0].split(';')[0];
    expect(isOwner(request({authorization: `Bearer ${KEY}`}))).toBe(true);
    expect(isOwner(request({cookie}))).toBe(true);
    expect(isOwner(request({cookie: `tillroll_session=${KEY}`}))).toBe(false);
    expect(isOwner(request())).toBe(false);
  });

  it('takes no change asked by another site, or another vumble.dev app, with the cookie', () => {
    const cookie = ownerCookies(request(), true)[0].split(';')[0];
    const from = (site: string, method: string, headers: Record<string, string> = {cookie}) =>
      isOwner(
        new Request('https://tillroll.vumble.dev/api/data', {method, headers: {...headers, 'sec-fetch-site': site}}),
      );
    expect(from('same-origin', 'POST')).toBe(true);
    expect(from('none', 'POST')).toBe(true);
    for (const site of ['same-site', 'cross-site']) {
      for (const method of ['POST', 'PUT', 'DELETE']) expect(from(site, method)).toBe(false);
      // A link from elsewhere still opens
      expect(from(site, 'GET')).toBe(true);
      expect(from(site, 'POST', {authorization: `Bearer ${KEY}`})).toBe(true);
    }
  });
});
