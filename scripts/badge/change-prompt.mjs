/**
 * change-prompt.mjs
 * The owner's change prompt (v1.10.0): when a player OPENS the sheet of a character they
 * own and one of its Feats is waiting on Keep or Refund, ask them about it.
 *
 * This reverses the v1.9.0 "no toast" decision on purpose, and narrowly. What was rejected
 * there was a BROADCAST — a toast or chat line fired at everybody on every change. This
 * fires only for the person who has to answer, only as they sit down at their own sheet,
 * and an open decision effectively stalls play, so it earns an interruption the badge
 * alone was not producing. The passive signals (badge, tab pulse, row) are unchanged.
 *
 * Deliberately NOT asked:
 *   - of a GM. A GM owns every actor and opens player sheets constantly; the decision is
 *     not theirs, and the badge already tells them.
 *   - on a re-render. The Daggerheart sheet re-renders per part on every resource tick;
 *     only `options.isFirstRender` counts, which is true on every OPEN (a closed window
 *     renders from scratch) and on nothing else.
 *   - for a change that lands while the sheet is open — the badge repaints for that.
 *   - again within COOLDOWN_MS of a "Later" (or a dismissed dialog), per character. "Look
 *     now" sets no cooldown: it takes them to the answer, and closing the catalog without
 *     giving one is exactly the case the next open should ask about again. Held in memory,
 *     so a reload — a new session — asks once more.
 */

import { ACTOR_TYPES } from '../constants.mjs';
import { getChangePrompt, getRefunds } from '../settings.mjs';
import { getState, acquisitionOf, pendingFor } from '../data/actor-state.mjs';

const COOLDOWN_MS = 5 * 60 * 1000;

/** actor id → the moment the prompt may ask again. This client only, so per user. */
const quietUntil = new Map();

/** Actors with a prompt on screen right now, so two sheets cannot stack two dialogs. */
const asking = new Set();

/**
 * renderActorSheetV2 handler.
 * @param {ApplicationV2} app
 * @param {HTMLElement} _element
 * @param {object} _context
 * @param {object} options   the render options; `isFirstRender` is set by core
 */
export function promptOnOpen(app, _element, _context, options) {
  if (!options?.isFirstRender) return;
  const actor = app?.document;
  if (actor?.type !== ACTOR_TYPES.PC) return;
  if (game.user.isGM || !actor.isOwner) return;
  if (!getChangePrompt()) return;
  if (asking.has(actor.id)) return;
  if ((quietUntil.get(actor.id) ?? 0) > Date.now()) return;

  const pending = pendingFor(actor);
  if (!pending.length) return;

  // Not awaited: the sheet finishes opening behind the dialog.
  ask(actor, pending);
}

async function ask(actor, pending) {
  asking.add(actor.id);
  try {
    const { DialogV2 } = foundry.applications.api;
    const esc = foundry.utils.escapeHTML;
    const names = pending.map(uuid => `<li>${esc(featName(actor, uuid))}</li>`).join('');
    // The prompt may only offer what the row can do: Refund exists only on that route.
    const actionKey = getRefunds().changed.enabled
      ? 'RDHF.changePrompt.dialog.refund'
      : 'RDHF.changePrompt.dialog.keep';

    const answer = await DialogV2.wait({
      window: { title: 'RDHF.changePrompt.dialog.title', icon: 'fa-solid fa-code-compare' },
      content:
        `<p>${game.i18n.format('RDHF.changePrompt.dialog.intro', { name: esc(actor.name) })}</p>` +
        `<ul>${names}</ul>` +
        `<p>${game.i18n.localize(actionKey)}</p>`,
      buttons: [
        {
          action: 'now',
          label: 'RDHF.changePrompt.dialog.now',
          icon: 'fa-solid fa-eye',
          default: true,
          callback: () => 'now'
        },
        {
          action: 'later',
          label: 'RDHF.changePrompt.dialog.later',
          icon: 'fa-solid fa-clock',
          callback: () => 'later'
        }
      ],
      // A dismissed dialog resolves null and is read as Later.
      rejectClose: false
    });

    if (answer === 'now') {
      const { openCatalog } = await import('../apps/feat-catalog.mjs');
      openCatalog(actor, { focus: pending });
    } else {
      quietUntil.set(actor.id, Date.now() + COOLDOWN_MS);
    }
  } finally {
    asking.delete(actor.id);
  }
}

/**
 * The name the owner knows the Feat by: their own embedded copy, which is what the
 * acquisition record points at. The world item and the raw uuid are fallbacks for a copy
 * that was deleted by hand.
 */
function featName(actor, uuid) {
  const entry = acquisitionOf(getState(actor), uuid);
  const own = actor.items.get(entry?.itemId)?.name;
  if (own) return own;
  try {
    // World items only (a compendium uuid cannot resolve synchronously), hence the guard.
    return fromUuidSync(uuid)?.name ?? uuid;
  } catch {
    return uuid;
  }
}
