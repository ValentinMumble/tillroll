/* What the parts of the saving route check alike, before anything is kept. */

export const isCategoryKey = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9-]{2,60}$/.test(value);

export const isStoreKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 200;

export const isDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

export const isAmount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 1e9;

export const isText = (value: unknown, length: number) => typeof value === 'string' && value.length <= length;

export const isShare = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;

export const isName = (value: unknown) => typeof value === 'string' && value.trim().length > 0 && value.length <= 60;
