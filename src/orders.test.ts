import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {ordersByPayment, shortTitle, suggestCategories, SURE, titleTerms, titleWords} from './orders';
import {toRows} from './rows';
import type {ShopOrder, Transaction} from './types';

let lastId = 0;

function payment(fields: Partial<Transaction> & Pick<Transaction, 'date' | 'amount' | 'description'>): Transaction {
  lastId += 1;
  return {id: `t${lastId}`, currency: 'EUR', kind: 'card', mcc: null, pending: false, source: 'bank', ...fields};
}

function order(fields: Partial<ShopOrder> & Pick<ShopOrder, 'shop' | 'cents' | 'date'>): ShopOrder {
  lastId += 1;
  return {
    key: `${fields.shop}:${lastId}`,
    side: 'purchase',
    title: 'Desk lamp',
    photo: 'https://example.com/lamp.jpg',
    exact: true,
    ...fields,
  };
}

const sorting = {rules: {}, categories: categoriesFrom([]), merges: {}, labels: {}, paymentCategories: {}};

describe('orders by payment', () => {
  it('finds the payment at the shop, of the same amount, a few days after the order', () => {
    const lamp = order({shop: 'amazon', cents: 2499, date: '2026-03-02'});
    const paid = payment({description: 'AMZN Mktp FR', amount: -24.99, date: '2026-03-04'});
    const elsewhere = payment({description: 'Habitat', amount: -24.99, date: '2026-03-03'});
    const late = payment({description: 'Amazon.fr', amount: -24.99, date: '2026-04-20'});
    const found = ordersByPayment(toRows([paid, elsewhere, late], sorting), [lamp]);
    expect(found.get(paid.id)).toBe(lamp);
    expect(found.has(elsewhere.id)).toBe(false);
    expect(found.has(late.id)).toBe(false);
  });

  it('finds a shop the bank names without its ending ("momox shop" is "Momox")', () => {
    const records = order({shop: 'momox shop', cents: 2190, date: '2026-03-02'});
    const bottle = order({shop: 'Example.fr', cents: 1200, date: '2026-03-02'});
    const paid = payment({description: 'Momox', amount: -21.9, date: '2026-03-02', pending: true});
    const other = payment({description: 'Momox', amount: -8, date: '2026-03-02'});
    const paidToo = payment({description: 'EXAMPLE PARIS', amount: -12, date: '2026-03-03'});
    const found = ordersByPayment(toRows([paid, other, paidToo], sorting), [records, bottle]);
    expect(found.get(paid.id)).toBe(records);
    expect(found.has(other.id)).toBe(false);
    expect(found.get(paidToo.id)).toBe(bottle);
  });

  it('finds a shop the bank names without its first word ("Boutique Example Fly" is "Example Fly")', () => {
    const antenna = order({shop: 'Boutique Example Fly', cents: 1096, date: '2026-03-02'});
    const paid = payment({description: 'Example Fly', amount: -10.96, date: '2026-03-02', pending: true});
    expect(ordersByPayment(toRows([paid], sorting), [antenna]).get(paid.id)).toBe(antenna);
  });

  it('finds a marketplace purchase paid to its seller (a BrickLink store the bank names)', () => {
    const parts = order({shop: 'BrickLink', seller: "TOY BLOCK'S STORE", cents: 946, date: '2026-03-02'});
    const paid = payment({description: "Toy Block's Store", amount: -9.46, date: '2026-03-02'});
    const sameShop = order({shop: 'BrickLink', seller: 'Other Seller', cents: 500, date: '2026-03-02'});
    const elsewhere = payment({description: 'Toy Shop', amount: -5, date: '2026-03-02'});
    const found = ordersByPayment(toRows([paid, elsewhere], sorting), [parts, sameShop]);
    expect(found.get(paid.id)).toBe(parts);
    expect(found.has(elsewhere.id)).toBe(false);
  });

  it('takes a price turned into euros when it is close', () => {
    const cable = order({shop: 'aliexpress', cents: 512, exact: false, date: '2026-05-10'});
    const paid = payment({description: 'AliExpress', amount: -5.29, date: '2026-05-10'});
    expect(ordersByPayment(toRows([paid], sorting), [cable]).get(paid.id)).toBe(cable);
  });

  it('gives each order one payment, the closest in time', () => {
    const first = order({shop: 'fnac', cents: 1500, date: '2026-01-05'});
    const second = order({shop: 'fnac', cents: 1500, date: '2026-01-12'});
    const firstPaid = payment({description: 'FNAC', amount: -15, date: '2026-01-06'});
    const secondPaid = payment({description: 'FNAC', amount: -15, date: '2026-01-13'});
    const found = ordersByPayment(toRows([firstPaid, secondPaid], sorting), [first, second]);
    expect(found.get(firstPaid.id)).toBe(first);
    expect(found.get(secondPaid.id)).toBe(second);
  });

  it('shows the order on a refund of its payment, and a sale on money in', () => {
    const lamp = order({shop: 'decathlon', cents: 3000, date: '2026-02-01'});
    const paid = payment({description: 'DECATHLON', amount: -30, date: '2026-02-02'});
    const back = payment({description: 'DECATHLON', kind: 'refund', amount: 30, date: '2026-02-10'});
    const sold = order({shop: 'leboncoin', side: 'sale', cents: 4000, date: '2026-02-03'});
    const payout = payment({description: 'LEBONCOIN', kind: 'transfer', amount: 40, date: '2026-02-08'});
    const found = ordersByPayment(toRows([paid, back, payout], sorting), [lamp, sold]);
    expect(found.get(back.id)).toBe(lamp);
    expect(found.get(payout.id)).toBe(sold);
  });
});

describe('categories from order titles', () => {
  /** Payments, each with its order, the ones in `picked` filed by hand for that payment alone. */
  function suggestionsFor(items: {title: string; picked?: string; store?: string}[]) {
    const transactions: Transaction[] = [];
    const orders: ShopOrder[] = [];
    const paymentCategories: Record<string, string> = {};
    items.forEach((item, index) => {
      const day = `2026-04-${String(index + 1).padStart(2, '0')}`;
      const paid = payment({description: item.store ?? 'Amazon', amount: -(10 + index), date: day});
      transactions.push(paid);
      orders.push(order({shop: 'amazon', cents: (10 + index) * 100, date: day, title: item.title}));
      if (item.picked) paymentCategories[paid.id] = item.picked;
    });
    const rows = toRows(transactions, {...sorting, paymentCategories});
    const suggestions = suggestCategories(rows, ordersByPayment(rows, orders));
    return transactions.map(item => suggestions.get(item.id));
  }

  it('suggests what was picked for orders saying the same words', () => {
    const [, , blades] = suggestionsFor([
      {title: 'Pales principales pour hélicoptère K110S', picked: 'travel'},
      {title: 'Moteur de queue hélicoptère K110S', picked: 'travel'},
      {title: 'Helicoptere K110S pales de rechange'},
    ]);
    expect(blades?.category).toBe('travel');
    expect(blades!.score).toBeGreaterThanOrEqual(SURE);
  });

  it('learns nothing from a category that is only the store’s', () => {
    const [, , blades] = suggestionsFor([
      {title: 'Pales principales pour hélicoptère K110S'},
      {title: 'Moteur de queue hélicoptère K110S'},
      {title: 'Helicoptere K110S pales de rechange'},
    ]);
    expect(blades).toBeUndefined();
  });

  it('weighs a word less when several categories say it', () => {
    const [, , , lamp] = suggestionsFor([
      {title: 'Lampe frontale course', picked: 'health'},
      {title: 'Lampe de bureau LED', picked: 'home'},
      {title: 'Lampe de bureau articulée', picked: 'home'},
      {title: 'Lampe de bureau noire'},
    ]);
    expect(lamp?.category).toBe('home');
  });

  it('reads a title without accents, numbers or filler words', () => {
    expect(titleWords('Lot de 2 Pièces – Hélicoptère XK K110S pour 3,7V')).toEqual(['helicoptere', 'k110s']);
  });

  it('is sure of a brand seen once, two words side by side, in a category of many orders', () => {
    const filed = Array.from({length: 9}, () => ({title: 'Vinyle édition limitée', picked: 'travel'}));
    const found = suggestionsFor([
      ...filed,
      {title: 'Enceinte Teenage Engineering OB-4', picked: 'travel'},
      {title: 'Teenage Engineering EP–1 lecteur CD'},
    ]);
    expect(found.at(-1)?.category).toBe('travel');
    expect(found.at(-1)!.score).toBeGreaterThanOrEqual(SURE);
  });

  it('reads the words side by side, leaving out those with filler or a number between', () => {
    expect(titleTerms('Enceinte Teenage Engineering OB-4')).toEqual([
      'enceinte',
      'teenage',
      'engineering',
      'enceinte teenage',
      'teenage engineering',
    ]);
    expect(titleTerms('Pales pour hélicoptère 2 pièces')).toEqual(['pales', 'helicoptere']);
  });
});

describe('cancelled orders', () => {
  it('gives a payment to the order that went through over one cancelled the same day', () => {
    const cancelled = order({shop: 'decathlon', cents: 2000, date: '2026-05-02', cancelled: true});
    const ordered = order({shop: 'decathlon', cents: 2000, date: '2026-05-02'});
    const paid = payment({description: 'DECATHLON', amount: -20, date: '2026-05-02'});
    expect(ordersByPayment(toRows([paid], sorting), [cancelled, ordered]).get(paid.id)).toBe(ordered);
  });
});

describe('shortTitle', () => {
  it.each([
    ['Lampe Frontale Rechargeable, 1200 Lumens (Noir)', 'Lampe Frontale Rechargeable'],
    ['Câble USB-C 2m (Lot de 2)', 'Câble USB-C 2m'],
    ['Kit Outils Vélo - 24 pièces', 'Kit Outils Vélo'],
    // Not before a few words: one word says too little. Three words at most, never ending on a small one.
    ['Acme – pièces de rechange pour vélo', 'Acme pièces'],
    ['Support Mural pour Vélo', 'Support Mural'],
    ['Zelto Pocket Radio FM AM Rechargeable', 'Zelto Pocket Radio'],
    ['Gourde 750 ml', 'Gourde 750 ml'],
  ])('%s is %s', (title, short) => {
    expect(shortTitle(title)).toBe(short);
  });
});

describe('payments that are not the whole story', () => {
  it('gives a sale its order when its money in pays back a purchase, linked by hand', () => {
    const bought = payment({description: 'Bike Shop', amount: -90, date: '2024-06-03'});
    const sold = order({shop: 'leboncoin', side: 'sale', cents: 4000, date: '2026-02-09'});
    const payout = payment({description: 'Leboncoin', kind: 'income', amount: 40, date: '2026-02-16'});
    const rows = toRows([bought, payout], {...sorting, paybacks: {[payout.id]: bought.id}});
    expect(rows.find(row => row.id === payout.id)?.refundOf?.byHand).toBe(true);
    expect(ordersByPayment(rows, [sold]).get(payout.id)).toBe(sold);
  });

  it('takes a Vinted or Leboncoin payment below the price at once: the rest came from the site balance', () => {
    const jacket = order({shop: 'vinted', cents: 6000, date: '2026-03-14'});
    const paid = payment({description: 'Mgp*vinted', amount: -42.5, date: '2026-03-15'});
    expect(ordersByPayment(toRows([paid], sorting), [jacket]).get(paid.id)).toBe(jacket);
    const later = payment({description: 'Mgp*vinted', amount: -42.5, date: '2026-03-18'});
    expect(ordersByPayment(toRows([later], sorting), [jacket]).has(later.id)).toBe(false);
    // Leboncoin keeps one too.
    const speaker = order({shop: 'leboncoin', cents: 30000, date: '2026-03-14'});
    const card = payment({description: 'Leboncoin', amount: -130, date: '2026-03-14', pending: true});
    expect(ordersByPayment(toRows([card], sorting), [speaker]).get(card.id)).toBe(speaker);
    // Only a site that keeps a balance: elsewhere a smaller payment is another one.
    const lamp = order({shop: 'amazon', cents: 6000, date: '2026-03-14'});
    const other = payment({description: 'Amazon', amount: -42.5, date: '2026-03-15'});
    expect(ordersByPayment(toRows([other], sorting), [lamp]).has(other.id)).toBe(false);
  });

  it('gives a Vinted payment of the whole price before one of part of it', () => {
    const big = order({shop: 'vinted', cents: 5000, date: '2026-03-14'});
    const small = order({shop: 'vinted', cents: 3000, date: '2026-03-14'});
    const paid = payment({description: 'Mgp*vinted', amount: -30, date: '2026-03-14'});
    expect(ordersByPayment(toRows([paid], sorting), [big, small]).get(paid.id)).toBe(small);
  });

  it('gives a part-paid order to the payment closest to its price', () => {
    const camera = order({shop: 'vinted', cents: 15000, date: '2026-03-14'});
    const most = payment({description: 'Mgp*vinted', amount: -110, date: '2026-03-14'});
    const other = payment({description: 'Mgp*vinted', amount: -12.5, date: '2026-03-14'});
    for (const payments of [
      [most, other],
      [other, most],
    ]) {
      const found = ordersByPayment(toRows(payments, sorting), [camera]);
      expect(found.get(most.id)).toBe(camera);
      expect(found.has(other.id)).toBe(false);
    }
  });

  it('waits for the own order of a payment just seen before taking it for part of a dearer one', () => {
    const camera = order({shop: 'vinted', cents: 15000, date: '2026-03-14'});
    const game = order({shop: 'vinted', cents: 1250, date: '2026-03-14'});
    const seenAt = '2026-03-14T20:00:00.000Z';
    const rows = toRows([payment({description: 'Mgp*vinted', amount: -12.5, date: '2026-03-14', seenAt})], sorting);
    const after = (hours: number) => Date.parse(seenAt) + hours * 3_600_000;
    expect(ordersByPayment(rows, [camera], after(1)).size).toBe(0);
    expect(ordersByPayment(rows, [camera, game], after(1)).get(rows[0].id)).toBe(game);
    expect(ordersByPayment(rows, [camera], after(4)).get(rows[0].id)).toBe(camera);
  });
});

describe('sales made in person', () => {
  const headphones = order({shop: 'person', side: 'sale', cents: 4500, date: '2026-03-14'});
  const paidBy = (description: string, date: string, fields: Partial<Transaction> = {}) =>
    payment({description, kind: 'income', amount: 45, date, ...fields});
  const found = (payments: Transaction[], orders: ShopOrder[]) => ordersByPayment(toRows(payments, sorting), orders);

  it('takes the only money in from someone of the same amount, a few days around', () => {
    const paid = paidBy('Camille Example', '2026-03-15');
    const others = [
      paidBy('Alex Example', '2026-03-15', {amount: 44.5}),
      paidBy('Alex Example', '2026-03-10'),
      paidBy('Alex Example', '2026-03-29'),
      paidBy('Example Shop', '2026-03-15', {kind: 'refund'}),
      paidBy('Personal Example', '2026-03-15', {kind: 'card', amount: -45}),
    ];
    expect([...found([paid, ...others], [headphones])]).toEqual([[paid.id, headphones]]);
  });

  it('leaves it when two payments fit, or two sales', () => {
    const paid = paidBy('Camille Example', '2026-03-15');
    expect(found([paid, paidBy('Alex Example', '2026-03-16')], [headphones]).size).toBe(0);
    const speaker = order({shop: 'person', side: 'sale', cents: 4500, date: '2026-03-13'});
    expect(found([paid], [headphones, speaker]).size).toBe(0);
  });

  it('leaves the money a site pays out for its own sales', () => {
    const jacket = order({shop: 'leboncoin', side: 'sale', cents: 4500, date: '2026-03-12'});
    const payout = paidBy('Leboncoin', '2026-03-15');
    expect([...found([payout], [headphones, jacket])]).toEqual([[payout.id, jacket]]);
    const paid = paidBy('Camille Example', '2026-03-15');
    const both = found([payout, paid], [headphones, jacket]);
    expect([both.get(payout.id), both.get(paid.id)]).toEqual([jacket, headphones]);
  });
});

describe('orders paid in parts', () => {
  it('gives an order to the payments of one day that add up to its price', () => {
    const films = order({shop: 'darty', cents: 5000, date: '2026-04-02'});
    const first = payment({description: 'Darty Mktplace', amount: -32.5, date: '2026-04-02'});
    const second = payment({description: 'Darty Mktplace', amount: -17.5, date: '2026-04-02'});
    const found = ordersByPayment(toRows([first, second], sorting), [films]);
    expect(found.get(first.id)).toBe(films);
    expect(found.get(second.id)).toBe(films);
  });

  it('leaves them when two sets of payments add up to the price', () => {
    const films = order({shop: 'darty', cents: 5000, date: '2026-04-02'});
    const parts = [-32.5, -17.5, -30, -20].map(amount =>
      payment({description: 'Darty Mktplace', amount, date: '2026-04-02'}),
    );
    expect(ordersByPayment(toRows(parts, sorting), [films]).size).toBe(0);
  });
});
