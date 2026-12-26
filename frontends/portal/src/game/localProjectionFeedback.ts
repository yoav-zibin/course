import {readTurnFeedback, type LocalProjectionFeedback, type MatchDisplay} from './matchBoardLayout';

type Scalar = null | string | number | boolean;
export type LocalFeedbackInput = {actor: number; next: number; before: Record<string, Scalar>; after: Record<string, Scalar>};

function scalar(value: unknown): value is Scalar {
  return value === null || typeof value === 'boolean' ||
    (typeof value === 'string' && value.length <= 80) || (typeof value === 'number' && Number.isFinite(value));
}

function own(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object' && Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key] : undefined;
}

function fields(value: unknown): [string, unknown][] | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const entries = Object.entries(value);
  if (entries.length > 8 || entries.some(([key]) => !key || key.length > 80)) return;
  return entries;
}

function alternativeText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160 &&
    !/[\uD800-\uDFFF]/u.test(value) && Array.from(value).length <= 80;
}

function matchesAlternatives(alternatives: unknown[], move: unknown): boolean {
  if (alternatives.length < 2 || alternatives.length > 4) return false;
  let matched = false;
  for (const alternative of alternatives) {
    if (!alternative || typeof alternative !== 'object' || Array.isArray(alternative)) return false;
    const prototype = Object.getPrototypeOf(alternative);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const entries = Object.entries(alternative);
    if (!entries.length || entries.length > 8 || entries.some(([key, value]) =>
      !alternativeText(key) || !(alternativeText(value) || typeof value === 'boolean' || Number.isSafeInteger(value)))) return false;
    matched ||= entries.every(([key, value]) => own(move, key) === value);
  }
  return matched;
}

export function permitsProjectionFeedback(config: LocalProjectionFeedback, move: unknown): boolean {
  if (Array.isArray(config.when_move)) return matchesAlternatives(config.when_move, move);
  const when = fields(config.when_move);
  return !!when?.length && when.every(([key, value]) => value !== null && scalar(value) && own(move, key) === value);
}

export function localFeedbackInput(config: LocalProjectionFeedback, move: unknown, actor: number, next: number,
    beforeView: unknown, afterView: unknown): LocalFeedbackInput | null {
  const select = (view: unknown, specification: unknown) => {
    const entries = fields(specification);
    if (!entries) return null;
    const selected: Record<string, Scalar> = Object.create(null);
    for (const [name, path] of entries) {
      if (!Array.isArray(path) || !path.length || path.length > 8) return null;
      let value = view;
      for (const segment of path) {
        if (typeof segment !== 'string' || !segment || segment.length > 80) return null;
        if (!segment.startsWith('$')) {
          value = own(value, segment);
          continue;
        }
        const index = segment === '$actor' ? actor : segment === '$next' ? next :
          segment.startsWith('$move:') ? own(move, segment.slice(6)) : undefined;
        if (!Array.isArray(value) || typeof index !== 'number' || !Number.isSafeInteger(index) || index < 0) return null;
        value = own(value, String(index));
      }
      if (!scalar(value)) return null;
      selected[name] = value;
    }
    return selected;
  };
  const before = select(beforeView, config.before ?? {});
  const after = select(afterView, config.after);
  return before && after && Object.keys(after).length ? {actor, next, before, after} : null;
}

export function readLocalProjectionFeedback(display: MatchDisplay, result: unknown) {
  const entries = fields(result);
  return entries && entries.every(([, value]) => value !== null && scalar(value))
    ? readTurnFeedback(display, result) : null;
}
