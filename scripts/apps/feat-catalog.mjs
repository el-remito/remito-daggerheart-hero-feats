/**
 * feat-catalog.mjs
 * The player-facing Feat catalog: a filter rail on the left, a scrollable list of
 * expandable feat rows on the right, and a sticky Feat Point bar across the top.
 *
 * Two rules govern this window, both learned from sibling modules:
 *   • Filtering NEVER re-renders. Rows are hidden in place, because a re-render on
 *     every keystroke steals focus from the search box.
 *   • Row open-state is captured and restored across the re-renders that DO happen
 *     (acquisitions), keyed by uuid rather than index.
 */

import { ITEM_TYPES, MODULE_ID, PREFIX, SETTINGS, TEMPLATES, ACTOR_TYPES } from '../constants.mjs';
import {
  getAutomationRule,
  getCategories,
  getInvestmentsLayout,
  getRecency,
  getRefunds,
  getRegistry,
  getTypes,
  setInvestmentsLayout,
  taxonomyLabel
} from '../settings.mjs';
import {
  publishedUuids,
  listFeats,
  typeLabels,
  getEnrichedDescription
} from '../data/registry.mjs';
import { onFeatureDocumentChanged } from '../data/resync.mjs';
import {
  acknowledgeChange,
  acquisitionOf,
  buildActorSnapshot,
  getPointPool,
  getState,
  grantFeat,
  refundFeats,
  revokeFeat,
  setPointAdjustment
} from '../data/actor-state.mjs';
import { checkRequirements, isEligible } from '../logic/requirements.mjs';
import {
  matchesFilters,
  blankFilterState,
  buildSearchText,
  byLevelThenName
} from '../logic/filters.mjs';
import { newestCurated, newestUpdated } from '../logic/recency.mjs';
import { buildInvestmentSummary } from '../logic/investment.mjs';
import {
  HOUR_MS,
  isPendingChange,
  planRefund,
  recentWindowLeft,
  refundRoute
} from '../logic/ownership.mjs';
import { chipTooltip, windowLine } from './recency-text.mjs';
import { formatDay } from './date-text.mjs';
import { paintFeatCount } from './count-text.mjs';
import { localizeCheck } from './requirement-text.mjs';
import { iconSizeHeaderControl } from './icon-size-config.mjs';
import { parkDistantRows } from '../display/row-parking.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** actorId -> open catalog. One window per actor. */
export const openCatalogs = new Map();

/**
 * Opens (or focuses) the catalog for an actor.
 * @param {Actor} actor
 * @returns {FeatCatalog|null}
 */
export function openCatalog(actor, { focus = null } = {}) {
  if (actor?.type !== ACTOR_TYPES.PC) return null;
  const existing = openCatalogs.get(actor.id);
  if (existing) {
    if (focus?.length) existing._focusOn(focus);
    existing.render(true);
    existing.bringToFront?.();
    return existing;
  }
  const app = new FeatCatalog(actor);
  if (focus?.length) app._focusOn(focus);
  return app.render(true);
}

/** Re-renders any open catalog for this actor. */
export function refreshCatalog(actorId) {
  openCatalogs.get(actorId)?.render();
}

export class FeatCatalog extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this._filters = blankFilterState();
    this._openRows = new Set();
    // Whether each collapsible rail section is expanded, keyed by data-rail rather than
    // by index so reordering the rail cannot silently swap the two. Both start open:
    // a filter the player cannot see is a filter they will not think to clear.
    this._railOpen = { types: true, categories: true };
    // 'available' | 'acquired'. Switching tabs is a pure DOM toggle in _applyFilters,
    // never a re-render, so the filter rail keeps its state and the search box its focus.
    this._tab = 'available';
    // Uuids to land on at the next render — the change prompt's "Look now" (v1.10.0).
    // Consumed once: render() opens their rows, _onRender scrolls to the first.
    this._focus = null;
  }

  /**
   * Lands the next render on My Feats with these rows expanded. Rows are opened in
   * render() AFTER _captureOpenRows, which rebuilds the set from the DOM and would
   * otherwise drop them again; the rows already open stay open.
   * @param {string[]} uuids
   */
  _focusOn(uuids) {
    this._tab = 'acquired';
    this._focus = [...uuids];
  }

  static DEFAULT_OPTIONS = {
    classes: ['daggerheart', 'dh-style', PREFIX, `${PREFIX}-catalog`],
    tag: 'div',
    window: {
      frame: true,
      positioned: true,
      title: 'RDHF.catalog.title',
      icon: 'fa-solid fa-award',
      minimizable: true,
      resizable: true
    },
    // Must be a fixed integer — "auto" makes the page scroll instead of the window.
    position: { width: 980, height: 720 },
    actions: {
      acquireFeat: FeatCatalog._onAcquire,
      grantAnyway: FeatCatalog._onGrantAnyway,
      revokeFeat: FeatCatalog._onRevoke,
      keepFeat: FeatCatalog._onKeep,
      refundFeat: FeatCatalog._onRefund,
      adjustPoints: FeatCatalog._onAdjustPoints,
      clearFilters: FeatCatalog._onClearFilters,
      selectTab: FeatCatalog._onSelectTab,
      investLayout: FeatCatalog._onInvestLayout
    }
  };

  static PARTS = { main: { template: TEMPLATES.CATALOG } };

  /** The ⋮ menu carries the Display dialog, one click from the icons it sizes. */
  _getHeaderControls() {
    return [...super._getHeaderControls(), iconSizeHeaderControl()];
  }

  get id() {
    return `${PREFIX}-catalog-${this.actor.id}`;
  }

  get title() {
    return `${game.i18n.localize('RDHF.catalog.title')} — ${this.actor.name}`;
  }

  /** @override — refuse to open for someone who may not see this actor. */
  render(options) {
    if (!this.actor.isOwner && !game.user.isGM) {
      ui.notifications?.warn(game.i18n.localize('RDHF.notify.noPermission'));
      return this;
    }
    openCatalogs.set(this.actor.id, this);
    this._captureOpenRows();
    this._captureRails();
    for (const uuid of this._focus ?? []) this._openRows.add(uuid);
    return super.render(options);
  }

  async close(options) {
    openCatalogs.delete(this.actor.id);
    return super.close(options);
  }

  /** Stops parking rows once the window is really gone. */
  _onClose(options) {
    super._onClose(options);
    this._stopParking?.();
    this._stopParking = null;
  }

  /** Remembers which rows were expanded, so a re-render does not collapse them. */
  _captureOpenRows() {
    if (!this.element) return;
    this._openRows = new Set(
      [...this.element.querySelectorAll(`.${PREFIX}-feat[open]`)].map(el => el.dataset.uuid)
    );
  }

  /** Same, for the collapsible rail sections. Keyed by data-rail, never by index. */
  _captureRails() {
    if (!this.element) return;
    for (const rail of this.element.querySelectorAll(`.${PREFIX}-rail-details[data-rail]`)) {
      this._railOpen[rail.dataset.rail] = rail.open;
    }
  }

  async _prepareContext(_options) {
    const isGM = game.user.isGM;
    const snapshot = buildActorSnapshot(this.actor);
    const pool = await getPointPool(this.actor);
    const state = getState(this.actor);
    // keepUuids: a feat this character already owns stays listed even if the GM has
    // since hidden it or cleared its Category, or the character has lost the prerequisite
    // that revealed it. Otherwise "My Feats" would lose rows.
    //
    // The snapshot is what lets a Secret Feat resolve at all: without one nothing can be
    // revealed. _onAcquire passes it too, or a revealed feat would be unbuyable at the
    // moment of purchase.
    const feats = await listFeats({
      forGM: isGM,
      keepUuids: state.acquired.map(e => e.uuid),
      snapshot
    });

    // A hidden taxonomy entry is dropped from the rail for players, because listFeats
    // has already withheld everything it could have matched — an entry that can only
    // ever filter to zero rows is worse than absent. The GM keeps every entry: they
    // are also the person who has to find the feats they just withdrew.
    //
    // A reveal-mode entry is the one hidden entry that CAN match, once the character has
    // revealed something behind it. Rather than a second rule, the same rule is asked of
    // the list the player actually received — which is also why this now sits below the
    // listFeats call rather than above it.
    const behind = new Set(feats.flatMap(f => [f.category, ...(f.types ?? [])]).filter(Boolean));
    const railable = entry => !entry?.hidden || behind.has(entry.id);
    const showAll = isGM;
    const categories = getCategories().filter(c => showAll || railable(c));
    const types = getTypes().filter(t => showAll || railable(t));
    // So a requirement that references another Feat by UUID renders as its name
    // rather than as a raw "Compendium.pack.Item.abc123".
    snapshot.featLabels = Object.fromEntries(feats.map(f => [f.uuid, f.name]));

    // Recency is a property of the SET, decided once here rather than per row: under a
    // fixed count the newest Feat displaces the oldest with nothing about either
    // changing, and under a percentage the window widens as the catalog grows.
    //
    // WHICH Feats can occupy a slot is still measured over the list the PLAYER receives,
    // so a Feat withheld from them never takes one. How MANY slots there are is not: the
    // percentage resolves against the published catalog, so the GM's 10% and this
    // player's 10% are the same number of slots however much is hidden from them.
    const recency = getRecency();
    const total = publishedUuids(getRegistry()).length;
    const fresh = newestCurated(feats, recency.new, { total });
    // Its own window over its own timestamp AND its own rule, so a busy week of
    // publishing cannot crowd out the changed Feats and the two can be given different
    // lifetimes.
    const changed = newestUpdated(feats, recency.updated, { total });
    // The window line of every recency tooltip, formatted once per chip; each chip adds
    // its own Feat's date (and, for UPDATED, the GM's note) above it.
    const newLine = windowLine(recency.new, total);
    const updatedLine = windowLine(recency.updated, total);

    // Refund controls are the OWNER's: a GM has Revoke, which needs no window. Decided
    // once per render; a window that shuts while the catalog is open is caught again at
    // the click, which re-plans from the flag rather than trusting the button.
    const refunds = getRefunds();
    const now = Date.now();
    const playerOwner = this.actor.isOwner && !isGM;

    const views = feats
      .map(feat => {
        const evaluation = isEligible(feat, snapshot, pool.remaining);
        const labels = typeLabels(feat);
        const acquisition = acquisitionOf(state, feat.uuid);
        // Changed since this character took it, or since their last Keep. Independent of
        // the UPDATED recency window: that one expires for everyone, this one waits for
        // an answer, so a player away longer than the window is still told.
        const pending = isPendingChange(acquisition, feat);
        const route = playerOwner ? refundRoute(acquisition, feat, refunds, now) : null;
        // A Feat both recent and changed gets ONE control, the change block's: the
        // `updated` route is the stronger claim and is the reason the ledger records.
        const refundChanged = route === 'updated';
        const refundRecent = route === 'recent';
        const left = refundRecent ? recentWindowLeft(acquisition, refunds, now) : 0;
        const view = {
          ...feat,
          typeLabels: labels,
          typesAttr: (feat.types ?? []).join('|'),
          isGM,
          checks: evaluation.checks.map(localizeCheck),
          // Can acquire now (drives the + button) vs meets the requirements (drives the
          // eligibility filter). Only the second ignores points.
          eligible: evaluation.ok,
          qualifies: evaluation.qualifies,
          owned: evaluation.owned,
          unmetCount: evaluation.failures.length,
          free: acquisition?.free === true,
          pending,
          changedOn: pending ? formatDay(feat.updatedAt) : '',
          updateNote: pending ? feat.updateNote : '',
          refundChanged,
          refundRecent,
          refundTooltip: refundRecent ? refundTimeLeft(left) : '',
          // The chip asks the question the expanded row can actually answer.
          pendingLabel: game.i18n.localize(
            refundChanged ? 'RDHF.catalog.pendingChipRefund' : 'RDHF.catalog.pendingChip'
          ),
          hidden: feat.hidden === true,
          isNew: fresh.has(feat.uuid),
          newTooltip: fresh.has(feat.uuid) ? chipTooltip('new', newLine, { at: feat.curatedAt }) : '',
          // Both chips are drawn where both apply (v1.9.0). UPDATED cannot arise on a
          // feat still being authored — the stamp is withheld until curation is
          // committed — so where both are set the feat really was published inside the
          // NEW window and changed since, and each recency switch keeps the row whose
          // chip it matches.
          isUpdated: changed.has(feat.uuid),
          // Every reader of the chip sees the GM's note, not only the owners: it says what
          // the chip says changed. The owner's change block keeps its own copy.
          updatedTooltip: changed.has(feat.uuid)
            ? chipTooltip('updated', updatedLine, { at: feat.updatedAt, note: feat.updateNote })
            : '',
          // Worn until the feat is acquired, which needs no expiry of its own: an owned
          // feat is `owned`, and the chip is not drawn for one.
          revealed: feat.revealed === true,
          isOpen: this._openRows.has(feat.uuid)
        };
        view.searchText = buildSearchText(view);
        return view;
      })
      .sort(byLevelThenName);

    const available = views.filter(v => !v.owned);
    const acquired = views.filter(v => v.owned);
    const pendingCount = acquired.filter(v => v.pending).length;

    return {
      actor: this.actor,
      isGM,
      pool,
      available,
      acquired,
      acquiredCount: acquired.length,
      // Owned Feats waiting on Keep or Refund. Lights the My Feats tab and counts down
      // as each is answered; the sheet badge reads the same rule through pendingFor.
      pendingCount,
      tab: this._tab,
      isAvailableTab: this._tab === 'available',
      isAcquiredTab: this._tab === 'acquired',
      isInvestmentsTab: this._tab === 'investments',
      // The same views the two Feat tabs are built from, read from the other end:
      // listFeats has already applied Rule Automation, so a derived requirement is a
      // tier here exactly as it is a requirement there, and neither view can drift.
      investments: decorateTiers(
        buildInvestmentSummary({
          feats: views,
          counts: snapshot.categoryCounts,
          categoryLabels: snapshot.categoryLabels,
          // Read for the forward tier alone: the look ahead past everything the Feats
          // currently ask for, which only exists while the rule is on.
          rule: getAutomationRule()
        })
      ),
      // Carried so a re-render for any other reason paints the layout this user chose;
      // the toggle itself applies in place and never re-renders. Pre-computed as a
      // boolean because Handlebars eq is not available to module templates.
      isWideLayout: getInvestmentsLayout() !== 'grid',
      hasFeats: views.length > 0,
      // The rail renders its OWN state. Filtering never re-renders, so for a long time
      // the only way a box could be ticked was the player ticking it and nothing had to
      // be carried; but the catalog does re-render on an acquisition and on any module
      // setting change, and without this the boxes came back empty while _applyFilters
      // went on filtering — a rail contradicting the row count below it.
      categories: categories.map(c => ({
        id: c.id,
        label: taxonomyLabel(c),
        icon: c.icon,
        checked: this._filters.categories.includes(c.id),
        // Only a GM ever reaches this branch: the list above already dropped hidden
        // entries for players, so the marker needs no isGM test of its own.
        hidden: c.hidden === true
      })),
      types: types.map(t => ({
        id: t.id,
        label: taxonomyLabel(t),
        icon: t.icon,
        checked: this._filters.types.includes(t.id),
        hidden: t.hidden === true
      })),
      railOpen: this._railOpen,
      filters: this._filters
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const el = this.element;

    // ── Filter rail: everything below filters IN PLACE, never by re-rendering.
    const search = el.querySelector(`.${PREFIX}-search`);
    search?.addEventListener('input', () => {
      this._filters.search = search.value;
      this._applyFilters();
    });

    for (const input of el.querySelectorAll('[data-filter]')) {
      const kind = input.dataset.filter;
      input.addEventListener('change', () => {
        if (kind === 'levelMin' || kind === 'levelMax') {
          this._filters[kind] = input.value === '' ? null : Number(input.value);
        } else if (['eligibleOnly', 'hideOwned', 'newOnly', 'updatedOnly'].includes(kind)) {
          this._filters[kind] = input.checked;
        } else if (kind === 'category' || kind === 'type') {
          const bucket = kind === 'category' ? 'categories' : 'types';
          const set = new Set(this._filters[bucket]);
          input.checked ? set.add(input.value) : set.delete(input.value);
          this._filters[bucket] = [...set];
        }
        this._applyFilters();
      });
    }

    // ── Lazy description loading on first expand.
    for (const row of el.querySelectorAll(`.${PREFIX}-feat`)) {
      row.addEventListener('toggle', () => {
        if (row.open) this._loadDescription(row);
      });
      if (row.open) this._loadDescription(row);
    }

    this._applyFilters();

    // "Look now": the first focused row in the order My Feats draws them, after the
    // filter pass so a hidden section has been shown. Cleared before anything else can
    // render, so an unrelated re-render never yanks the scroll back.
    if (this._focus?.length) {
      const wanted = new Set(this._focus);
      this._focus = null;
      const row = [...el.querySelectorAll(`.${PREFIX}-section[data-section="acquired"] .${PREFIX}-feat[data-uuid]`)]
        .find(r => wanted.has(r.dataset.uuid));
      // Scrolled by hand rather than scrollIntoView: the tab strip is sticky inside the
      // pane, and `block: 'start'` would park the row underneath it.
      const pane = el.querySelector(`.${PREFIX}-list-pane`);
      if (row && pane) {
        const strip = el.querySelector(`.${PREFIX}-tabs--catalog`)?.offsetHeight ?? 0;
        const top = row.getBoundingClientRect().top - pane.getBoundingClientRect().top;
        pane.scrollTop += top - strip - 8;
      }
    }

    // Rows far from view are parked (v1.12.1, issue #2: display/row-parking.mjs), in both
    // Feat tabs. Started last, so "Look now" measured a list laid out at full size. A tab
    // switch needs nothing: the rows of the hidden tab have no box and are never parked,
    // and showing them makes each one re-ask through the helper's ResizeObserver.
    this._stopParking?.();
    this._stopParking = parkDistantRows(
      el.querySelector(`.${PREFIX}-list-pane`),
      [...el.querySelectorAll(`.${PREFIX}-feat-list > li`)]
    );
  }

  /**
   * Shows or hides rows to match the current filter state and the active tab. Never
   * re-renders: both tabs' rows are in the DOM at once, and a tab switch is only a
   * change of which section is displayed.
   */
  _applyFilters() {
    const el = this.element;
    if (!el) return;
    let visible = 0;

    // My Investments is a per-Category summary, not a Feat list, so the rail would be
    // four controls filtering nothing. Hidden here rather than by re-rendering, for the
    // same reason tab switching never re-renders: the rail would lose its state.
    //
    // Hiding the rail is NOT enough on its own: .rdhf-catalog-body is a two-track grid
    // and the rail is item 1, so `display: none` promotes the main column into the
    // 230px rail track and leaves the 1fr track empty. The body has to collapse to one
    // track in the same breath, which is what is-summary does.
    const summary = this._tab === 'investments';
    const rail = el.querySelector(`.${PREFIX}-rail`);
    if (rail) rail.hidden = summary;
    el.querySelector(`.${PREFIX}-catalog-body`)?.classList.toggle('is-summary', summary);

    for (const section of el.querySelectorAll(`.${PREFIX}-section`)) {
      const active = section.dataset.section === this._tab;
      section.hidden = !active;
      if (!active) continue;
      for (const row of section.querySelectorAll(`.${PREFIX}-feat`)) {
        const show = matchesFilters(this._viewFor(row), this._filters);
        // Hide the <li>, not the <details> — hiding only the details would leave the
        // list item's own box behind as a gap in the list.
        (row.closest('li') ?? row).hidden = !show;
        if (show) visible++;
      }
    }

    // Each tab explains its own emptiness: "nothing matches" versus "nothing acquired".
    // The summary tab has no rows to count, so its own empty state is rendered by
    // Handlebars and left alone here.
    for (const empty of el.querySelectorAll('[data-empty]')) {
      empty.hidden = summary || visible > 0 || empty.dataset.empty !== this._tab;
    }
    paintFeatCount(el, visible);
  }

  /** Rebuilds the minimal view a filter needs, straight off the row's data attributes. */
  _viewFor(row) {
    return {
      level: Number(row.dataset.level) || 0,
      category: row.dataset.category || null,
      types: (row.dataset.types || '').split('|').filter(Boolean),
      owned: row.dataset.owned === 'true',
      qualifies: row.dataset.qualifies === 'true',
      isNew: row.dataset.new === 'true',
      isUpdated: row.dataset.updated === 'true',
      searchText: row.dataset.search || ''
    };
  }

  async _loadDescription(row) {
    const body = row.querySelector(`.${PREFIX}-feat-description`);
    if (!body || body.dataset.loaded === 'true') return;
    body.dataset.loaded = 'true';
    body.innerHTML = await getEnrichedDescription(row.dataset.uuid, this.actor);
  }

  /* ── Actions ─────────────────────────────────────────────────────────────── */

  /**
   * The whitepaper's acquisition dialog: either confirm the spend, or explain exactly
   * why it cannot happen.
   */
  static async _onAcquire(event, target) {
    event.preventDefault();
    const uuid = target.closest(`.${PREFIX}-feat`)?.dataset.uuid;
    if (!uuid) return;

    const snapshot = buildActorSnapshot(this.actor);
    const pool = await getPointPool(this.actor);
    // The same snapshot the listing used: without it resolveVisibility can reveal
    // nothing, and a Secret Feat the player can see would not be found here.
    const feats = await listFeats({ forGM: game.user.isGM, snapshot });
    const feat = feats.find(f => f.uuid === uuid);
    if (!feat) return;

    const evaluation = isEligible(feat, snapshot, pool.remaining);
    const name = foundry.utils.escapeHTML(feat.name);

    // Belt and braces: the flag is the authority on ownership, not the rendered row.
    if (acquisitionOf(getState(this.actor), uuid)) {
      ui.notifications?.warn(game.i18n.localize('RDHF.dialog.reasonOwned'));
      this.render();
      return;
    }

    if (!evaluation.ok) {
      const reasons = [];
      if (evaluation.owned) reasons.push(game.i18n.localize('RDHF.dialog.reasonOwned'));
      if (!evaluation.hasPoints) reasons.push(game.i18n.localize('RDHF.dialog.reasonNoPoints'));
      for (const failure of evaluation.failures) {
        reasons.push(foundry.utils.escapeHTML(localizeCheck(failure).label));
      }
      await foundry.applications.api.DialogV2.prompt({
        window: { title: game.i18n.localize('RDHF.dialog.ineligibleTitle') },
        content:
          `<p>${game.i18n.format('RDHF.dialog.ineligibleBody', { name })}</p>` +
          `<ul class="${PREFIX}-reasons">${reasons.map(r => `<li>${r}</li>`).join('')}</ul>`,
        ok: { label: game.i18n.localize('RDHF.dialog.close') }
      });
      return;
    }

    // Narrative requirements are stated and never checked, so they cannot have blocked
    // the purchase above — which is exactly why they have to be said here instead. The
    // player is told the module is not judging these and that their GM is.
    //
    // escapeHTML is not optional: DialogV2 content is raw HTML and this is GM free-form
    // prose, the same reason every feat name in this module already goes through it.
    const soft = checkRequirements(feat, snapshot).filter(check => check.soft);
    const softBlock = soft.length
      ? `<p class="${PREFIX}-warning">${game.i18n.localize('RDHF.dialog.narrativeWarning')}</p>` +
        `<ul class="${PREFIX}-reasons">${soft
          .map(check => `<li>${foundry.utils.escapeHTML(localizeCheck(check).label)}</li>`)
          .join('')}</ul>`
      : '';

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize('RDHF.dialog.acquireTitle') },
      content:
        `<p>${game.i18n.format('RDHF.dialog.acquireBody', { name })}</p>` +
        softBlock +
        `<p class="${PREFIX}-warning">${game.i18n.localize('RDHF.dialog.acquireWarning')}</p>`
    });
    if (!confirmed) return;

    this._captureOpenRows();
    await grantFeat(this.actor, uuid);
    this.render();
  }

  /** GM only. Grants without charging a point and without checking requirements. */
  static async _onGrantAnyway(event, target) {
    event.preventDefault();
    if (!game.user.isGM) return;
    const uuid = target.closest(`.${PREFIX}-feat`)?.dataset.uuid;
    if (!uuid) return;

    // Two explicit buttons rather than a checkbox read back off button.form: whether a
    // grant charges a point decides whether the row later reads "Granted" or
    // "Acquired", and that is too visible an outcome to hang on a form lookup.
    // DialogV2.wait resolves to the pressed button's callback value.
    const choice = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize('RDHF.dialog.grantTitle') },
      content: `<p>${game.i18n.localize('RDHF.dialog.grantBody')}</p>`,
      buttons: [
        {
          action: 'free',
          label: game.i18n.localize('RDHF.dialog.grantFree'),
          icon: 'fa-solid fa-gift',
          default: true,
          callback: () => 'free'
        },
        {
          action: 'charge',
          label: game.i18n.localize('RDHF.dialog.grantCharge'),
          icon: 'fa-solid fa-coins',
          callback: () => 'charge'
        },
        {
          action: 'cancel',
          label: game.i18n.localize('RDHF.dialog.cancel'),
          icon: 'fa-solid fa-xmark',
          callback: () => null
        }
      ],
      rejectClose: false
    });
    if (choice !== 'free' && choice !== 'charge') return;

    this._captureOpenRows();
    await grantFeat(this.actor, uuid, { free: choice === 'free' });
    this.render();
  }

  /** GM only. Deletes the granted item and refunds the point. */
  static async _onRevoke(event, target) {
    event.preventDefault();
    if (!game.user.isGM) return;
    const row = target.closest(`.${PREFIX}-feat`);
    const uuid = row?.dataset.uuid;
    if (!uuid) return;

    const name = foundry.utils.escapeHTML(row.dataset.name ?? uuid);
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize('RDHF.dialog.revokeTitle') },
      content: `<p>${game.i18n.format('RDHF.dialog.revokeBody', { name })}</p>`
    });
    if (!confirmed) return;

    this._captureOpenRows();
    await revokeFeat(this.actor, uuid);
    this.render();
  }

  /**
   * Keep: the owner has seen how an owned Feat changed and keeps it. Clears the row's
   * notice, the tab count and the sheet badge's glow — the flag write re-renders both
   * through the module's updateActor hooks.
   */
  static async _onKeep(event, target) {
    event.preventDefault();
    if (!this.actor.isOwner) return;
    const uuid = target.closest(`.${PREFIX}-feat`)?.dataset.uuid;
    if (!uuid) return;
    this._captureOpenRows();
    await acknowledgeChange(this.actor, uuid);
    this.render();
  }

  /**
   * The owner hands a Feat back. Re-plans from the actor flag rather than trusting the
   * button, because the window may have shut since the render, and asks before writing.
   *
   * planRefund decides everything first: the Feats that go with this one (only those
   * that name it as a prerequisite and stop meeting it), whether any of them blocks the
   * whole refund, and which Feats stay owned but stop qualifying. Nothing is written
   * unless the plan is whole.
   */
  static async _onRefund(event, target) {
    event.preventDefault();
    if (!this.actor.isOwner || game.user.isGM) return;
    const uuid = target.closest(`.${PREFIX}-feat`)?.dataset.uuid;
    if (!uuid) return;

    const state = getState(this.actor);
    const snapshot = buildActorSnapshot(this.actor);
    // forGM + keepUuids: every Feat this character owns, withheld or not, with Rule
    // Automation already applied — the same requirements the catalog shows them.
    const records = await listFeats({
      forGM: true,
      keepUuids: state.acquired.map(e => e.uuid),
      snapshot
    });
    const byUuid = new Map(records.map(f => [f.uuid, f]));
    const nameOf = u =>
      this.actor.items.get(acquisitionOf(state, u)?.itemId ?? '')?.name ?? byUuid.get(u)?.name ?? u;

    const plan = planRefund({
      uuid,
      acquired: state.acquired,
      featOf: u => byUuid.get(u) ?? null,
      nameOf,
      snapshot,
      rules: getRefunds(),
      now: Date.now()
    });

    const escape = foundry.utils.escapeHTML;
    const list = uuids => `<ul class="${PREFIX}-reasons">${uuids.map(u => `<li>${escape(nameOf(u))}</li>`).join('')}</ul>`;
    const name = escape(nameOf(uuid));

    if (!plan.ok) {
      // The Feat itself can no longer go back: its window shut since the render.
      if (plan.blockedBy.includes(uuid)) {
        ui.notifications?.warn(game.i18n.format('RDHF.refund.closed', { name: nameOf(uuid) }));
        this.render();
        return;
      }
      await foundry.applications.api.DialogV2.prompt({
        window: { title: game.i18n.localize('RDHF.refund.blockedTitle') },
        content:
          `<p>${game.i18n.format('RDHF.refund.blockedBody', { name })}</p>` + list(plan.blockedBy),
        ok: { label: game.i18n.localize('RDHF.dialog.close') }
      });
      return;
    }

    const cascaded = plan.refunds.filter(r => r.uuid !== uuid).map(r => r.uuid);
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize('RDHF.refund.title') },
      content:
        `<p>${game.i18n.format('RDHF.refund.body', { name, count: plan.refunds.length })}</p>` +
        (cascaded.length
          ? `<p>${game.i18n.localize('RDHF.refund.cascade')}</p>` + list(cascaded)
          : '') +
        (plan.warnings.length
          ? `<p class="${PREFIX}-warning">${game.i18n.localize('RDHF.refund.warnings')}</p>` +
            list(plan.warnings)
          : '')
    });
    if (!confirmed) return;

    this._captureOpenRows();
    await refundFeats(this.actor, plan.refunds, nameOf);
    this.render();
  }

  /** GM only. Nudges the per-actor point adjustment. */
  static async _onAdjustPoints(event, target) {
    event.preventDefault();
    if (!game.user.isGM) return;
    const delta = Number(target.dataset.delta) || 0;
    const current = getState(this.actor).pointAdjustment;
    this._captureOpenRows();
    await setPointAdjustment(this.actor, current + delta);
    this.render();
  }

  /**
   * Tab switching is deliberately NOT a re-render — the rows for both tabs are already
   * rendered, so this is a class swap plus a filter pass. Re-rendering here would reset
   * the filter rail and steal focus, the same trap filtering itself has to avoid.
   */
  /**
   * Switches the My Investments layout. Applied in place, exactly as _applyFilters
   * applies is-summary: a re-render resets scroll and rebuilds the whole feat list,
   * and this is a cosmetic click. The setting write is only so the choice survives
   * closing the window.
   */
  static _onInvestLayout(event, target) {
    event.preventDefault();
    const layout = target.dataset.layout === 'grid' ? 'grid' : 'wide';
    setInvestmentsLayout(layout);
    this.element.querySelector(`.${PREFIX}-invest-list`)?.classList.toggle('is-grid', layout === 'grid');
    for (const button of this.element.querySelectorAll(`[data-action="investLayout"]`)) {
      button.classList.toggle('is-active', button.dataset.layout === layout);
      button.setAttribute('aria-pressed', String(button.dataset.layout === layout));
    }
  }

  static _onSelectTab(event, target) {
    event.preventDefault();
    this._tab = ['acquired', 'investments'].includes(target.dataset.tab)
      ? target.dataset.tab
      : 'available';
    for (const tab of this.element.querySelectorAll(`.${PREFIX}-tab[data-tab]`)) {
      tab.classList.toggle('is-active', tab.dataset.tab === this._tab);
    }
    this._applyFilters();
  }

  static _onClearFilters(event) {
    event.preventDefault();
    this._filters = blankFilterState();
    const el = this.element;
    el.querySelector(`.${PREFIX}-search`).value = '';
    for (const input of el.querySelectorAll('[data-filter]')) {
      if (input.type === 'checkbox') input.checked = false;
      else input.value = '';
    }
    this._applyFilters();
  }
}

/** Re-render open catalogs when the underlying data moves. */
export function registerCatalogHooks() {
  Hooks.on('updateActor', (actor, changes) => {
    if (changes.flags?.[MODULE_ID] || changes.system?.levelData) refreshCatalog(actor.id);
  });

  // Editing a Feature invalidates the cached pack index and its enriched description,
  // then re-renders every open catalog so the edit is visible without a reload. The
  // registry app is deliberately NOT re-rendered: it holds an unsaved working copy and
  // the GM may be mid-edit, and its next render re-reads the now-empty caches anyway.
  for (const hook of ['updateItem', 'deleteItem', 'createItem']) {
    Hooks.on(hook, doc => {
      // A Feature gained or lost ON a character can reveal or withdraw a Secret Feat, and
      // nothing else notices: updateActor fires only for this module's flags and for
      // levelData, and onFeatureDocumentChanged returns false for an embedded item by
      // design. Only that actor's catalog is re-rendered, and the pack caches are left
      // alone — an embedded item is a copy, never a source Feature.
      if (doc?.documentName === 'Item' && doc.type === ITEM_TYPES.FEATURE && doc.isEmbedded) {
        if (doc.parent?.id) refreshCatalog(doc.parent.id);
        return;
      }
      if (!onFeatureDocumentChanged(doc)) return;
      for (const app of openCatalogs.values()) app.render();
    });
  }
  Hooks.on('updateSetting', setting => {
    // The layout is applied by the click that changed it, so a render here would throw
    // away scroll position and open rows to paint what is already on screen. A client
    // setting may not raise this hook at all; the guard is here so it does not matter.
    if (setting.key === `${MODULE_ID}.${SETTINGS.INVEST_LAYOUT}`) return;
    // Nor does a GM setting a character aside from the Statistics figures: it changes
    // nothing a player can see, and a broad re-render would cost them scroll position
    // and open rows for it.
    if (setting.key === `${MODULE_ID}.${SETTINGS.EXCLUDED_ACTORS}`) return;
    // Nor does the GM's sidebar button, for the same reason.
    if (setting.key === `${MODULE_ID}.${SETTINGS.SIDEBAR_BUTTON}`) return;
    // Nor does the icon size table default: it is painted onto the page through two
    // custom properties (display/icon-size.mjs), and a row's size needs no render.
    if (setting.key === `${MODULE_ID}.${SETTINGS.ICON_TABLE}`) return;
    if (setting.key?.startsWith(`${MODULE_ID}.`)) {
      for (const app of openCatalogs.values()) app.render();
    }
  });
}

/**
 * Turns each tier's `levels` into display text. logic/investment.mjs emits the Levels
 * as numbers for the same reason a requirement check emits a descriptor: the language
 * layer owns the wording, and a span reads differently from a single Level.
 *
 * A tier with no Levels at all cannot arise today — a real tier has the Feats it
 * unblocks and a forward tier has the curve's — but it renders as an empty string
 * rather than a stray separator if one ever does.
 */
function decorateTiers(summary) {
  return summary.map(row => ({
    ...row,
    tiers: row.tiers.map(tier => ({ ...tier, levelText: levelText(tier.levels) })),
    // Fewer than two tiers means nothing — no Feat and, where the rule reaches, no
    // curve mark — asks for more than the first. Said in words, because an absent row
    // reads as "you have unlocked everything", which is almost never what it means.
    showNoMore: row.tiers.length < 2
  }));
}

/**
 * "for 3 more days" / "for 5 more hours". Whole days while a day or more is left, hours
 * after that: rounding 5 hours UP to "1 more day" would promise a window that is not there.
 */
function refundTimeLeft(ms) {
  const days = Math.floor(ms / 86_400_000);
  return days >= 1
    ? game.i18n.format('RDHF.refund.recentTooltipDays', { days })
    : game.i18n.format('RDHF.refund.recentTooltipHours', {
        hours: Math.max(1, Math.ceil(ms / HOUR_MS))
      });
}

function levelText(levels) {
  if (!levels?.length) return '';
  const from = levels[0];
  const to = levels[levels.length - 1];
  return from === to
    ? game.i18n.format('RDHF.catalog.investLevel', { level: from })
    : game.i18n.format('RDHF.catalog.investLevelRange', { from, to });
}
