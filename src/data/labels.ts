import {saveLabels, saveTrip} from '../api';
import {withLabel, withoutLabel} from '../labels';
import {paymentCount} from '../text';
import {tripKeyOf} from '../trips';
import type {Labels, Trip} from '../types';
import type {DataContext} from './model';

/** The changes to labels and to the trips some of them are. */
export function useLabelActions({data, dataNow, change, setNotice, focus, setFocus}: DataContext) {
  /** Renames a label on every payment that has it (every currency); an existing label of that name absorbs it. */
  async function renameLabel(label: string, newLabel: string) {
    if (!data) return;
    const changes: Labels = {};
    for (const [id, list] of Object.entries(data.labels)) {
      if (!list.some(item => item.toLowerCase() === label.toLowerCase())) continue;
      changes[id] = withLabel(withoutLabel(list, label), newLabel);
    }
    if (focus?.type === 'label' && focus.key.toLowerCase() === label.toLowerCase()) {
      setFocus({type: 'label', key: newLabel});
    }
    // A trip keeps being one under its new name.
    const key = tripKeyOf(data.trips, label);
    if (key !== undefined) {
      const trip = data.trips[key];
      const trips = {...data.trips};
      delete trips[key];
      trips[newLabel] = trip;
      await change({trips}, async () => {
        await saveTrip(key, null);
        await saveTrip(newLabel, trip);
      });
    }
    await setLabels(changes);
  }

  /** Takes a label off every payment that has it; its Undo puts it back on them, and its trip with it. */
  async function deleteLabel(label: string) {
    if (!data) return;
    const changes: Labels = {};
    for (const [id, list] of Object.entries(data.labels)) {
      if (list.some(item => item.toLowerCase() === label.toLowerCase())) changes[id] = withoutLabel(list, label);
    }
    if (focus?.type === 'label' && focus.key.toLowerCase() === label.toLowerCase()) setFocus(null);
    const tripKey = tripKeyOf(data.trips, label);
    const trip = tripKey === undefined ? null : data.trips[tripKey];
    if (tripKey !== undefined) await setTrip(label, null);
    await setLabels(changes);
    const count = Object.keys(changes).length;
    setNotice({
      tone: 'info',
      text: `The label "${label}" is taken off ${paymentCount(count)}.`,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          const now = dataNow();
          if (!now) return;
          const back: Labels = Object.fromEntries(
            Object.keys(changes).map(id => [id, withLabel(now.labels[id] ?? [], label)]),
          );
          void change({labels: {...now.labels, ...back}}, () => saveLabels(back));
          if (tripKey !== undefined && trip) {
            void change({trips: {...now.trips, [tripKey]: trip}}, () => saveTrip(tripKey, trip));
          }
        },
      },
    });
  }

  /** Marks a label as a trip, with its days when set by hand (null unmarks it). */
  async function setTrip(label: string, trip: Trip | null) {
    if (!data) return;
    const key = tripKeyOf(data.trips, label) ?? label;
    const trips = {...data.trips};
    if (trip) trips[key] = trip;
    else delete trips[key];
    await change({trips}, () => saveTrip(key, trip));
  }

  /** Each payment's new list of labels (an empty one takes them all off). */
  async function setLabels(changes: Labels) {
    if (!data) return;
    const labels = {...data.labels};
    for (const [id, list] of Object.entries(changes)) {
      if (list.length) labels[id] = list;
      else delete labels[id];
    }
    await change({labels}, () => saveLabels(changes));
  }

  return {renameLabel, deleteLabel, setTrip, setLabels};
}
