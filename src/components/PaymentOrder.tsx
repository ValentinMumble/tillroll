import {useContext, useState, type MouseEvent} from 'react';
import {PaymentOrders, shortTitle} from '../orders';
import type {Row} from '../rows';

/** Colisée, the owner's app for his shop and second-hand orders: each order has its own page there. */
const COLISEE = 'https://colisee.vumble.dev';

/** On a phone a tap on the row opens its sheet: a tap on the order opens only the order. */
const keepToItself = (event: MouseEvent) => event.stopPropagation();

/**
 * What a payment bought, from its Colisée order: the order's photo, then a small label with its short title (the whole
 * title on hover). Both open the order in Colisée.
 */
export function PaymentOrder({row}: {row: Row}) {
  const order = useContext(PaymentOrders).get(row.id);
  const [broken, setBroken] = useState(false);
  if (!order) return null;
  const colon = order.key.indexOf(':');
  const href = `${COLISEE}/${order.key.slice(0, colon)}/${encodeURIComponent(order.key.slice(colon + 1))}`;
  const title = `${order.title}\nOpen the order in Colisée`;
  return (
    <>
      {order.photo && !broken && (
        // The label after it is the same link: screen readers and the keyboard get that one only.
        <a
          className="order-photo"
          href={href}
          target="_blank"
          rel="noreferrer"
          title={title}
          tabIndex={-1}
          aria-hidden="true"
          onClick={keepToItself}
        >
          <img src={order.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        </a>
      )}
      <a
        className="tag is-order"
        href={href}
        target="_blank"
        rel="noreferrer"
        title={title}
        aria-label={`${order.title}: open the order in Colisée`}
        onClick={keepToItself}
      >
        {shortTitle(order.title)}
      </a>
    </>
  );
}
