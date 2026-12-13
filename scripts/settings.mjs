/**
 * settings.mjs
 * World setting registration. Called once from the init hook.
 *
 * Setting keys are passed the raw i18n key and left for Foundry to localize — the
 * reputation-tracker convention, which survives a language change at runtime where
 * eager game.i18n.localize() at registration time does not.
 */

import {
  MODULE_ID,
  SETTINGS,
  DEFAULT_TYPES,
  DEFAULT_CATEGORIES,
  DEFAULT_POINT_FORMULA,
  DEFAULT_INVESTMENT_BY_LEVEL,
  GENERAL_CATEGORY_ID,
  INVEST_LAYOUTS,
  DEFAULT_RECENCY,
  DEFAULT_REFUNDS
} from './constants.mjs';
import { invalidatePackCache } from './data/registry.mjs';
import { normalizeAutomation, withUntrackedCategories } from './logic/automation.mjs';
import { normalizeRecency } from './logic/recency.mjs';
import { normalizeRefunds } from './logic/ownership.mjs';
import {
  DEFAULT_ICON_PREFERENCE,
  DEFAULT_ICON_TABLE,
  applyPush,
  normalizeIconPreference,
  normalizeIconTable,
  pushPending,
  resolveIconSize
} from './logic/icon-size.mjs';
import { paintIconSize } from './display/icon-size.mjs';

/**
 * The source list as it stood at the last invalidation, so a registry write that did
 * not touch it costs nothing.
 *
 * Curation's File writes one feat's entry straight to the registry, and it does that
 * once per feat over a long session. Invalidating the pack index on every one of those
 * would force a full re-index of every source pack on the very next render — for a
 * change that cannot affect what a pack contains.
 */
let _sourceSignature = null;

/** The registry setting's shape on a fresh world. */
export function defaultRegistry() {
  return { sources: [], feats: {} };
}

export function registerSettings() {
  // The feat registry: sources + per-UUID metadata. Edited only through the GM app.
  game.settings.register(MODULE_ID, SETTINGS.REGISTRY, {
    scope: 'world',
    config: false,
    type: Object,
    default: defaultRegistry(),
    // Registering, removing or disabling a compendium invalidates the cached pack
    // indices. Nothing else in the registry can, so nothing else pays for it.
    onChange: registry => {
      const signature = JSON.stringify(
        (registry?.sources ?? []).map(s => [s.packId, s.enabled !== false])
      );
      if (signature === _sourceSignature) return;
      _sourceSignature = signature;
      invalidatePackCache();
    }
  });

  // Managed taxonomy lists.
  game.settings.register(MODULE_ID, SETTINGS.CATEGORIES, {
    scope: 'world',
    config: false,
    type: Array,
    default: foundry.utils.deepClone(DEFAULT_CATEGORIES)
  });

  game.settings.register(MODULE_ID, SETTINGS.TYPES, {
    scope: 'world',
    config: false,
    type: Array,
    default: foundry.utils.deepClone(DEFAULT_TYPES)
  });

  // Which data migrations have run in this world. See data/migrations.mjs.
  game.settings.register(MODULE_ID, SETTINGS.MIGRATION, {
    scope: 'world',
    config: false,
    type: Number,
    default: 0
  });

  // The point formula. config: false — the Points tab of the registry app owns this,
  // and it owns it ALONE. It was on the settings sheet as well, which gave the same
  // world value two editors with different rules: the sheet wrote on submit, the Points
  // tab is a working copy that needs Save, and a GM looking at both had no way to tell
  // which one was the source of truth. The registry is the surface that can also show
  // the live preview and explain the @-paths, so it is the one that stays.
  //
  // The two i18n keys are still named 'RDHF.settings.pointFormula.*' because that is
  // where the string lives and the Points tab localizes them; only the sheet is gone.
  game.settings.register(MODULE_ID, SETTINGS.POINT_FORMULA, {
    scope: 'world',
    config: false,
    type: String,
    default: DEFAULT_POINT_FORMULA
  });

  // One of two settings a GM can tweak without opening the registry app: whether the
  // registry shows its Statistics tab. World-scoped, so only a GM can
  // reach it in the first place. Nothing is computed while this is off — the tab is
  // what triggers the actor scan.
  game.settings.register(MODULE_ID, SETTINGS.SHOW_STATS, {
    name: 'RDHF.settings.showStatistics.name',
    hint: 'RDHF.settings.showStatistics.hint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });

  // A Configure Feats button in the sidebar's Settings section (v1.11.4). World, not
  // client, because Foundry lists a client setting for everyone and this would mean
  // nothing to a player. onChange rather than the updateSetting hook: the first write of
  // a setting CREATES its document, which that hook never hears about.
  game.settings.register(MODULE_ID, SETTINGS.SIDEBAR_BUTTON, {
    name: 'RDHF.settings.sidebarButton.name',
    hint: 'RDHF.settings.sidebarButton.hint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false,
    onChange: () => ui.settings?.render()
  });

  // How My Investments lays out. client, so every player keeps their own; config: false
  // because the toggle lives on the tab it affects, where the change is visible as it is
  // made. Foundry's settings sheet would show a GM a choice that governs nobody but
  // themselves, which is exactly the confusion "one setting, one editor" exists to avoid.
  game.settings.register(MODULE_ID, SETTINGS.INVEST_LAYOUT, {
    scope: 'client',
    config: false,
    type: String,
    default: INVEST_LAYOUTS[0]
  });

  // Characters set aside from the adoption figures. WORLD, not client: "this character
  // is a test dummy and not real play data" is a fact about the world, true for whoever
  // opens the tab, not a preference of the person looking — which is the opposite of
  // INVEST_LAYOUT above and the reason the two are scoped differently. config: false
  // because it is only ever edited by ticking a row on the tab it affects.
  game.settings.register(MODULE_ID, SETTINGS.EXCLUDED_ACTORS, {
    scope: 'world',
    config: false,
    type: Array,
    default: []
  });

  // Rule Automation. config: false — like the registry and the taxonomy, this is only
  // ever edited through the Automation tab, which can explain the curve and show what
  // it derives; Foundry's settings sheet cannot.
  game.settings.register(MODULE_ID, SETTINGS.AUTOMATION, {
    scope: 'world',
    config: false,
    type: Object,
    default: {
      investmentByLevel: {
        enabled: false,
        table: foundry.utils.deepClone(DEFAULT_INVESTMENT_BY_LEVEL)
      }
    }
  });

  // How long the NEW and UPDATED chips last. Its own key rather than a corner of
  // AUTOMATION even though the two share a tab: that rule DERIVES REQUIREMENTS, this
  // decorates a chip, and a stored object named `automation` holding both would be a
  // name the next reader has to un-learn. The tab is a surface; this is data.
  //
  // config: false and edited on the Automation tab, which is the only surface that can
  // show three modes with the numbers each one actually uses.
  game.settings.register(MODULE_ID, SETTINGS.RECENCY, {
    scope: 'world',
    config: false,
    type: Object,
    default: foundry.utils.deepClone(DEFAULT_RECENCY)
  });

  // Player self-refund (v1.9.0). Its own key for the reason RECENCY is not folded into
  // AUTOMATION: this is a PERMISSION, the chips are decoration, and the Automation tab
  // that edits all three is only the surface. Both routes default off.
  game.settings.register(MODULE_ID, SETTINGS.REFUNDS, {
    scope: 'world',
    config: false,
    type: Object,
    default: foundry.utils.deepClone(DEFAULT_REFUNDS)
  });

  // The owner's change prompt (v1.10.0): asks a player, as they open their sheet, to
  // answer a changed Feat. Its own key, not a corner of REFUNDS: that is a PERMISSION and
  // this is a NOTIFICATION, and Keep exists whether or not any refund route is on. On by
  // default, edited only on the Automation tab.
  game.settings.register(MODULE_ID, SETTINGS.CHANGE_PROMPT, {
    scope: 'world',
    config: false,
    type: Boolean,
    default: true
  });

  // How big a Feat's icon is drawn (v1.12.0). CLIENT, for the reason INVEST_LAYOUT is:
  // how readable an icon is depends on the reader's eyes and screen, and one player's
  // request must not make every row taller for the whole table. Starts at FOLLOW, so it
  // draws the table default below until this user picks a size of their own.
  //
  // config: false — the Display dialog (a registerMenu every user can open) is its one
  // editor, because the sheet cannot show "percentage only on Custom" or a preview.
  // onChange repaints in place; nothing re-renders for a size.
  game.settings.register(MODULE_ID, SETTINGS.ICON_SIZE, {
    scope: 'client',
    config: false,
    type: Object,
    default: foundry.utils.deepClone(DEFAULT_ICON_PREFERENCE),
    onChange: () => applyIconSize()
  });

  // The GM's table default for the same, plus the stamp of their last push. WORLD, so its
  // onChange runs on every connected client: that is how a push reaches the table without
  // any socket traffic. A player offline at the time catches up on ready, by the same
  // stamp comparison (consumeIconPush).
  game.settings.register(MODULE_ID, SETTINGS.ICON_TABLE, {
    scope: 'world',
    config: false,
    type: Object,
    default: foundry.utils.deepClone(DEFAULT_ICON_TABLE),
    onChange: () => {
      if (!consumeIconPush()) applyIconSize();
    }
  });
}

/**
 * The Display dialog, in Configure Settings for EVERY user — `restricted: false`, since a
 * player owns their own icon size. Registered like the registry menu, from the entry
 * point, so this file needs no import from apps/.
 * @param {typeof foundry.applications.api.ApplicationV2} appClass
 */
export function registerDisplayMenu(appClass) {
  game.settings.registerMenu(MODULE_ID, SETTINGS.DISPLAY_MENU, {
    name: 'RDHF.iconSize.menu.name',
    label: 'RDHF.iconSize.menu.label',
    hint: 'RDHF.iconSize.menu.hint',
    icon: 'fa-solid fa-magnifying-glass-plus',
    type: appClass,
    restricted: false
  });
}

/**
 * Registered separately, after the app class is importable, so settings.mjs itself has
 * no dependency on the application layer.
 * @param {typeof foundry.applications.api.ApplicationV2} appClass
 */
export function registerRegistryMenu(appClass) {
  game.settings.registerMenu(MODULE_ID, SETTINGS.MENU, {
    name: 'RDHF.settings.menu.name',
    label: 'RDHF.settings.menu.label',
    hint: 'RDHF.settings.menu.hint',
    icon: 'fa-solid fa-award',
    type: appClass,
    restricted: true
  });
}

/* ── Accessors ─────────────────────────────────────────────────────────────── */

export function getRegistry() {
  return game.settings.get(MODULE_ID, SETTINGS.REGISTRY) ?? defaultRegistry();
}

export async function setRegistry(registry) {
  return game.settings.set(MODULE_ID, SETTINGS.REGISTRY, registry);
}

/**
 * The Rule Automation settings, normalized. Every read goes through
 * normalizeAutomation so a partial or hand-edited stored value can never reach the
 * rule itself — the same contract normalizeFeat gives a registry entry.
 */
export function getAutomation() {
  return normalizeAutomation(game.settings.get(MODULE_ID, SETTINGS.AUTOMATION));
}

/**
 * The Default Investment by Level rule as every reader must be handed it: the stored
 * rule joined to the Categories it stands aside for (General, and any the GM flagged
 * as not a progression track). The two live in different settings, and a reader given
 * the bare rule would derive investment in a flagged Category — so the player-facing
 * callers take it from here rather than from getAutomation().
 */
export function getAutomationRule() {
  return withUntrackedCategories(getAutomation().investmentByLevel, getCategories());
}

export async function setAutomation(automation) {
  return game.settings.set(MODULE_ID, SETTINGS.AUTOMATION, normalizeAutomation(automation));
}

/**
 * How long each chip lasts, normalized. Same contract as getAutomation: every read is
 * rebuilt from the defaults, so a partial or hand-edited value can never reach the
 * window and a junk mode string can never reach the template.
 */
export function getRecency() {
  return normalizeRecency(game.settings.get(MODULE_ID, SETTINGS.RECENCY));
}

export async function setRecency(recency) {
  return game.settings.set(MODULE_ID, SETTINGS.RECENCY, normalizeRecency(recency));
}

/** Which refund routes a player has, normalized on every read like getRecency. */
export function getRefunds() {
  return normalizeRefunds(game.settings.get(MODULE_ID, SETTINGS.REFUNDS));
}

export async function setRefunds(refunds) {
  return game.settings.set(MODULE_ID, SETTINGS.REFUNDS, normalizeRefunds(refunds));
}

/** This user's own icon size choice, normalized on every read. */
export function getIconPreference() {
  return normalizeIconPreference(game.settings.get(MODULE_ID, SETTINGS.ICON_SIZE));
}

/**
 * Writes this user's choice. `pushSeen` is not the dialog's to move, so it is carried
 * over from the stored value whatever the caller passed: a Save made just before a
 * push lands must not mark the push as seen, nor un-see one.
 */
export async function setIconPreference(preference) {
  const { pushSeen } = getIconPreference();
  return game.settings.set(MODULE_ID, SETTINGS.ICON_SIZE, {
    ...normalizeIconPreference(preference),
    pushSeen
  });
}

/** The GM's table default, normalized on every read. */
export function getIconTable() {
  return normalizeIconTable(game.settings.get(MODULE_ID, SETTINGS.ICON_TABLE));
}

/**
 * Saves the table default. With `push`, it is also stamped as a push, which resets every
 * player to following it — once, now for those connected and at next login for the rest.
 * Without, the stored stamp is kept, so saving a default never re-fires an old push.
 */
export async function setIconTable(table, { push = false } = {}) {
  const pushedAt = push ? Date.now() : getIconTable().pushedAt;
  return game.settings.set(MODULE_ID, SETTINGS.ICON_TABLE, {
    ...normalizeIconTable(table),
    pushedAt
  });
}

/** Paints this user's resolved icon size onto the page. Safe to call at any time. */
export function applyIconSize() {
  paintIconSize(resolveIconSize(getIconPreference(), getIconTable()));
}

/**
 * Applies a push this user has not seen yet: back to following the table default. Called
 * on ready (for a player who was offline) and from the table default's onChange (for one
 * who was connected). Returns true when it wrote, in which case the preference's own
 * onChange does the repaint. GMs are never pushed to.
 */
export function consumeIconPush() {
  const preference = getIconPreference();
  const table = getIconTable();
  if (!pushPending(preference, table, { isGM: game.user?.isGM })) return false;
  game.settings.set(MODULE_ID, SETTINGS.ICON_SIZE, applyPush(preference, table));
  return true;
}

/** Whether owners are asked about a changed Feat as they open their sheet. */
export function getChangePrompt() {
  return game.settings.get(MODULE_ID, SETTINGS.CHANGE_PROMPT) !== false;
}

export async function setChangePrompt(enabled) {
  return game.settings.set(MODULE_ID, SETTINGS.CHANGE_PROMPT, enabled === true);
}

/**
 * Categories, General first and the rest alphabetical by displayed label.
 *
 * Sorting lives in the accessor rather than at each call site so the filter rails, the
 * curation dropdowns and the Taxonomy tab can never disagree about the order. General
 * is re-inserted here if a world is missing it, which keeps a pre-migration world (or
 * an imported registry) from losing the one Category that must always exist.
 */
export function getCategories() {
  const stored = game.settings.get(MODULE_ID, SETTINGS.CATEGORIES) ?? [];
  const list = stored.some(c => c?.id === GENERAL_CATEGORY_ID)
    ? [...stored]
    : [...foundry.utils.deepClone(DEFAULT_CATEGORIES), ...stored];
  return sortTaxonomy(list, GENERAL_CATEGORY_ID);
}

/** True for a Category the Taxonomy tab must not rename or delete. */
export function isFixedCategory(id) {
  return id === GENERAL_CATEGORY_ID;
}

/**
 * Alphabetical by displayed label, with one id optionally pinned to the front.
 * localeCompare so accented and non-English labels sort the way a reader expects.
 */
function sortTaxonomy(list, pinnedId = null) {
  return [...list].sort((a, b) => {
    if (pinnedId) {
      if (a?.id === pinnedId) return -1;
      if (b?.id === pinnedId) return 1;
    }
    return taxonomyLabel(a).localeCompare(taxonomyLabel(b));
  });
}

export async function setCategories(categories) {
  return game.settings.set(MODULE_ID, SETTINGS.CATEGORIES, categories);
}

/** Types, alphabetical. Nothing is pinned — General is a Category now. */
export function getTypes() {
  return sortTaxonomy(game.settings.get(MODULE_ID, SETTINGS.TYPES) ?? []);
}

export async function setTypes(types) {
  return game.settings.set(MODULE_ID, SETTINGS.TYPES, types);
}

export function getPointFormula() {
  return game.settings.get(MODULE_ID, SETTINGS.POINT_FORMULA) || DEFAULT_POINT_FORMULA;
}

/**
 * Actor ids set aside from the adoption figures.
 *
 * Returned as a Set because every reader asks "is this one excluded". Junk is filtered
 * on the way out rather than migrated: an id whose Actor has since been deleted simply
 * never matches, and pruning the setting for it would be a write nobody asked for.
 *
 * @returns {Set<string>}
 */
export function getExcludedActors() {
  const stored = game.settings.get(MODULE_ID, SETTINGS.EXCLUDED_ACTORS);
  return new Set(Array.isArray(stored) ? stored.filter(id => typeof id === 'string' && id) : []);
}

/** @param {Set<string>|string[]} ids */
export async function setExcludedActors(ids) {
  return game.settings.set(MODULE_ID, SETTINGS.EXCLUDED_ACTORS, [...ids]);
}

/** Whether a GM's sidebar carries a Configure Feats button. */
export function getSidebarButton() {
  return game.settings.get(MODULE_ID, SETTINGS.SIDEBAR_BUTTON) === true;
}

/** Whether the registry offers its Statistics tab. */
export function getShowStatistics() {
  return game.settings.get(MODULE_ID, SETTINGS.SHOW_STATS) !== false;
}

/**
 * This user's My Investments layout. Normalized on the way out as well as in, so a
 * hand-edited client value can never reach the template as a stray class name.
 */
export function getInvestmentsLayout() {
  const stored = game.settings.get(MODULE_ID, SETTINGS.INVEST_LAYOUT);
  return INVEST_LAYOUTS.includes(stored) ? stored : INVEST_LAYOUTS[0];
}

export function setInvestmentsLayout(layout) {
  const value = INVEST_LAYOUTS.includes(layout) ? layout : INVEST_LAYOUTS[0];
  return game.settings.set(MODULE_ID, SETTINGS.INVEST_LAYOUT, value);
}

/**
 * Localizes a taxonomy entry's label. Seeded entries carry an i18n key; GM-authored
 * ones carry literal text, and game.i18n.localize returns a missing key unchanged.
 * @param {{id: string, label: string}} entry
 * @returns {string}
 */
export function taxonomyLabel(entry) {
  if (!entry) return '';
  return entry.label?.startsWith('RDHF.') ? game.i18n.localize(entry.label) : entry.label || entry.id;
}
