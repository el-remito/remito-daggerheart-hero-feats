/**
 * icon-size.mjs
 * How big a Feat's icon is drawn (v1.12.0): the presets, the custom percentage, and
 * the rule that joins a user's own choice to the table default the GM sets.
 *
 * PURE — plain values in, plain values out. The two settings live in settings.mjs and
 * the custom properties they become are written by display/icon-size.mjs; this file
 * decides everything in between, so node can exercise it.
 *
 * Two stored shapes, both read through a normalizer on every access (the defensive-
 * reader contract `recency` and `automation` keep):
 *
 *   preference (client, one per browser)  { mode, percent, compact, pushSeen }
 *   table default (world, the GM's)        { mode, percent, compact, pushedAt }
 *
 * A preference's `mode` may be FOLLOW, which is what makes "the GM's default" mean
 * something: a client setting cannot otherwise tell "picked Small" from "never touched
 * it". A table default cannot follow anything, so FOLLOW is not one of its modes.
 */

/** Today's icon, and what every percentage is measured against. */
export const BASE_ICON_PX = 34;

/** The three named sizes. Small IS the size every Feat row had before v1.12.0. */
export const ICON_PRESETS = { small: 34, medium: 48, large: 64 };

/** A preference that has not chosen a size of its own: it draws the table default. */
export const FOLLOW_MODE = 'follow';

/** Every mode a table default may hold. A preference may also hold FOLLOW_MODE. */
export const ICON_MODES = ['small', 'medium', 'large', 'custom'];

/**
 * The custom percentage. Never below 100: "smaller than today" was not asked for, and a
 * row icon smaller than its own chips reads as a bug. 200% (68px) is still shorter than
 * a row that carries a Requires line.
 */
export const ICON_PERCENT = { min: 100, max: 200, step: 5 };

export const DEFAULT_ICON_TABLE = { mode: 'small', percent: 100, compact: false, pushedAt: 0 };

export const DEFAULT_ICON_PREFERENCE = {
  mode: FOLLOW_MODE,
  percent: 100,
  compact: false,
  pushSeen: 0
};

/** A percentage on the step, inside the bounds. Junk reads as 100, i.e. today. */
export function clampPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return ICON_PERCENT.min;
  const stepped = Math.round(n / ICON_PERCENT.step) * ICON_PERCENT.step;
  return Math.min(ICON_PERCENT.max, Math.max(ICON_PERCENT.min, stepped));
}

/** A timestamp, or 0. */
function stamp(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * The GM's table default. `percent` is kept on a preset rather than cleared, but the
 * Display dialog does not restore it: entering Custom starts from the size in effect,
 * which is where the slider already sits, so the icon never jumps on unlocking it.
 */
export function normalizeIconTable(stored) {
  const s = stored && typeof stored === 'object' ? stored : {};
  return {
    mode: ICON_MODES.includes(s.mode) ? s.mode : DEFAULT_ICON_TABLE.mode,
    percent: clampPercent(s.percent ?? DEFAULT_ICON_TABLE.percent),
    compact: s.compact === true,
    pushedAt: stamp(s.pushedAt)
  };
}

/** One user's own choice. Anything unrecognized falls back to following the table. */
export function normalizeIconPreference(stored) {
  const s = stored && typeof stored === 'object' ? stored : {};
  return {
    mode: s.mode === FOLLOW_MODE || ICON_MODES.includes(s.mode) ? s.mode : FOLLOW_MODE,
    percent: clampPercent(s.percent ?? DEFAULT_ICON_PREFERENCE.percent),
    compact: s.compact === true,
    pushSeen: stamp(s.pushSeen)
  };
}

/**
 * The main icon's size in whole pixels for one choice — a preset's own number, or the
 * percentage of BASE_ICON_PX. A FOLLOW choice has no size of its own; resolve it first.
 */
export function iconPixels({ mode, percent }) {
  if (mode === 'custom') return Math.round((BASE_ICON_PX * clampPercent(percent)) / 100);
  return ICON_PRESETS[mode] ?? BASE_ICON_PX;
}

/**
 * A size in pixels as a whole percentage of today's icon, for display: Medium reads 141
 * and Large 188. Not stepped or clamped — it reports a size, it does not choose one.
 */
export function percentOf(px) {
  return Math.round((px / BASE_ICON_PX) * 100);
}

/**
 * What this user's windows draw.
 *
 *   px            the main Feat icon, in pixels
 *   scale         px against today's 34px
 *   compactScale  the factor the compact icons (22px lists, the 28px change prompt) are
 *                 drawn at: the same `scale` when the choice says so, otherwise 1
 *   following     the size came from the table default
 *
 * A FOLLOW preference takes the table's compact switch along with its size, so a push
 * sets the whole display choice, never half of it.
 */
export function resolveIconSize(preference, table) {
  const pref = normalizeIconPreference(preference);
  const following = pref.mode === FOLLOW_MODE;
  const source = following ? normalizeIconTable(table) : pref;
  const px = iconPixels(source);
  const scale = px / BASE_ICON_PX;
  return { px, scale, compactScale: source.compact ? scale : 1, following };
}

/**
 * Whether a push by the GM has yet to reach this user. GMs are never pushed to: the
 * push is "Apply to all PLAYERS", and a co-GM or Assistant reset by a colleague's
 * button would find it surprising.
 */
export function pushPending(preference, table, { isGM = false } = {}) {
  if (isGM) return false;
  return normalizeIconTable(table).pushedAt > normalizeIconPreference(preference).pushSeen;
}

/**
 * The preference after a push lands: back to following the table, with the push
 * recorded as seen so it is applied exactly once. The user's own numbers are kept, so
 * picking Custom again afterwards finds their percentage where they left it.
 */
export function applyPush(preference, table) {
  return {
    ...normalizeIconPreference(preference),
    mode: FOLLOW_MODE,
    pushSeen: normalizeIconTable(table).pushedAt
  };
}
