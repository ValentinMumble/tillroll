import type {Categories} from '../categories';
import {money} from '../format';
import {useFromOrder} from '../orders';
import {bankName} from '../banks';
import {givenTitle} from '../rowPicks';
import type {Row} from '../rows';
import {saysMore} from '../text';
import type {CategoryKey, Labels} from '../types';
import {CategorySheet, type Scope} from './CategorySheet';
import {Name} from './Name';
import {PaidBackBy, PaybackPicker} from './PaybackPicker';
import {PaymentDetail} from './PaymentDetail';
import {PaymentLabels} from './PaymentLabels';

interface Props {
  /** The payments it is open for, one at least. */
  sheet: Row[];
  /** The period's payments, and every period's. */
  rows: Row[];
  allRows: Row[];
  currency: string;
  categories: Categories;
  /** The money in that gave each payment back. */
  given: Map<string, Row[]>;
  labelNames: string[];
  onLabels: (changes: Labels) => void;
  onFocusLabel: (label: string) => void;
  onCategorize: (rows: Row[], category: CategoryKey | null, scope: string) => void;
  onCreateCategory: (rows: Row[], label: string, icon: string, scope: string) => void;
  onPayback: (row: Row, paymentId: string | null) => void;
  onClose: () => void;
}

/** The category sheet of one payment (with what paid it back and its labels) or of the ones ticked. */
export function PaymentSheet({
  sheet,
  rows,
  allRows,
  currency,
  categories,
  given,
  labelNames,
  onLabels,
  onFocusLabel,
  onCategorize,
  onCreateCategory,
  onPayback,
  onClose,
}: Props) {
  const fromOrder = useFromOrder(sheet.length === 1 ? sheet[0] : undefined);
  // The category sheet: where the choice applies, and what it shows.
  const sheetStores = [...new Set(sheet.map(row => row.store))];
  // A whole store is asked first when it changes other payments than these: a slip there moves years of them. The ones
  // with a category of their own keep it.
  function askWholeStore(label: string | null) {
    const ids = new Set(sheet.map(row => row.id));
    const keys = new Set(sheet.map(row => row.storeKey));
    const others = allRows.filter(row => keys.has(row.storeKey) && !ids.has(row.id) && !row.ownCategory).length;
    if (others === 0) return null;
    const stores = sheetStores.length === 1 ? `all of ${sheetStores[0]}` : `these ${sheetStores.length} stores`;
    const where = label ? `in ${label}` : `back to the automatic category`;
    return `Put ${stores} ${where}? It changes ${others} other ${others === 1 ? 'payment' : 'payments'} too, and the next ones.`;
  }
  const scopes: Scope[] =
    sheet.length === 1
      ? [
          {
            key: 'payment',
            label: 'This payment',
            hint: (
              <>
                This payment only: the others at <Name>{sheet[0].store}</Name> keep theirs
              </>
            ),
          },
          {
            key: 'from',
            label: 'From here on',
            hint: (
              <>
                This payment and the later ones at <Name>{sheet[0].store}</Name>: the earlier ones keep their category
              </>
            ),
            once: true,
          },
          {
            key: 'store',
            label: 'Whole store',
            hint: (
              <>
                Every payment at <Name>{sheet[0].store}</Name>, past and future
              </>
            ),
            ask: askWholeStore,
            first: true,
          },
        ]
      : [
          {key: 'payment', label: `Only these ${sheet.length}`, hint: `These ${sheet.length} payments only`},
          {
            key: 'store',
            label: sheetStores.length === 1 ? 'Whole store' : 'Their stores',
            hint:
              sheetStores.length === 1
                ? `Every payment at ${sheetStores[0]}, past and future`
                : `Every payment at these ${sheetStores.length} stores, past and future`,
            ask: askWholeStore,
          },
        ];
  const sheetCategories = new Set(sheet.map(row => row.category));

  return (
    <CategorySheet
      title={sheet.length === 1 ? <Name>{sheet[0].store}</Name> : `${sheet.length} payments`}
      detail={
        sheet.length === 1 ? (
          <PaymentDetail row={sheet[0]} />
        ) : (
          `${sheetStores.length === 1 ? sheetStores[0] : `${sheetStores.length} stores`} · ${money(
            sheet.reduce((sum, row) => sum + row.spend, 0),
            currency,
            true,
          )}`
        )
      }
      scopes={scopes}
      categories={categories}
      current={sheetCategories.size === 1 ? [...sheetCategories][0] : null}
      guess={sheet.every(row => row.basis !== 'picked')}
      bankText={
        sheet.length === 1 && saysMore(sheet[0].description, sheet[0].store)
          ? `${bankName(sheet[0].bank ?? 'Revolut')}: ${sheet[0].description}`
          : null
      }
      fromOrder={fromOrder}
      payback={
        sheet.length !== 1 ? null : sheet[0].amount > 0 ? (
          <PaybackPicker
            row={rows.find(row => row.id === sheet[0].id) ?? sheet[0]}
            rows={allRows}
            onLink={paymentId => {
              onPayback(sheet[0], paymentId);
              onClose();
            }}
          />
        ) : (
          given.has(sheet[0].id) && (
            <PaidBackBy
              credits={given.get(sheet[0].id) ?? []}
              onUnlink={credit => {
                onPayback(credit, null);
                onClose();
              }}
            />
          )
        )
      }
      paybackTitle={sheet.length === 1 && sheet[0].amount < 0 ? givenTitle(given.get(sheet[0].id)) : undefined}
      labels={
        sheet.length === 1 && (
          <PaymentLabels
            // The payment as it is now: labels added in the sheet show at once.
            row={rows.find(row => row.id === sheet[0].id) ?? sheet[0]}
            names={labelNames}
            worded
            onLabels={onLabels}
            onFocusLabel={label => {
              onClose();
              onFocusLabel(label);
            }}
          />
        )
      }
      onPick={(category, scope) => onCategorize(sheet, category, scope)}
      onCreate={(label, icon, scope) => onCreateCategory(sheet, label, icon, scope)}
      onClose={onClose}
    />
  );
}
