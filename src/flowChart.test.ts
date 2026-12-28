import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {FlowChart} from './components/FlowChart';

/** The chart's words, in order. */
function flowText(spent: [string, number][]) {
  const chart = createElement(FlowChart, {
    moneyIn: 1000,
    pay: 1000,
    spent: new Map(spent),
    toSavings: 900,
    currency: 'EUR',
    categories: categoriesFrom([]),
  });
  return renderToStaticMarkup(chart)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

describe('where the money went', () => {
  it('counts what a category gave back beyond its cost as money in, not as taken from the balance', () => {
    const text = flowText([
      ['groceries', 300],
      ['shopping', -150],
    ]);
    expect(text).toMatch(/Sales and refunds €150/);
    expect(text).toMatch(/From your balance €50/);
  });

  it('has no such part when every category cost something', () => {
    expect(flowText([['groceries', 300]])).not.toMatch(/Sales and refunds/);
  });
});
