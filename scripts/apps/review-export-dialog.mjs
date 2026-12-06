/**
 * review-export-dialog.mjs
 * The GM's choice of what goes into a review export: which withheld Feats to include,
 * which Categories and Types, which Levels, and a note for the reviewer — with a live
 * count of the Feats the choice keeps, so nothing is exported blind.
 *
 * A leaf inside apps/, like requirement-text.mjs: it reaches only logic/ and is imported
 * by the registry app alone. The dialog decides nothing about the file; it returns a
 * selection in the shape logic/review.mjs reads, and the registry app builds from it.
 *
 * It does NOT carry the `rdhf` class. That class brings two rules written for the
 * full-bleed windows (`.rdhf button { color: inherit }` and `.rdhf .window-content
 * { padding: 0 }`) that every dialog wearing it has to undo; this one keeps core's dialog
 * styling and adds only its own layout.
 */

import { PREFIX } from '../constants.mjs';
import { NO_TYPE_KEY, UNCURATED_KEY, countSelected } from '../logic/review.mjs';

const esc = value => foundry.utils.escapeHTML(String(value ?? ''));
const t = key => game.i18n.localize(key);

/**
 * @param {object} args
 * @param {Array<object>} args.records   from selectionRecords — what the count is taken over
 * @param {Array<{id: string, label: string, hidden: boolean}>} args.categories
 * @param {Array<{id: string, label: string, hidden: boolean}>} args.types
 * @param {boolean} args.dirty  the registry has unsaved changes, which the export includes
 * @returns {Promise<{selection: object, note: string}|null>}  null when cancelled
 */
export async function askReviewSelection({ records, categories, types, dirty = false }) {
  const { DialogV2 } = foundry.applications.api;
  const total = records.length;

  const result = await DialogV2.wait({
    classes: [`${PREFIX}-review-dialog`],
    window: { title: t('RDHF.review.title'), icon: 'fa-solid fa-file-circle-check' },
    position: { width: 560 },
    content: content({ categories, types, dirty }),
    buttons: [
      {
        action: 'export',
        label: 'RDHF.review.export',
        icon: 'fa-solid fa-file-export',
        default: true,
        callback: (_event, button) => readSelection(button.form)
      },
      { action: 'cancel', label: 'RDHF.dialog.cancel', icon: 'fa-solid fa-xmark' }
    ],
    render: (_event, dialog) => wire(dialog.element, records, total),
    rejectClose: false
  });

  // Cancel resolves to its action string and a dismissed dialog to null; only Export
  // returns an object.
  return result && typeof result === 'object' ? result : null;
}

/** The dialog body. Every label passes through escapeHTML: taxonomy labels are GM text. */
function content({ categories, types, dirty }) {
  const box = (name, value, label, { hidden = false } = {}) =>
    `<label class="${PREFIX}-review-option">` +
    `<input type="checkbox" name="${name}" value="${esc(value)}" checked> ` +
    `<span>${esc(label)}</span>` +
    (hidden
      ? ` <i class="fa-solid fa-eye-slash ${PREFIX}-review-hidden" data-tooltip="${esc(t('RDHF.review.hiddenEntry'))}"></i>`
      : '') +
    '</label>';

  const setButtons = name =>
    `<span class="${PREFIX}-review-set">` +
    `<button type="button" data-review-set="${name}:all">${esc(t('RDHF.review.all'))}</button>` +
    `<button type="button" data-review-set="${name}:none">${esc(t('RDHF.review.none'))}</button>` +
    '</span>';

  const include = [
    ['hidden', 'RDHF.review.includeHidden'],
    ['taxonomy', 'RDHF.review.includeTaxonomy'],
    ['unpublished', 'RDHF.review.includeUnpublished']
  ]
    .map(([key, label]) => box(`include.${key}`, key, t(label)))
    .join('');

  const categoryBoxes =
    categories.map(c => box('category', c.id, c.label, { hidden: c.hidden })).join('') +
    box('category', UNCURATED_KEY, t('RDHF.review.uncurated'));
  const typeBoxes =
    types.map(ty => box('type', ty.id, ty.label, { hidden: ty.hidden })).join('') +
    box('type', NO_TYPE_KEY, t('RDHF.review.noType'));

  return (
    `<p class="${PREFIX}-review-intro">${esc(t('RDHF.review.intro'))}</p>` +
    (dirty
      ? `<p class="${PREFIX}-review-warning"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(t('RDHF.review.unsaved'))}</p>`
      : '') +
    `<fieldset class="${PREFIX}-review-include"><legend>${esc(t('RDHF.review.include'))}</legend>${include}</fieldset>` +
    `<fieldset><legend>${esc(t('RDHF.review.categories'))}${setButtons('category')}</legend>` +
    `<div class="${PREFIX}-review-list">${categoryBoxes}</div></fieldset>` +
    `<fieldset><legend>${esc(t('RDHF.review.types'))}${setButtons('type')}</legend>` +
    `<div class="${PREFIX}-review-list">${typeBoxes}</div></fieldset>` +
    `<fieldset class="${PREFIX}-review-levels"><legend>${esc(t('RDHF.review.levels'))}</legend>` +
    `<label>${esc(t('RDHF.review.levelFrom'))} <input type="number" name="levelMin" min="1" step="1"></label>` +
    `<label>${esc(t('RDHF.review.levelTo'))} <input type="number" name="levelMax" min="1" step="1"></label>` +
    '</fieldset>' +
    `<fieldset><legend>${esc(t('RDHF.review.note'))}</legend>` +
    // A hint line, not a placeholder: DialogV2 runs content through cleanHTML, whose
    // allow-list gives <textarea> no `placeholder` attribute.
    '<textarea name="reviewerNote" rows="3"></textarea>' +
    `<p class="hint">${esc(t('RDHF.review.noteHint'))}</p>` +
    '</fieldset>' +
    `<p class="${PREFIX}-review-count" aria-live="polite"></p>`
  );
}

/**
 * The form as a selection. A list with every box ticked is `null` — "no constraint" —
 * so a Feat filed under an id the dialog does not list is still exported when nothing
 * was narrowed.
 */
function readSelection(form) {
  const picked = name => {
    const boxes = [...form.querySelectorAll(`input[name="${name}"]`)];
    const on = boxes.filter(b => b.checked).map(b => b.value);
    return on.length === boxes.length ? null : on;
  };
  const ticked = key => form.querySelector(`input[name="include.${key}"]`)?.checked !== false;
  const level = name => {
    const n = Number.parseInt(form.querySelector(`input[name="${name}"]`)?.value, 10);
    return Number.isFinite(n) ? n : null;
  };
  return {
    selection: {
      include: { hidden: ticked('hidden'), taxonomy: ticked('taxonomy'), unpublished: ticked('unpublished') },
      categories: picked('category'),
      types: picked('type'),
      levelMin: level('levelMin'),
      levelMax: level('levelMax')
    },
    note: String(form.querySelector('textarea[name="reviewerNote"]')?.value ?? '').trim()
  };
}

/** Live count, the All / None buttons, and Export disabled when nothing is selected. */
function wire(element, records, total) {
  const form = element.querySelector('form') ?? element;
  const count = form.querySelector(`.${PREFIX}-review-count`);
  const exportButton = form.querySelector('button[data-action="export"]');

  const update = () => {
    const n = countSelected(records, readSelection(form).selection);
    if (count) count.textContent = game.i18n.format('RDHF.review.count', { count: n, total });
    if (exportButton) exportButton.disabled = n === 0;
  };

  for (const button of form.querySelectorAll('[data-review-set]')) {
    button.addEventListener('click', event => {
      event.preventDefault();
      const [name, value] = button.dataset.reviewSet.split(':');
      for (const box of form.querySelectorAll(`input[name="${name}"]`)) box.checked = value === 'all';
      update();
    });
  }
  form.addEventListener('change', update);
  form.addEventListener('input', update);
  update();
}
