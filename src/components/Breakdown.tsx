import {type CSSProperties, useState} from 'react';
import {type Categories, colourStyle, GROUPS, groupColour, groupTotal} from '../categories';
import {smoothPath} from '../curve';
import {money} from '../format';
import type {Report} from '../report';
import {type CategoryView, loadCategoryView, saveCategoryView} from '../storage';
import type {CategoryKey, GroupKey} from '../types';
import {CategoryTrends} from './CategoryTrends';
import {ChartTip} from './ChartTip';
import {Delta} from './Delta';
import {paymentCount, plain} from '../text';

/** What the payment list is narrowed to: a category, a store, a label (over all time), or the payments to check. */
export type Focus =
  | {type: 'category'; keys: CategoryKey[]}
  | {type: 'store'; key: string; name: string}
  | {type: 'label'; key: string}
  | {type: 'check'};

interface Props {
  report: Report;
  categories: Categories;
  currency: string;
  focus: Focus | null;
  onFocus: (focus: Focus | null) => void;
  /** The overview shows the top few only, with a link to the full view. */
  preview?: {limit: number; onSeeAll: () => void};
}

function share(part: number, whole: number) {
  if (whole <= 0) return '';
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

function SeeAll({count, noun, onClick}: {count: number; noun: string; onClick: () => void}) {
  return (
    <button type="button" className="link-button" onClick={onClick}>
      All {count} {noun} →
    </button>
  );
}

/**
 * Spending by group of categories, biggest first, with the change against the baseline; each group opens on its
 * categories (the full view only). A group's bar is split by its categories, biggest first, from its colour to
 * lighter steps, each part naming itself under the pointer. A row narrows the payments to its group or category.
 */
export function CategoryBreakdown({
  report,
  categories,
  currency,
  focus,
  onFocus,
  preview,
  onEdit,
  onOpenCategory,
}: Props & {onEdit: () => void; onOpenCategory?: (category: CategoryKey) => void}) {
  const {current, baseline, series} = report;
  // The categories that are not spending (money in, left out), shown on request.
  const [everyCategory, setEveryCategory] = useState(false);
  // A list, or a small chart per category (the full view only).
  const [view, setView] = useState<CategoryView>(loadCategoryView);
  // The groups opened on their categories.
  const [open, setOpen] = useState<GroupKey[]>([]);
  // The part of a group's bar under the pointer, by its categories' keys.
  const [tip, setTip] = useState<string | null>(null);
  const trends = !preview && onOpenCategory && view === 'trends';
  const items = [...current.categories]
    .filter(([, value]) => value >= 0.5)
    .sort((first, second) => second[1] - first[1]);
  // Each group with spending, its categories that spent inside it.
  const groups = GROUPS.map(group => {
    const keys = categories.members[group.key];
    const inside = items.filter(([key]) => keys.includes(key));
    return {group, keys, inside, value: inside.reduce((sum, [, value]) => sum + value, 0)};
  })
    .filter(entry => entry.inside.length > 0)
    .sort((first, second) => second.value - first.value);
  const others = [...current.others]
    .filter(([, value]) => value.out + value.in >= 0.5)
    .sort((first, second) => second[1].out + second[1].in - (first[1].out + first[1].in));
  const shown = preview ? groups.slice(0, preview.limit) : groups;
  const max = Math.max(1, ...groups.map(entry => entry.value));
  // The chosen period's place in the chart's series (all time marks nothing).
  const marked = series.findIndex(item => item.period === report.period);
  const focused = focus?.type === 'category' ? focus.keys : [];
  const isFocused = (keys: CategoryKey[]) => keys.length === focused.length && keys.every(key => focused.includes(key));

  /** A group's or a category's row: its name, its trend, what it spent, the change, its bar (a group's in parts). */
  function row(icon: string, label: string, keys: CategoryKey[], value: number, active: boolean, parts?: Part[]) {
    return (
      <button
        type="button"
        className={`bar-row${active ? ' is-active' : ''}${preview ? '' : ' has-trend'}`}
        aria-pressed={active}
        onClick={() => onFocus(active ? null : {type: 'category', keys})}
      >
        <span className="bar-label">
          <span className="bar-icon" aria-hidden="true">
            {icon}
          </span>
          <span className="bar-name">{label}</span>
        </span>
        {!preview && (
          <Trend
            values={series.map(item => groupTotal(item.categories, keys))}
            partial={series.map(item => item.partial !== null)}
            marked={marked}
            currency={currency}
          />
        )}
        <span className="bar-value">
          {money(value, currency)} <small>{share(value, current.total)}</small>
        </span>
        <span className="bar-change">
          {baseline && <Delta value={value - groupTotal(baseline.categories, keys)} currency={currency} compact />}
        </span>
        <span className={`bar-track${parts ? ' is-split' : ''}`}>
          {parts ? (
            <span
              className="bar-fill is-split"
              style={{width: `${(value / max) * 100}%`}}
              onPointerLeave={() => setTip(null)}
            >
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
                    {/* Its emoji, when the part is wide enough to hold it (see .bar-part-icon). */}
                    {part.keys.length === 1 && (
                      <span className="bar-part-icon" aria-hidden="true">
                        {category.icon}
                      </span>
                    )}
                    {tip === id && (
                      <ChartTip bottom="12px">
                        <strong>
                          {part.keys.length > 1 ? `${part.keys.length} more` : `${category.icon} ${category.label}`}
                        </strong>
                        <span>
                          {money(part.value, currency)} · {share(part.value, value)}
                        </span>
                        {part.keys.length > 1 && (
                          <span>{part.keys.map(key => categories.byKey[key]?.label ?? key).join(', ')}</span>
                        )}
                      </ChartTip>
                    )}
                  </span>
                );
              })}
            </span>
          ) : (
            <span className="bar-fill" style={{width: `${(value / max) * 100}%`}} />
          )}
        </span>
      </button>
    );
  }

  return (
    <section className={`card${preview ? ' is-preview' : ''}`}>
      <header className="card-head">
        <h2 className={preview ? undefined : 'view-title'}>{preview ? 'Top categories' : 'Categories'}</h2>
        {!preview && <span className="view-total">{money(current.total, currency)}</span>}
        {baseline && !preview && <span className="hint">change vs {baseline.label}</span>}
        {preview ? (
          items.length > shown.length && <SeeAll count={items.length} noun="categories" onClick={preview.onSeeAll} />
        ) : (
          <>
            {onOpenCategory && (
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
                    {item === 'list' ? 'List' : 'Trends'}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="link-button" onClick={onEdit}>
              Edit categories
            </button>
          </>
        )}
      </header>
      {trends ? (
        <CategoryTrends report={report} categories={categories} currency={currency} onOpen={onOpenCategory} />
      ) : items.length === 0 ? (
        <p className="empty">No spending in this period.</p>
      ) : (
        <ul className="bars">
          {shown.map(({group, keys, inside, value}) => {
            const active = isFocused(keys);
            const opened = !preview && open.includes(group.key);
            const toggle = `${opened ? 'Hide' : 'Show'} the categories in ${group.label}`;
            const parts = partsOf(inside, value, groupColour(group.key));
            return (
              <li key={group.key} style={colourStyle(groupColour(group.key))}>
                <div className="bar-item">
                  {row(group.icon, group.label, keys, value, active, parts)}
                  {!preview && (
                    <button
                      type="button"
                      className="row-edit bar-open"
                      aria-expanded={opened}
                      aria-controls={`group-${group.key}`}
                      aria-label={toggle}
                      title={toggle}
                      onClick={() => setOpen(opened ? open.filter(key => key !== group.key) : [...open, group.key])}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M9 6l6 6-6 6" />
                      </svg>
                    </button>
                  )}
                </div>
                {opened && (
                  <ul className="bars bar-sub" id={`group-${group.key}`}>
                    {inside.map(([key, spent]) => {
                      const category = categories.byKey[key];
                      // Its bar in its part's shade, so the list under the group reads its bar.
                      const part = parts.find(item => item.keys.includes(key));
                      return (
                        <li key={key} style={{'--part': part?.colour} as CSSProperties}>
                          {row(category.icon, category.label, [key], spent, !active && focused.includes(key))}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {/* What is not spending, on request under the list: the head keeps to its title and actions. */}
      {!preview && !trends && others.length > 0 && (
        <button type="button" className="link-button bars-more" onClick={() => setEveryCategory(shown => !shown)}>
          {everyCategory ? 'Hide what is not spending' : `Show what is not spending (${others.length})`}
        </button>
      )}
      {!preview && !trends && everyCategory && others.length > 0 && (
        <>
          <h3 className="bars-heading">Not counted as spending</h3>
          <ul className="bars">
            {others.map(([key, value]) => {
              const category = categories.byKey[key];
              const active = focus?.type === 'category' && focus.keys.includes(key);
              return (
                <li key={key} style={colourStyle(categories.colours[key])}>
                  <button
                    type="button"
                    className={`bar-row is-other${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onFocus(active ? null : {type: 'category', keys: [key]})}
                  >
                    <span className="bar-label">
                      <span className="bar-icon" aria-hidden="true">
                        {category?.icon}
                      </span>
                      {category?.label ?? key}
                    </span>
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

/** The stores where the money went, biggest first. */
export function StoreBreakdown({
  report,
  categories,
  currency,
  focus,
  onFocus,
  preview,
  onEdit,
  onOpenStore,
  duplicates,
  onDuplicates,
}: Props & {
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
          <span aria-hidden="true">👯</span>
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
            stores.length > preview.limit && <SeeAll count={stores.length} noun="stores" onClick={preview.onSeeAll} />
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
              const active = focus?.type === 'store' && focus.key === store.key;
              return (
                <li key={store.key} className="bar-item" style={colourStyle(categories.colours[store.category])}>
                  <button
                    type="button"
                    className={`bar-row${active ? ' is-active' : ''}${preview ? '' : ' has-trend'}`}
                    aria-pressed={active}
                    onClick={() => onFocus(active ? null : {type: 'store', key: store.key, name: store.name})}
                  >
                    <span className="bar-label">
                      <span className="cat-dot" role="img" aria-label={categories.byKey[store.category]?.label} />
                      <span className="store-cat-icon" aria-hidden="true">
                        {categories.byKey[store.category]?.icon}
                      </span>
                      <span className="bar-name">{store.name}</span>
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
                    <span className="bar-change bar-visits muted">{paymentCount(store.visits)}</span>
                    <span className="bar-track">
                      <span className="bar-fill" style={{width: `${(store.total / max) * 100}%`}} />
                    </span>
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

/** The pencil beside a store: opens its name and category. */
function EditButton({label, onClick}: {label: string; onClick: () => void}) {
  return (
    <button type="button" className="row-edit" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
      </svg>
    </button>
  );
}
