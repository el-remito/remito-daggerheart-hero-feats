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
 *   - again within COOLDOWN_MS of "Ask me later" (or a dismissed dialog), per character.
 *     "Look now" sets no cooldown: it takes them to the answer, and closing the catalog
 *     without giving one is exactly the case the next open should ask about again. Held
 *     in memory, so a reload — a new session — asks once more.
 *
 * The dialog is a SIGNPOST, not a decision surface: one display-only card per Feat (icon,
 * name, date, the GM's note), and no Keep or Refund of its own — answering without the
 * Feat's text in front of you is the thing the My Feats row exists to prevent. The cards
 * reuse the catalog's change-block classes so the dialog and the row it leads to read as
 * one thing; the `rdhf` class on the dialog is what brings the module's tokens into scope.
 */

import { ACTOR_TYPES, PREFIX } from '../constants.mjs';
import { getChangePrompt, getRegistry } from '../settings.mjs';
import { getState, acquisitionOf, pendingFor } from '../data/actor-state.mjs';
import { normalizeFeat } from '../data/registry.mjs';
import { formatDay } from '../apps/date-text.mjs';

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
    const title =
      pending.length === 1
        ? game.i18n.localize('RDHF.changePrompt.dialog.titleOne')
        : game.i18n.format('RDHF.changePrompt.dialog.titleMany', { count: pending.length });

    const answer = await DialogV2.wait({
      classes: [PREFIX, `${PREFIX}-change-prompt`],
      window: { title, icon: 'fa-solid fa-code-compare' },
      position: { width: 460 },
      content:
        `<p class="${PREFIX}-prompt-intro">` +
        game.i18n.format('RDHF.changePrompt.dialog.intro', {
          name: `<strong>${esc(actor.name)}</strong>`
        }) +
        `</p><ul class="${PREFIX}-prompt-list">${pending.map(uuid => card(actor, uuid)).join('')}</ul>`,
      buttons: [
        {
          action: 'now',
          label: 'RDHF.changePrompt.dialog.now',
          icon: 'fa-solid fa-eye',
          class: `${PREFIX}-prompt-now`,
          default: true,
          callback: () => 'now'
        },
        {
          action: 'later',
          label: 'RDHF.changePrompt.dialog.later',
          icon: 'fa-solid fa-clock',
          class: `${PREFIX}-prompt-later`,
          tooltip: 'RDHF.changePrompt.dialog.laterTooltip',
          callback: () => 'later'
        }
      ],
      // A dismissed dialog resolves null and is read as "Ask me later".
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
 * One Feat as a miniature of its My Feats change block. Name and icon come from the
 * owner's own embedded copy, which is what the acquisition points at; the date and note
 * from the registry, exactly where the catalog reads them. The note is GM prose and is
 * escaped here — `content` is raw HTML.
 */
function card(actor, uuid) {
  const esc = foundry.utils.escapeHTML;
  const entry = acquisitionOf(getState(actor), uuid);
  const item = actor.items.get(entry?.itemId);
  const feat = normalizeFeat(uuid, getRegistry().feats?.[uuid]);
  const name = item?.name ?? worldName(uuid);
  const img = item?.img ? `<img class="${PREFIX}-feat-img" src="${esc(item.img)}" alt="">` : '';
  const note = String(feat.updateNote ?? '').trim();
  return (
    `<li class="${PREFIX}-feat-change ${PREFIX}-prompt-card">` +
    `<div class="${PREFIX}-prompt-head">${img}<span class="${PREFIX}-feat-name">${esc(name)}</span></div>` +
    `<p class="${PREFIX}-feat-change-when"><i class="fa-solid fa-code-compare"></i> ` +
    `${game.i18n.format('RDHF.catalog.changedOn', { date: formatDay(feat.updatedAt) })}</p>` +
    (note ? `<p class="${PREFIX}-feat-change-note ${PREFIX}-prompt-note">${esc(note)}</p>` : '') +
    '</li>'
  );
}

/** A copy deleted by hand still needs a name: the world item, else the raw uuid. */
function worldName(uuid) {
  try {
    // World items only (a compendium uuid cannot resolve synchronously), hence the guard.
    return fromUuidSync(uuid)?.name ?? uuid;
  } catch {
    return uuid;
  }
}
