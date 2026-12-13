/**
 * icon-size-config.mjs
 * The Display dialog (v1.12.0): how big a Feat's icon is drawn.
 *
 * Every user has a My size section, their own client setting. A GM also has a Table
 * default section, the world setting a player follows until they pick a size of their
 * own, and the push that resets every player back to following it. The rules themselves
 * are in logic/icon-size.mjs; this window edits two working copies and shows them.
 *
 * Three ways in, one window: Configure Settings (registerMenu, open to every user) and
 * the ⋮ header menu of the catalog and of the registry. It is a leaf inside apps/ like
 * review-export-dialog.mjs: both windows import it and it imports neither.
 *
 * Nothing re-renders while the dialog is edited. A size is two custom properties, so the
 * open windows and the preview row are repainted in place on every input, and Cancel —
 * or closing the window any other way — paints the stored values back.
 */

import { MODULE_ID, PREFIX, TEMPLATES } from '../constants.mjs';
import {
  applyIconSize,
  getCategories,
  getIconPreference,
  getIconTable,
  setIconPreference,
  setIconTable,
  taxonomyLabel
} from '../settings.mjs';
import { listFeats, typeLabels } from '../data/registry.mjs';
import {
  FOLLOW_MODE,
  ICON_MODES,
  ICON_PERCENT,
  ICON_PRESETS,
  clampPercent,
  iconPixels,
  percentOf,
  resolveIconSize
} from '../logic/icon-size.mjs';
import { paintIconSize } from '../display/icon-size.mjs';
import { describeRequirements } from './requirement-text.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * The icon a placeholder sample wears when no Feat is published yet: Daggerheart's own
 * default for a Feature (DHFeature.DEFAULT_ICON), so it is what a new Feat would show.
 */
const PLACEHOLDER_IMG = 'systems/daggerheart/assets/icons/documents/items/stars-stack.svg';

/** Opens the Display dialog, or brings the open one forward. */
export function openIconSizeConfig() {
  return new IconSizeConfig().render(true);
}

/** The ⋮ header-menu entry both windows add. */
export function iconSizeHeaderControl() {
  return {
    icon: 'fa-solid fa-magnifying-glass-plus',
    label: 'RDHF.iconSize.control',
    action: 'rdhfIconSize',
    onClick: () => openIconSizeConfig()
  };
}

export class IconSizeConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    // Fixed heights, one per audience: a player's dialog has one section and a GM's has
    // two. The body scrolls inside the window either way, so these are a comfortable
    // opening size rather than a fit that has to be exact.
    super(
      foundry.utils.mergeObject(
        { position: { height: game.user?.isGM ? 700 : 480 } },
        options,
        { inplace: false }
      )
    );
    this.#mine = getIconPreference();
    this.#table = getIconTable();
  }

  static DEFAULT_OPTIONS = {
    id: `${PREFIX}-size`,
    classes: [`${PREFIX}-size`],
    tag: 'form',
    window: {
      title: 'RDHF.iconSize.title',
      icon: 'fa-solid fa-magnifying-glass-plus',
      resizable: true
    },
    position: { width: 500 },
    form: {
      handler: IconSizeConfig.#onSubmit,
      closeOnSubmit: true
    },
    actions: {
      shuffle: IconSizeConfig.#onShuffle,
      push: IconSizeConfig.#onPush,
      cancel: IconSizeConfig.#onCancel
    }
  };

  static PARTS = { main: { template: TEMPLATES.ICON_SIZE } };

  /** This user's choice, as edited. */
  #mine;

  /** The table default, as edited. GM only; a player never writes it. */
  #table;

  /** Which section the pinned preview shows: 'mine' or 'table'. */
  #previewing = 'mine';

  /** Feats this user can see, read once per window. */
  #samples = null;

  /** The Feat currently in the preview, or null for the placeholder. */
  #sample = null;

  /**
   * One window, whichever way it was opened. Core swaps a same-id window's element out
   * from under the open instance without closing it — the registry's v1.11.4 trap — and
   * here that would leave the old instance's live preview painted on the page.
   */
  render(options) {
    const open = foundry.applications.instances.get(this.id);
    if (open && open !== this && open.rendered) {
      return open.maximize().then(() => {
        open.bringToFront();
        return open;
      });
    }
    return super.render(options);
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const isGM = game.user.isGM;
    const tablePx = iconPixels(this.#table);

    return {
      ...context,
      isGM,
      percentMin: ICON_PERCENT.min,
      percentMax: ICON_PERCENT.max,
      percentStep: ICON_PERCENT.step,
      mine: this.#section('mine', this.#mine, {
        follow: {
          value: FOLLOW_MODE,
          isFollow: true,
          label: game.i18n.format('RDHF.iconSize.follow', {
            size: this.#sizeName(this.#table, tablePx)
          })
        }
      }),
      table: isGM ? this.#section('table', this.#table) : null
    };
  }

  /** One section's controls: a radio per mode, the percentage, and the compact switch. */
  #section(key, choice, { follow = null } = {}) {
    const modes = ICON_MODES.map(mode => ({
      value: mode,
      label:
        mode === 'custom'
          ? game.i18n.localize('RDHF.iconSize.mode.custom')
          : game.i18n.format('RDHF.iconSize.preset', {
              name: game.i18n.localize(`RDHF.iconSize.mode.${mode}`),
              px: ICON_PRESETS[mode]
            })
    }));
    if (follow) modes.unshift(follow);
    return {
      key,
      modes: modes.map(m => ({ ...m, checked: m.value === choice.mode })),
      percent: choice.percent,
      compact: choice.compact,
      // The first paint's disabled state; #syncControls keeps it in step after that.
      percentDisabled: choice.mode !== 'custom',
      compactDisabled: choice.mode === FOLLOW_MODE
    };
  }

  /** "Medium (48 px)" / "Custom (150%, 51 px)", for the Follow option's label. */
  #sizeName(choice, px) {
    if (choice.mode === 'custom') {
      return game.i18n.format('RDHF.iconSize.customName', { percent: choice.percent, px });
    }
    return game.i18n.format('RDHF.iconSize.preset', {
      name: game.i18n.localize(`RDHF.iconSize.mode.${choice.mode}`),
      px
    });
  }

  /**
   * Listeners go on the root, once: with `tag: 'form'` the root element survives every
   * re-render, so binding here in _onRender would stack a listener per render.
   */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    // Which section the preview follows: the last one edited. Read off the control the
    // event came from, so a click into either section is enough to switch.
    const track = event => {
      const section = event.target.closest('[data-section]');
      if (section) this.#previewing = section.dataset.section;
      this.#syncSlider(event.target, section);
      this.#readForm();
      this.#syncControls();
      this.#paint();
    };
    this.element.addEventListener('input', track);
    this.element.addEventListener('change', track);
  }

  /**
   * The sample Feats are loaded HERE, before the window exists, and never in _onRender.
   * Core positions a window only after _onRender resolves, and listFeats may index every
   * source pack — awaiting it there left the window on the page, unpositioned, in the
   * top-left corner until it returned. Awaited here, it simply opens a moment later, in
   * place.
   */
  async _preFirstRender(context, options) {
    await super._preFirstRender(context, options);
    this.#samples = await this.#loadSamples();
    this.#pickSample();
  }

  /** Synchronous on purpose: see _preFirstRender. */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#buildPreview();
    this.#syncControls();
    this.#paint();
  }

  /**
   * The slider and the number field are two handles on one value. Dragging writes the
   * field; typing moves the slider to the clamped value, but never rewrites the field
   * itself mid-typing ("1" on the way to "150" is not a value to correct).
   */
  #syncSlider(target, section) {
    if (!section || !(target instanceof HTMLInputElement)) return;
    const key = section.dataset.section;
    const field = section.querySelector(`input[name="${key}.percent"]`);
    const slider = section.querySelector('input[data-percent-slider]');
    if (!field || !slider) return;
    if (target === slider) field.value = slider.value;
    else if (target === field) slider.value = String(clampPercent(field.value));
  }

  /** Reads both sections back into the working copies. Disabled inputs keep their value. */
  #readForm() {
    const read = (key, base) => {
      const el = this.element;
      const mode = el.querySelector(`input[name="${key}.mode"]:checked`)?.value ?? base.mode;
      const percentInput = el.querySelector(`input[name="${key}.percent"]`);
      const compactInput = el.querySelector(`input[name="${key}.compact"]`);
      let percent = base.percent;
      if (mode === 'custom' && base.mode !== 'custom') {
        // Entering Custom starts from the size already in effect, which is what the
        // slider has been showing: the icon must not jump when it is unlocked. Stepped,
        // so Medium's 141% starts the slider at 140%.
        percent = clampPercent(percentOf(this.#effectivePx(base)));
      } else if (mode === 'custom' && percentInput) {
        // Clamped only on the way into the working copy, never written back into the
        // field while it is being typed in: "1" on the way to "150" is not a value.
        percent = clampPercent(percentInput.value);
      }
      return {
        ...base,
        mode,
        percent,
        compact: compactInput ? compactInput.checked : base.compact
      };
    };
    this.#mine = read('mine', this.#mine);
    if (game.user.isGM) this.#table = read('table', this.#table);
  }

  /** The pixel size a section's choice draws at — a Follow choice, the table's. */
  #effectivePx(choice) {
    return resolveIconSize(choice, this.#table).px;
  }

  /**
   * The percentage is editable only on Custom; a Follow choice has no size of its own,
   * so its compact switch is disabled too and the Follow label says where the size comes
   * from.
   */
  #syncControls() {
    for (const section of this.element.querySelectorAll('[data-section]')) {
      const key = section.dataset.section;
      const choice = key === 'table' ? this.#table : this.#mine;
      const following = choice.mode === FOLLOW_MODE;
      const percent = section.querySelector(`input[name="${key}.percent"]`);
      const compact = section.querySelector(`input[name="${key}.compact"]`);
      const slider = section.querySelector('input[data-percent-slider]');
      const custom = choice.mode === 'custom';
      if (percent) percent.disabled = !custom;
      if (slider) slider.disabled = !custom;
      if (compact) compact.disabled = following;

      // The slider and field always show the size in effect, so picking a preset (or
      // Follow) moves them even while they are locked. Written whenever the section is
      // NOT on Custom, and once on the way in; never while Custom is being typed into.
      const px = this.#effectivePx(choice);
      const entering = custom && section.dataset.lastMode !== 'custom';
      if (!custom || entering) {
        const shown = String(custom ? choice.percent : percentOf(px));
        if (percent) percent.value = shown;
        if (slider) slider.value = shown;
      }
      section.dataset.lastMode = choice.mode;

      const pxOut = section.querySelector('[data-px]');
      if (pxOut) pxOut.textContent = game.i18n.format('RDHF.iconSize.pixels', { px });
    }

    // A player's Follow label names the table default, which only a GM can change here —
    // repainted so a GM following their own table sees the label track their edit.
    const follow = this.element.querySelector(`[data-follow-label]`);
    if (follow) {
      follow.textContent = game.i18n.format('RDHF.iconSize.follow', {
        size: this.#sizeName(this.#table, iconPixels(this.#table))
      });
    }
  }

  /**
   * Paints the drafts. The page gets what THIS user will see after Save — their own
   * choice resolved against the draft table default — and the preview row gets the
   * section last edited, which for a GM editing the table may differ from their own.
   */
  #paint() {
    paintIconSize(resolveIconSize(this.#mine, this.#table));

    const preview = this.element.querySelector(`.${PREFIX}-size-preview-rows`);
    if (!preview) return;
    const shown =
      this.#previewing === 'table' && game.user.isGM
        ? resolveIconSize({ mode: FOLLOW_MODE }, this.#table)
        : resolveIconSize(this.#mine, this.#table);
    paintIconSize(shown, preview);

    const label = this.element.querySelector(`.${PREFIX}-size-preview-label`);
    if (label) {
      label.textContent = game.i18n.localize(
        this.#previewing === 'table' ? 'RDHF.iconSize.previewTable' : 'RDHF.iconSize.previewMine'
      );
    }
    const compactRow = preview.querySelector(`.${PREFIX}-size-preview-compact`);
    if (compactRow) compactRow.hidden = !this.#compactOn();
  }

  /** Whether the section the preview shows has its compact switch on. */
  #compactOn() {
    if (this.#previewing === 'table' && game.user.isGM) return this.#table.compact;
    return this.#mine.mode === FOLLOW_MODE ? this.#table.compact : this.#mine.compact;
  }

  /**
   * The Feats this user could pick from in the catalog: published and withheld from
   * nobody. No snapshot is passed, so a Secret Feat never resolves as revealed and can
   * never be shown here — a GM gets the same list, so their sample is one a player sees.
   */
  async #loadSamples() {
    try {
      const feats = await listFeats();
      const featLabels = Object.fromEntries(feats.map(f => [f.uuid, f.name]));
      const categoryLabels = Object.fromEntries(
        getCategories().map(c => [c.id, taxonomyLabel(c) || c.id])
      );
      return feats
        .filter(f => f.published && !f.revealed)
        .map(f => ({
          name: f.name,
          img: f.img,
          level: f.level,
          categoryLabel: f.categoryLabel,
          typeLabels: typeLabels(f),
          summary: f.summary,
          requirements: describeRequirements(f, { categoryLabels, featLabels })
        }));
    } catch (err) {
      console.warn(`${MODULE_ID} | Display preview could not list Feats.`, err);
      return [];
    }
  }

  /** A random sample, never the one already shown when there is a choice. */
  #pickSample() {
    const pool = this.#samples ?? [];
    if (!pool.length) {
      this.#sample = null;
    } else {
      const others = pool.length > 1 ? pool.filter(f => f !== this.#sample) : pool;
      this.#sample = others[Math.floor(Math.random() * others.length)];
    }
    this.#buildPreview();
  }

  /**
   * Builds the sample rows from the catalog's own classes, so the preview IS a catalog
   * row at the chosen size rather than an imitation of one. Display only: no expand, no
   * buttons. Requirement chips are muted (`rdhf-reg-reqs`), as on the registry's Requires
   * line — there is no character here to measure them against.
   */
  #buildPreview() {
    const host = this.element?.querySelector(`.${PREFIX}-size-preview-rows`);
    if (!host) return;
    const t = key => game.i18n.localize(key);
    const sample = this.#sample ?? {
      name: t('RDHF.iconSize.placeholderName'),
      img: PLACEHOLDER_IMG,
      level: 1,
      categoryLabel: null,
      typeLabels: [],
      summary: t('RDHF.iconSize.placeholderSummary'),
      requirements: []
    };

    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined && text !== null) node.textContent = text;
      return node;
    };
    const img = className => {
      const node = el('img', className);
      node.src = sample.img || PLACEHOLDER_IMG;
      node.alt = '';
      return node;
    };
    const chip = (modifier, text) => el('span', `${PREFIX}-chip ${PREFIX}-chip--${modifier}`, text);
    const levelText = `${t('RDHF.catalog.levelShort')} ${sample.level}`;

    // The main row: arrow, icon, title line, Requires line, summary.
    const row = el('div', `${PREFIX}-feat ${PREFIX}-size-preview-row`);
    const summary = el('div', `${PREFIX}-feat-summary`);
    summary.append(el('span', `${PREFIX}-arrow`, '▶'), img(`${PREFIX}-feat-img`));
    const main = el('div', `${PREFIX}-feat-main`);
    const title = el('div', `${PREFIX}-feat-titleline`);
    title.append(el('span', `${PREFIX}-feat-name`, sample.name), chip('level', levelText));
    if (sample.categoryLabel) title.append(chip('category', sample.categoryLabel));
    for (const label of sample.typeLabels) title.append(chip('type', label));
    main.append(title);
    if (sample.requirements.length) {
      const reqs = el('div', `${PREFIX}-req-line ${PREFIX}-reg-reqs`);
      reqs.append(el('span', `${PREFIX}-req-label`, t('RDHF.catalog.requires')));
      for (const entry of sample.requirements) {
        const c = chip('req', null);
        if (entry.soft) {
          c.classList.add('is-soft');
          c.append(el('i', 'fa-solid fa-question'));
        }
        c.append(document.createTextNode(entry.label));
        reqs.append(c);
      }
      main.append(reqs);
    }
    if (sample.summary) main.append(el('p', `${PREFIX}-feat-teaser`, sample.summary));
    summary.append(main);
    row.append(summary);

    // The compact sample: a Curation-queue-style line, shown only while compact is on.
    const compact = el('div', `${PREFIX}-size-preview-compact`);
    compact.append(
      img(`${PREFIX}-feat-img ${PREFIX}-feat-img--small`),
      el('span', `${PREFIX}-cur-row-name`, sample.name),
      chip('level', levelText)
    );

    host.replaceChildren(row, compact);
  }

  /* ── Actions ─────────────────────────────────────────────────────────────── */

  static #onShuffle() {
    this.#pickSample();
    this.#paint();
  }

  static #onCancel() {
    this.close();
  }

  /**
   * Apply to all players now: saves the table default and stamps it as a push, after a
   * confirmation, because it overwrites every player's own choice. The window stays open
   * — My size is still a draft, and Save or Cancel decides it.
   */
  static async #onPush() {
    if (!game.user.isGM) return;
    this.#readForm();
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize('RDHF.iconSize.pushTitle') },
      content: `<p>${game.i18n.localize('RDHF.iconSize.pushBody')}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;
    await setIconTable(this.#table, { push: true });
    this.#table = getIconTable();
    ui.notifications.info(game.i18n.localize('RDHF.iconSize.pushed'));
    // The table default's onChange repainted from the STORED preference; put the draft
    // back on the page while the dialog is still open.
    this.#paint();
  }

  /** Save: both working copies, then the window closes (closeOnSubmit). */
  static async #onSubmit() {
    this.#readForm();
    await setIconPreference(this.#mine);
    if (game.user.isGM) await setIconTable(this.#table);
  }

  /** However the window closes, the page goes back to what is stored. */
  async _onClose(options) {
    await super._onClose?.(options);
    applyIconSize();
  }
}
