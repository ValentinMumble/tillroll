import {type CSSProperties, useState} from 'react';
import {type Categories, colourStyle, type Group, GROUPS, groupColour, groupTotal} from '../categories';
import {smoothPath} from '../curve';
import {money} from '../format';
import type {Report} from '../report';
import {type CategoryView, loadCategoryView, saveCategoryView} from '../storage';
import type {CategoryKey, GroupKey} from '../types';
import {CategoryIcon} from './CategoryIcon';
import {CategoryTrends} from './CategoryTrends';
import {ChartTip} from './ChartTip';
import {Delta} from './Delta';
import {EditButton} from './EditButton';
import {Name} from './Name';
import {Ring} from './Ring';
import {boughtAndSold, cost, paymentCount, plain} from '../text';

/** What the payment list is narrowed to: a category, a store, a label (over all time), or the payments to check. */
export type Focus =
  | {type: 'category'; keys: CategoryKey[]}
  | {type: 'store'; key: string; name: string}
  | {type: 'label'; key: string}
  | {type: 'check'}
  /** What the period's money in adds up (the receipt's figure). */
  | {type: 'money-in'};

interface Props {
  report: Report;
  categories: Categories;
  currency: string;
  /** Narrows the payment list, and opens it. */
  onFocus: (focus: Focus) => void;
}

function share(part: number, whole: number) {
  if (whole <= 0 || part <= 0) return '';
  const percent = (part / whole) * 100;
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
}

/**
 * A category's spending over the chart's periods: a curve with a soft fill under it, the chosen period marked. A
 * period only partly in (the one still going) joins the curve with a dashed line, so its smaller total never reads as
 * a fall. A faint dashed line marks its usual, the middle of its full periods, and its tooltip says how much.
 */
function Trend({
  values,
  partial,
  marked,
  currency,
}: {
  values: number[];
  partial: boolean[];
  marked: number;
  currency: string;
}) {
  // Its usual's amount, in a tooltip while the pointer is on it.
  const [showUsual, setShowUsual] = useState(false);
  const width = 120;
  const height = 32;
  const top = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const yOf = (value: number) => height - 3 - (Math.max(0, value) / top) * (height - 6);
  const points = values.map((value, index) => ({x: index * step, y: yOf(value)}));
  const firstFull = partial.indexOf(false);
  const lastFull = partial.lastIndexOf(false);
  const full = firstFull < 0 ? [] : points.slice(firstFull, lastFull + 1);
  const curve = full.length > 1 ? smoothPath(full) : null;
  const partEnds = [
    firstFull > 0 ? [points[firstFull - 1], points[firstFull]] : null,
    firstFull >= 0 && lastFull < points.length - 1 ? [points[lastFull], points[lastFull + 1]] : null,
  ].filter(ends => ends !== null);
  const fullValues = values.filter((_value, index) => !partial[index]).sort((first, second) => first - second);
  const usual = fullValues.length >= 3 ? fullValues[fullValues.length >> 1] : null;
  return (
    <span
      className="trend-wrap"
      onPointerEnter={event => {
        if (event.pointerType === 'mouse') setShowUsual(true);
      }}
      onPointerLeave={() => setShowUsual(false)}
    >
      <svg className="trend" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {curve && (
          <path
            className="trend-area"
            d={`${curve} L ${full[full.length - 1].x} ${height} L ${full[0].x} ${height} Z`}
          />
        )}
        {usual !== null && <line className="trend-usual" x1="0" x2={width} y1={yOf(usual)} y2={yOf(usual)} />}
        {curve && <path className="trend-line" d={curve} />}
        {partEnds.map(([from, to]) => (
          <line key={from.x} className="trend-line is-partial" x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
        ))}
        {points[marked] && <circle cx={points[marked].x} cy={points[marked].y} r="3" />}
      </svg>
      {showUsual && usual !== null && (
        <ChartTip left="50%" bottom="calc(100% + 6px)">
          <strong>Usual</strong>
          <span>{money(usual, currency)}</span>
        </ChartTip>
      )}
    </span>
  );
}

/** How strong each part of a group's bar is, biggest first: the group's colour, then lighter steps. */
const SHADES = [100, 72, 52, 38, 28];

const shade = (colour: string, index: number) => {
  const strength = SHADES[Math.min(index, SHADES.length - 1)];
  return strength === 100 ? colour : `color-mix(in srgb, ${colour} ${strength}%, transparent)`;
};

/** A part of a group's bar: one category, or the small ones (under 3% of the group) together at the end. */
interface Part {
  keys: CategoryKey[];
  value: number;
  colour: string;
}

function partsOf(inside: [CategoryKey, number][], total: number, colour: string): Part[] {
  const small = inside.filter(([, value]) => value < total * 0.03);
  const together = small.length > 1;
  const parts = (together ? inside.filter(([, value]) => value >= total * 0.03) : inside).map(([key, value]) => ({
    keys: [key],
    value,
  }));
  if (together) parts.push({keys: small.map(([key]) => key), value: small.reduce((sum, [, value]) => sum + value, 0)});
  return parts.map((part, index) => ({...part, colour: shade(colour, index)}));
}

/** A group with spending: its categories that spent or sold, biggest first, and what they cost together. */
interface GroupSpending {
  group: Group;
  keys: CategoryKey[];
  inside: [CategoryKey, number][];
  /** What its categories cost, what they sold taken off. */
  value: number;
  /** What they sold. */
  sold: number;
}

/** The groups that spent or sold something in the period, biggest first. */
function spendingGroups(report: Report, categories: Categories): GroupSpending[] {
  const {categories: totals, sold} = report.current;
  const items = [...totals]
    .filter(([key, value]) => value >= 0.5 || (sold.get(key) ?? 0) >= 0.5)
    .sort((first, second) => second[1] - first[1]);
  return GROUPS.map(group => {
    const keys = categories.members[group.key];
    const inside = items.filter(([key]) => keys.includes(key));
    return {group, keys, inside, value: groupTotal(totals, keys), sold: groupTotal(sold, keys)};
  })
    .filter(entry => entry.inside.length > 0)
    .sort((first, second) => second.value - first.value);
}

/** The change against the baseline of some categories together; nothing without a baseline. */
function Change({
  report,
  keys,
  value,
  currency,
}: {
  report: Report;
  keys: CategoryKey[];
  value: number;
  currency: string;
}) {
  const {baseline} = report;
  if (!baseline) return null;
  return <Delta value={value - groupTotal(baseline.categories, keys)} currency={currency} compact />;
}

/**
 * The overview's biggest groups, as knobs under the screen: each ring against the biggest one, its amount and how it
 * changed. A knob opens the group's payments. Four on a phone, all of them on a wide screen.
 */
export function CategoryKnobs({
  report,
  categories,
  currency,
  onOpenGroup,
}: Omit<Props, 'onFocus'> & {
  /** Opens Categories on this group's channel. */
  onOpenGroup: (group: GroupKey) => void;
}) {
  const groups = spendingGroups(report, categories).filter(({value}) => value >= 0.5);
  if (groups.length === 0) return null;
  return (
    <section aria-label="Top categories">
      <ul className="knobs">
        {groups.map(({group, keys, value}) => (
          <li key={group.key} style={colourStyle(groupColour(group.key))}>
            <button
              type="button"
              className="knob"
              aria-label={`${group.label}: ${money(value, currency)}. See its categories`}
              onClick={() => onOpenGroup(group.key)}
            >
              <Ring icon={group.icon} share={value / groups[0].value} />
              <span className="knob-value">{money(value, currency)}</span>
              <span className="knob-name">{group.short}</span>
              <Change report={report} keys={keys} value={value} currency={currency} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One group's bar, split by its categories, biggest first: each part names itself under the pointer. */
function SplitBar({
  parts,
  categories,
  total,
  currency,
}: {
  parts: Part[];
  categories: Categories;
  total: number;
  currency: string;
}) {
  // The part under the pointer, by its categories' keys.
  const [tip, setTip] = useState<string | null>(null);
  return (
    <div className="bar-fill is-split" onPointerLeave={() => setTip(null)}>
      {parts.map(part => {
        const id = part.keys.join(' ');
        const category = categories.byKey[part.keys[0]];
        return (
          <span
            key={id}
            className="bar-part"
            style={{flexGrow: part.value, '--part': part.colour} as CSSProperties}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') setTip(id);
            }}
          >
            {tip === id && (
              <ChartTip bottom="calc(100% + 6px)">
                <strong>
                  {part.keys.length > 1 ? (
                    `${part.keys.length} more`
                  ) : (
                    <>
                      <CategoryIcon icon={category.icon} /> {category.label}
                    </>
                  )}
                </strong>
                <span>
                  {money(part.value, currency)} · {share(part.value, total)}
                </span>
                {part.keys.length > 1 && (
                  <span>{part.keys.map(key => categories.byKey[key]?.label ?? key).join(', ')}</span>
                )}
              </ChartTip>
            )}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Spending by group of categories, as a mixer: a channel per group, biggest first, its ring the share of what was
 * spent, its fader against the biggest group, its amount and the change against the baseline. The channel picked (the
 * biggest at first) shows its categories beside the mixer, under it on a phone: its trend, a bar split by them, then
 * each one, its ring its share of the group. A category opens its payments.
 */
export function CategoryBreakdown({
  report,
  categories,
  currency,
  onFocus,
  picked,
  onPick,
  onEdit,
  onOpenCategory,
}: Props & {
  /** The mixer's channel picked here or by the overview's knob, kept while its payments are open. */
  picked: GroupKey | null;
  onPick: (group: GroupKey) => void;
  onEdit: () => void;
  onOpenCategory: (category: CategoryKey) => void;
}) {
  const {current, baseline, series} = report;
  // The categories that are not spending (money in, left out), shown on request.
  const [everyCategory, setEveryCategory] = useState(false);
  // The mixer, or a small chart per category.
  const [view, setView] = useState<CategoryView>(loadCategoryView);
  const trends = view === 'trends';
  const groups = spendingGroups(report, categories);
  const chosen = groups.find(entry => entry.group.key === picked) ?? groups[0];
  // The faders and rings are against what was spent: a group or a category that sold more than it bought stays at zero.
  const most = Math.max(1, groups[0]?.value ?? 0);
  const spenders = (chosen?.inside ?? []).filter(([, value]) => value >= 0.5);
  const spentInside = spenders.reduce((sum, [, value]) => sum + value, 0);
  const chosenSales = chosen && chosen.inside.length > 1 && boughtAndSold(chosen.value, chosen.sold, currency);
  const others = [...current.others]
    .filter(([, value]) => value.out + value.in >= 0.5)
    .sort((first, second) => second[1].out + second[1].in - (first[1].out + first[1].in));
  const trendOf = (keys: CategoryKey[]) => (
    <Trend
      values={series.map(item => groupTotal(item.categories, keys))}
      partial={series.map(item => item.partial !== null)}
      // The chosen period's place in the chart's series (all time marks nothing).
      marked={series.findIndex(item => item.period === report.period)}
      currency={currency}
    />
  );

  return (
    <section className="card">
      <header className="card-head">
        <h2 className="view-title">Categories</h2>
        <span className="view-total">{money(current.total, currency)}</span>
        {baseline && <span className="hint">change vs {baseline.label}</span>}
        <div className="segmented is-small" role="group" aria-label="Show the categories as">
          {(['list', 'trends'] as const).map(item => (
            <button
              key={item}
              type="button"
              aria-pressed={view === item}
              onClick={() => {
                setView(item);
                saveCategoryView(item);
              }}
            >
              {item === 'list' ? 'Mixer' : 'Trends'}
            </button>
          ))}
        </div>
        <button type="button" className="link-button" onClick={onEdit}>
          Edit categories
        </button>
      </header>
      {trends ? (
        <CategoryTrends report={report} categories={categories} currency={currency} onOpen={onOpenCategory} />
      ) : !chosen ? (
        <p className="empty">No spending in this period.</p>
      ) : (
        <div className="mixer-desk">
          <ul className="mixer">
            {groups.map(({group, keys, value}) => (
              <li
                key={group.key}
                className={`is-${group.key}`}
                style={{...colourStyle(groupColour(group.key)), '--level': Math.max(0, value) / most} as CSSProperties}
              >
                <button
                  type="button"
                  className="channel"
                  aria-pressed={group === chosen.group}
                  aria-controls="mixer-channel"
                  onClick={() => onPick(group.key)}
                >
                  <span className="channel-name">{group.label}</span>
                  <Ring icon={group.icon} share={Math.max(0, value) / Math.max(1, current.total)} />
                  <span className="lane" aria-hidden="true">
                    <span className="fader" />
                  </span>
                  <span className="channel-value">{cost(value, currency)}</span>
                  <span className="channel-share">{share(value, current.total)}</span>
                  <Change report={report} keys={keys} value={value} currency={currency} />
                </button>
              </li>
            ))}
          </ul>
          <div
            className="mixer-channel"
            id="mixer-channel"
            style={colourStyle(groupColour(chosen.group.key))}
            aria-live="polite"
          >
            <div className="mixer-channel-head">
              <h3>{chosen.group.label}</h3>
              {trendOf(chosen.keys)}
              <button
                type="button"
                className="link-button"
                onClick={() => onFocus({type: 'category', keys: chosen.keys})}
              >
                Its payments →
              </button>
            </div>
            {chosenSales && <p className="hint mixer-sales">{chosenSales}</p>}
            {spenders.length > 1 && (
              <SplitBar
                parts={partsOf(spenders, spentInside, groupColour(chosen.group.key))}
                categories={categories}
                total={spentInside}
                currency={currency}
              />
            )}
            <ul className="bars">
              {chosen.inside.map(([key, spent]) => {
                const category = categories.byKey[key];
                return (
                  <li key={key}>
                    <button type="button" className="bar-row" onClick={() => onFocus({type: 'category', keys: [key]})}>
                      <Ring icon={category.icon} share={Math.max(0, spent) / Math.max(1, spentInside)} />
                      <span className="bar-name">{category.label}</span>
                      <span className="bar-value">
                        {spent <= -0.5 ? <span className="is-in">{cost(spent, currency)}</span> : cost(spent, currency)}
                      </span>
                      <span className="bar-note">
                        {boughtAndSold(spent, current.sold.get(key) ?? 0, currency) ??
                          `${share(spent, current.total)} of all`}
                      </span>
                      <span className="bar-change">
                        <Change report={report} keys={[key]} value={spent} currency={currency} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      {/* What is not spending, on request under the mixer: the head keeps to its title and actions. */}
      {!trends && others.length > 0 && (
        <button type="button" className="link-button bars-more" onClick={() => setEveryCategory(shown => !shown)}>
          {everyCategory ? 'Hide what is not spending' : `Show what is not spending (${others.length})`}
        </button>
      )}
      {!trends && everyCategory && others.length > 0 && (
        <>
          <h3 className="bars-heading">Not counted as spending</h3>
          <ul className="bars">
            {others.map(([key, value]) => {
              const category = categories.byKey[key];
              return (
                <li key={key} style={colourStyle(categories.colours[key])}>
                  <button type="button" className="bar-row" onClick={() => onFocus({type: 'category', keys: [key]})}>
                    <Ring icon={category?.icon} share={0} />
                    <span className="bar-name">{category?.label ?? key}</span>
                    <span className="bar-value">
                      {value.out >= 0.5 && `${money(value.out, currency)} out`}
                      {value.out >= 0.5 && value.in >= 0.5 && <small> · </small>}
                      {value.in >= 0.5 && <span className="is-in">{money(value.in, currency)} in</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** The stores where the money went, biggest first, each ring against the biggest store. */
export function StoreBreakdown({
  report,
  categories,
  currency,
  onFocus,
  preview,
  onEdit,
  onOpenStore,
  duplicates,
  onDuplicates,
}: Props & {
  /** The overview shows the top few only, with a link to the full view. */
  preview?: {limit: number; onSeeAll: () => void};
  onEdit: () => void;
  onOpenStore: (store: {key: string; name: string}) => void;
  /** Look-alike stores waiting in the duplicates deck. */
  duplicates?: number;
  onDuplicates?: () => void;
}) {
  const [query, setQuery] = useState('');
  const stores = [...report.current.stores.values()]
    .filter(store => store.total >= 0.5)
    .sort((first, second) => second.total - first.total);
  const words = plain(query).split(/\s+/).filter(Boolean);
  const shown = preview
    ? stores.slice(0, preview.limit)
    : stores.filter(store => words.every(word => plain(store.name).includes(word)));
  const max = Math.max(1, ...stores.map(store => store.total));
  return (
    <>
      {/* Look-alike stores, as the overview's prompts: one tap opens their deck. */}
      {!preview && Boolean(duplicates) && onDuplicates && (
        <button type="button" className="sort-banner" onClick={onDuplicates}>
          {duplicates === 1 ? '2 stores may be the same' : `${duplicates} pairs of stores may be the same`}
          <span className="sort-banner-go" aria-hidden="true">
            ›
          </span>
        </button>
      )}
      <section className={`card${preview ? ' is-preview' : ''}`}>
        <header className="card-head">
          <h2 className={preview ? undefined : 'view-title'}>{preview ? 'Top stores' : 'Stores'}</h2>
          {!preview && <span className="hint">{stores.length} this period</span>}
          {preview ? (
            stores.length > preview.limit && (
              <button type="button" className="link-button" onClick={preview.onSeeAll}>
                All {stores.length} stores →
              </button>
            )
          ) : (
            <button type="button" className="link-button" onClick={onEdit}>
              Edit stores
            </button>
          )}
        </header>
        {!preview && stores.length > 8 && (
          <input
            className="text-input card-search"
            type="search"
            aria-label="Find a store"
            placeholder="Find a store"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        )}
        {stores.length === 0 ? (
          <p className="empty">No spending in this period.</p>
        ) : shown.length === 0 ? (
          <p className="empty">No store matches.</p>
        ) : (
          <ul className="bars">
            {shown.map(store => {
              const category = categories.byKey[store.category];
              return (
                <li key={store.key} className="bar-item" style={colourStyle(categories.colours[store.category])}>
                  <button
                    type="button"
                    className={`bar-row${preview ? '' : ' has-trend'}`}
                    onClick={() => onFocus({type: 'store', key: store.key, name: store.name})}
                  >
                    <Ring icon={category?.icon} share={store.total / max} />
                    <span className="bar-name">
                      <Name>{store.name}</Name>
                      <span className="visually-hidden">, {category?.label}</span>
                    </span>
                    {!preview && (
                      <Trend
                        values={report.series.map(item => item.stores.get(store.key)?.total ?? 0)}
                        partial={report.series.map(item => item.partial !== null)}
                        marked={report.series.findIndex(item => item.period === report.period)}
                        currency={currency}
                      />
                    )}
                    <span className="bar-value">{money(store.total, currency)}</span>
                    <span className="bar-note">{category?.label}</span>
                    <span className="bar-change muted">{paymentCount(store.visits)}</span>
                  </button>
                  <EditButton
                    label={`Edit ${store.name}: name and category`}
                    onClick={() => onOpenStore({key: store.key, name: store.name})}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
