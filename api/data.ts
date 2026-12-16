import {ownerData} from './_lib/data.js';
import {handle, json} from './_lib/http.js';
import {requireOwner} from './_lib/owner.js';

/** GET /api/data?payments=&orders=: the owner's data, without the parts the page has already (see Parts in data.ts). */
export function GET(request: Request) {
  return handle(async () => {
    requireOwner(request);
    const query = new URL(request.url).searchParams;
    return json(
      await ownerData({payments: query.get('payments') ?? undefined, orders: query.get('orders') ?? undefined}),
    );
  });
}
