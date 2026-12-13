/**
 * display/icon-size.mjs
 * The ONLY place the icon-size custom properties are written (v1.12.0).
 *
 * The stylesheet sizes every Feat icon from two properties:
 *   --rdhf-feat-img-size           the main icon, e.g. "48px"
 *   --rdhf-feat-img-compact-scale  the factor on the 22px and 28px compact icons
 *
 * They are set on the document root, and that is the one deliberate exception to the
 * stylesheet's "tokens scoped to .rdhf" rule: the icons live in three kinds of window
 * (the catalog, the registry, the change prompt) and the preference has to reach all of
 * them, including one opened after it was set, with no re-render. Both names carry the
 * module prefix and nothing outside the module reads them.
 *
 * A leaf: it imports nothing, so settings.mjs can call it from a setting's onChange
 * without importing from apps/, and the Display dialog can call it for its live preview.
 */

export const ICON_SIZE_PROPERTY = '--rdhf-feat-img-size';
export const ICON_COMPACT_PROPERTY = '--rdhf-feat-img-compact-scale';

/**
 * Writes a resolved size onto an element: the root by default, or one subtree — the
 * Display dialog's preview row, which shows a draft the rest of the page may not.
 * @param {{px: number, compactScale: number}} size  from resolveIconSize
 * @param {HTMLElement} [target]
 */
export function paintIconSize({ px, compactScale }, target = document.documentElement) {
  target.style.setProperty(ICON_SIZE_PROPERTY, `${px}px`);
  target.style.setProperty(ICON_COMPACT_PROPERTY, String(compactScale));
}
