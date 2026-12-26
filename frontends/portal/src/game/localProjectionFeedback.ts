import {readTurnFeedback, type LocalProjectionFeedbackConfig,
  type MatchDisplay, type MoveProjectionBranch} from './matchBoardLayout';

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

function plainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function alternativeEntries(alternative: unknown) {
  if (!plainRecord(alternative)) return;
  const entries = Object.entries(alternative);
  if (!entries.length || entries.length > 8 || entries.some(([key, value]) =>
    !alternativeText(key) || !(alternativeText(value) || typeof value === 'boolean' || Number.isSafeInteger(value)))) return;
  return entries;
}

function matchesAlternatives(alternatives: unknown[], move: unknown): boolean {
  if (alternatives.length < 2 || alternatives.length > 4) return false;
  let matched = false;
  for (const alternative of alternatives) {
    const entries = alternativeEntries(alternative);
    if (!entries) return false;
    matched ||= entries.every(([key, value]) => own(move, key) === value);
  }
  return matched;
}

function branchPathSegment(value: unknown): value is string {
  return alternativeText(value) && (!value.startsWith('$') || value === '$actor' ||
    value === '$next' || (value.startsWith('$move:') && value.length > '$move:'.length));
}

function branchPaths(value: unknown, required: boolean): value is Record<string, string[]> {
  if (!plainRecord(value)) return false;
  const entries = Object.entries(value);
  return (!required || entries.length > 0) && entries.length <= 8 &&
    entries.every(([name, path]) => alternativeText(name) && Array.isArray(path) &&
      path.length > 0 && path.length <= 8 && Array.from(path).every(branchPathSegment));
}

function resolveBranch(config: {branches: MoveProjectionBranch[]}, move: unknown) {
  if (!plainRecord(config) || Object.keys(config).length !== 1) return;
  const branches = own(config, 'branches');
  if (!Array.isArray(branches) || branches.length < 2 || branches.length > 4) return;
  let selected: Pick<MoveProjectionBranch, 'before' | 'after'> | undefined;
  for (const branch of branches) {
    if (!plainRecord(branch) || Object.keys(branch).some(key => !['when_move', 'before', 'after'].includes(key))) return;
    const before = own(branch, 'before');
    const after = own(branch, 'after');
    const entries = alternativeEntries(own(branch, 'when_move'));
    const validBefore = branchPaths(before, false);
    if (!entries || !branchPaths(after, true) || (!validBefore && Object.hasOwn(branch, 'before'))) return;
    if (!entries.every(([key, value]) => own(move, key) === value)) continue;
    if (selected) return;
    selected = {before:validBefore ? before : undefined,after};
  }
  return selected;
}

export function permitsProjectionFeedback(config: LocalProjectionFeedbackConfig, move: unknown): boolean {
  if ('branches' in config) return !!resolveBranch(config, move);
  if (Array.isArray(config.when_move)) return matchesAlternatives(config.when_move, move);
  const when = fields(config.when_move);
  return !!when?.length && when.every(([key, value]) => value !== null && scalar(value) && own(move, key) === value);
}

export function localFeedbackInput(config: LocalProjectionFeedbackConfig, move: unknown, actor: number, next: number,
    beforeView: unknown, afterView: unknown): LocalFeedbackInput | null {
  const branch = 'branches' in config;
  const paths = branch ? resolveBranch(config, move) : config;
  if (!paths) return null;
  const select = (view: unknown, specification: unknown) => {
    // Branch keys and paths have already been validated with Unicode scalar lengths.
    const entries = branch ? Object.entries(specification as Record<string, unknown>) : fields(specification);
    if (!entries) return null;
    const selected: Record<string, Scalar> = Object.create(null);
    for (const [name, path] of entries) {
      if (!Array.isArray(path) || !path.length || path.length > 8) return null;
      let value = view;
      for (const segment of path) {
        if (typeof segment !== 'string' || (!branch && (!segment || segment.length > 80))) return null;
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
  const before = select(beforeView, paths.before ?? {});
  const after = select(afterView, paths.after);
  return before && after && Object.keys(after).length ? {actor, next, before, after} : null;
}

export function readLocalProjectionFeedback(display: MatchDisplay, result: unknown) {
  const entries = fields(result);
  return entries && entries.every(([, value]) => value !== null && scalar(value))
    ? readTurnFeedback(display, result) : null;
}
