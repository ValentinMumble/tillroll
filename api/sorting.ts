import {handle, HttpError, json, readJson} from './_lib/http.js';
import {requireOwner} from './_lib/owner.js';
import {careerSaves} from './_lib/sorting/career.js';
import {categoriesSaves} from './_lib/sorting/categories.js';
import type {Saves} from './_lib/sorting/entries.js';
import {paymentsSaves} from './_lib/sorting/payments.js';
import {savingsSaves} from './_lib/sorting/savings.js';
import {storesSaves} from './_lib/sorting/stores.js';

/** Everything the owner sorts by hand, saved through one route: the Hobby plan takes 12 functions at most. */
const PARTS: Saves = {...categoriesSaves, ...storesSaves, ...paymentsSaves, ...savingsSaves, ...careerSaves};

/** PUT /api/sorting?part=<name>, with that part's body: one of the names in the files of _lib/sorting. */
export function PUT(request: Request) {
  return handle(async () => {
    requireOwner(request);
    const part = new URL(request.url).searchParams.get('part') ?? '';
    if (!Object.hasOwn(PARTS, part)) throw new HttpError(404, 'No such part');
    const answer = await PARTS[part](await readJson(request));
    return json({ok: true, ...(answer && typeof answer === 'object' ? answer : {})});
  });
}
