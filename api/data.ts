import {ownerData, type Parts} from './_lib/data.js';
import {handle, json} from './_lib/http.js';
import {requireOwner} from './_lib/owner.js';

/** What the page says it has; nothing when it does not read, so it gets everything. */
function partsFrom(text: string): Parts {
  try {
    return (JSON.parse(text) as Parts | null) ?? {};
  } catch {
    return {};
  }
}

/**
 * GET /api/data?has=: the owner's data, without what the page has already (`has`, a Parts as JSON, see data.ts). A page
 * from before `has` names its payments and orders apart (`payments=&orders=`).
 */
export function GET(request: Request) {
  return handle(async () => {
    requireOwner(request);
    const query = new URL(request.url).searchParams;
    const has = query.get('has');
    return json(
      await ownerData(
        has ? partsFrom(has) : {payments: query.get('payments') ?? undefined, orders: query.get('orders') ?? undefined},
      ),
    );
  });
}
