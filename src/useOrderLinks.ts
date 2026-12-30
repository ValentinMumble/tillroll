import {useEffect, useMemo, useState} from 'react';
import type {Data} from './data/model';
import type {Row} from './rows';
import {linkedOrder, orderDays, orderSpot, type Spot} from './spot';
import type {ShopOrder} from './types';

interface Options {
  data: Data | null;
  rows: Row[];
  /** The order each payment paid, by payment id. */
  paymentOrders: Map<string, ShopOrder>;
  setOrderPayments: (matched: Record<string, string>) => Promise<unknown>;
  /** Opens the payment list around an order's payments. */
  onOpen: (spot: Spot) => void;
}

/** The links with Colisée's orders: the payments each one matched, saved for it, and the order an address names. */
export function useOrderLinks({data, rows, paymentOrders, setOrderPayments, onOpen}: Options) {
  // An order Colisée links to (#order=<key>), until the orders are in to find its payments.
  const [orderLink, setOrderLink] = useState(() => linkedOrder(window.location.hash));
  // The orders matched here, saved when they change (the owner's only), so Colisée links those orders to their payment.
  const matchedJson = useMemo(() => JSON.stringify(orderDays(rows, paymentOrders)), [rows, paymentOrders]);
  const savedJson = useMemo(() => JSON.stringify(data?.orderPayments ?? {}), [data?.orderPayments]);
  const ownerOrders = data?.source === 'owner' && (data.orders?.length ?? 0) > 0;
  useEffect(() => {
    if (ownerOrders && matchedJson !== savedJson) void setOrderPayments(JSON.parse(matchedJson));
  }, [ownerOrders, matchedJson, savedJson, setOrderPayments]);
  // The order a Colisée link names: once the orders are in, the payment list opens around its payments (nothing when
  // none matched it). Set while rendering, as React does for state that follows other state.
  if (orderLink && data?.orders?.length) {
    const spot = orderSpot(rows, paymentOrders, orderLink);
    setOrderLink(null);
    if (spot) {
      onOpen(spot);
    }
  }
}
