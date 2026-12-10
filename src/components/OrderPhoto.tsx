import {useContext, useState} from 'react';
import {PaymentOrders} from '../orders';
import type {Row} from '../rows';

/** Colisée, the owner's app for his shop and second-hand orders: each order has its own page there. */
const COLISEE = 'https://colisee.vumble.dev';

/** What a payment bought, as the photo of its Colisée order (its title on hover): a tap opens the order there. */
export function OrderPhoto({row}: {row: Row}) {
  const order = useContext(PaymentOrders).get(row.id);
  const [broken, setBroken] = useState(false);
  if (!order || broken) return null;
  const colon = order.key.indexOf(':');
  const href = `${COLISEE}/${order.key.slice(0, colon)}/${encodeURIComponent(order.key.slice(colon + 1))}`;
  return (
    <a
      className="order-photo"
      href={href}
      target="_blank"
      rel="noreferrer"
      title={`${order.title}\nOpen the order in Colisée`}
      aria-label={`${order.title}: open the order in Colisée`}
    >
      <img src={order.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    </a>
  );
}
