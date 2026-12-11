/**
 * count-text.mjs
 * The one place the rail's "24 feats shown" line is written.
 *
 * A leaf inside apps/, beside requirement-text.mjs and for the same reason: the player
 * catalog and the GM's Feats tab show the same line, and both repaint it on every filter
 * pass rather than re-rendering.
 */

import { PREFIX } from '../constants.mjs';

/**
 * Writes the count into a window's rail. A window with no such line is left alone.
 * @param {HTMLElement} root
 * @param {number} count
 */
export function paintFeatCount(root, count) {
  const line = root.querySelector(`.${PREFIX}-result-summary`);
  if (!line) return;
  const key = count === 1 ? 'one' : 'other';
  line.innerHTML = game.i18n.format(`RDHF.catalog.featsShown.${key}`, { count: Number(count) });
}
