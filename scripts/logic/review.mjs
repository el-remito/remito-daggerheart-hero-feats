/**
 * review.mjs
 * The review export: one self-contained JSON file a reviewer — usually an agent checking
 * Feats against a design guideline — can read with no Foundry at hand. Names, rules text,
 * resolved references, the requirement chain players actually face, how every field is
 * evaluated (`schemaNotes`), how Feats work at the table (`context`), and a list of the
 * data problems the module can detect (`validation`).
 *
 * Pure: plain records in, one plain object out. The data layer (data/review-export.mjs)
 * reads the packs and documents and hands this file normalized feats, item text and
 * reference names; the registry app hands it the working taxonomy, curve and formula.
 *
 * It is a SEPARATE file from the backup Export, on purpose. That file is the registry,
 * and Import replaces the world's registry with it; this one may leave Feats out (the GM
 * chooses what to send), so Import refuses it by its `format`. Every field the backup
 * carries per Feat is carried here with its meaning unchanged — the additions only add.
 *
 * `schemaNotes` and `context` are English prose stated HERE, beside the code they
 * describe the result of. Their reader is an agent and the field names they explain are
 * English, so they are not localized. Change requirements.mjs or automation.mjs and the
 * prose here has to change with it — CLAUDE.md says so where the next reader will look.
 */

import { TRAITS, RESOURCE_REQS } from '../constants.mjs';
import { ATOMS, sameName } from './requirements.mjs';
import { autoInvestmentRow, untrackedCategoryIds } from './automation.mjs';
import { isPublished } from './visibility.mjs';

/** The `format` marker Import refuses, and the version of this file's shape. */
export const REVIEW_FORMAT = 'review';
export const REVIEW_FORMAT_VERSION = 2;

/** Selection keys for the two "nothing chosen" buckets the dialog offers. */
export const UNCURATED_KEY = '__uncurated__';
export const NO_TYPE_KEY = '__none__';

/**
 * The three reasons a Feat may be withheld from players, as the export dialog's Include
 * boxes name them. `taxonomy` covers a hidden Category or Type in either mode — hide
 * outright, or reveal on prerequisite (a Secret Feat).
 */
export const WITHHOLDS = ['hidden', 'taxonomy', 'unpublished'];

/* ── Withholding ───────────────────────────────────────────────────────────── */

/**
 * Hidden taxonomy entries reduced to id → whether the entry is in reveal mode, the shape
 * resolveVisibility (logic/visibility.mjs) takes.
 * @param {Array<object>} entries
 * @returns {Map<string, boolean>}
 */
export function hiddenEntries(entries) {
  return new Map((entries ?? []).filter(e => e?.hidden).map(e => [e.id, e.reveal === true]));
}

/**
 * Why a Feat is or is not shown to players, spelled out. The same precedence
 * resolveVisibility applies — strictest wins — but as facts rather than a verdict, because
 * the reviewer needs to know WHICH withhold applies, and a GM export has no character to
 * resolve a Secret Feat's reveal against.
 *
 * `state`: unpublished > hidden > withheld (a hidden entry NOT in reveal mode) > secret
 * (every hidden entry on it is in reveal mode) > visible.
 *
 * @param {object} feat  normalized feat
 * @param {{hiddenCategories: Map<string, boolean>, hiddenTypes: Map<string, boolean>}} taxonomy
 * @returns {{published: boolean, hidden: boolean, withheldByCategory: boolean,
 *            withheldByTypes: string[], secret: boolean, state: string}}
 */
export function visibilityOf(feat, { hiddenCategories = new Map(), hiddenTypes = new Map() } = {}) {
  const published = isPublished(feat);
  const hidden = feat?.hidden === true;
  const withheldByCategory = Boolean(feat?.category) && hiddenCategories.has(feat.category);
  const withheldByTypes = (feat?.types ?? []).filter(t => hiddenTypes.has(t));

  const modes = [];
  if (withheldByCategory) modes.push(hiddenCategories.get(feat.category) === true);
  for (const t of withheldByTypes) modes.push(hiddenTypes.get(t) === true);
  const secret = published && !hidden && modes.length > 0 && modes.every(Boolean);

  let state = 'visible';
  if (!published) state = 'unpublished';
  else if (hidden) state = 'hidden';
  else if (modes.some(reveal => !reveal)) state = 'withheld';
  else if (secret) state = 'secret';

  return { published, hidden, withheldByCategory, withheldByTypes, secret, state };
}

/**
 * The Include boxes a Feat answers to: every withhold that applies to it. A Feat is
 * exported only when EVERY one of them is ticked — strictest wins here too, so an
 * unpublished Feat that is also flagged hidden stays out when either box is clear.
 * @param {object} visibility  from visibilityOf
 * @returns {string[]}
 */
export function withholdGroups(visibility) {
  const groups = [];
  if (!visibility.published) groups.push('unpublished');
  if (visibility.hidden) groups.push('hidden');
  if (visibility.withheldByCategory || visibility.withheldByTypes.length) groups.push('taxonomy');
  return groups;
}

/* ── Selection ─────────────────────────────────────────────────────────────── */

/**
 * The selection a fresh dialog opens with: everything. `categories` and `types` are
 * `null` for "no constraint" rather than a full list, so a Feat filed under an id the
 * taxonomy no longer has is still exported when nothing was narrowed.
 */
export function blankSelection() {
  return {
    include: { hidden: true, taxonomy: true, unpublished: true },
    categories: null,
    types: null,
    levelMin: null,
    levelMax: null
  };
}

/**
 * The plain records the dialog counts against and the payload selects with, one per Feat.
 * @param {Array<{uuid: string, feat: object}>} feats
 * @param {{categories: Array<object>, types: Array<object>}} taxonomy  raw entries
 * @returns {Array<{uuid: string, level: number, category: string|null, types: string[],
 *                  groups: string[], visibility: object}>}
 */
export function selectionRecords(feats, { categories = [], types = [] } = {}) {
  const hidden = { hiddenCategories: hiddenEntries(categories), hiddenTypes: hiddenEntries(types) };
  return (feats ?? []).map(({ uuid, feat }) => {
    const visibility = visibilityOf(feat, hidden);
    return {
      uuid,
      level: Number(feat.level) || 1,
      category: feat.category ?? null,
      types: feat.types ?? [],
      groups: withholdGroups(visibility),
      visibility
    };
  });
}

/** True when an Include box the GM cleared keeps this Feat out. */
export function excludedByWithhold(record, selection) {
  const include = selection?.include ?? {};
  return record.groups.some(g => include[g] === false);
}

/**
 * Whether one record is in the export.
 * @param {object} record     from selectionRecords
 * @param {object} selection  from blankSelection, as the dialog edited it
 * @returns {boolean}
 */
export function matchesSelection(record, selection) {
  const s = selection ?? blankSelection();
  if (excludedByWithhold(record, s)) return false;

  if (Array.isArray(s.categories) && !s.categories.includes(record.category ?? UNCURATED_KEY)) return false;

  const min = Number.parseInt(s.levelMin, 10);
  const max = Number.parseInt(s.levelMax, 10);
  if (Number.isFinite(min) && record.level < min) return false;
  if (Number.isFinite(max) && record.level > max) return false;

  // Any-of, exactly like the rail. A Feat with no Type answers only to "No Type".
  if (Array.isArray(s.types)) {
    if (!record.types.length) return s.types.includes(NO_TYPE_KEY);
    if (!record.types.some(t => s.types.includes(t))) return false;
  }
  return true;
}

/** How many records a selection keeps — the dialog's live count. */
export function countSelected(records, selection) {
  return (records ?? []).filter(r => matchesSelection(r, selection)).length;
}

/** True when the selection leaves anything out at all, which names the file `-partial`. */
export function isPartialSelection(records, selection) {
  return countSelected(records, selection) < (records ?? []).length;
}

/* ── References ────────────────────────────────────────────────────────────── */

/**
 * Whether a `requirements.features` entry is a document UUID rather than a plain Feature
 * name. The evaluator does not care — it tests every entry both ways — but the reader
 * does: a UUID that resolves to nothing is a broken link, while a name that matches no
 * Feat is usually a class Feature, which only a character can answer.
 * @param {string} ref
 * @returns {boolean}
 */
export function looksLikeUuid(ref) {
  const s = String(ref ?? '').trim();
  return !/\s/.test(s) && /^(Compendium\.[^.]+\.[^.]+\.|[A-Z][A-Za-z]+\.[A-Za-z0-9]{16}(\.|$))/.test(s);
}

/** The investment chain players face, and where it came from. */
function investmentOf(feat, rule) {
  const derived = autoInvestmentRow(feat, rule);
  if (derived) return { source: 'derived', rows: [derived] };
  // The same filter checkRequirements and authoredRows apply: a row with no Category or
  // a count of 0 produces no clause, so it is not part of what anyone faces.
  const authored = (feat.requirements?.categoryInvestment ?? []).filter(r => r?.category && Number(r.count));
  if (authored.length) {
    return {
      source: 'authored',
      rows: authored.map((r, i) => ({
        category: r.category,
        count: Number(r.count),
        join: i === 0 ? null : r.join === 'or' ? 'or' : 'and'
      }))
    };
  }
  if (rule?.enabled && feat.autoExempt === true) return { source: 'exempt', rows: [] };
  return { source: 'none', rows: [] };
}

/** One Unix-ms stamp as ISO 8601 UTC, or null for "never" (0, and the legacy sentinel 1). */
function isoDate(ms) {
  const n = Number(ms);
  return Number.isFinite(n) && n > 1 ? new Date(n).toISOString() : null;
}

/* ── The payload ───────────────────────────────────────────────────────────── */

/**
 * The whole review file.
 *
 * @param {object} input
 * @param {string} input.moduleId
 * @param {string} input.moduleVersion
 * @param {number} input.exportedAt     Unix ms
 * @param {string} [input.reviewerNote]
 * @param {object} input.registry       the registry working copy ({ sources, feats })
 * @param {Array<{uuid: string, feat: object, stored: object|null,
 *                item: {name: string|null, descriptionText: string, missing: boolean}}>} input.feats
 *   EVERY Feat — registry entries and untouched pack Features alike; `feat` normalized
 * @param {Object<string, string>} [input.refNames]  uuid → name, for non-Feat UUID references
 * @param {Array<object>} input.categories  raw taxonomy entries
 * @param {Array<object>} input.types       raw taxonomy entries
 * @param {{categories: Object<string, string>, types: Object<string, string>}} input.labels
 *   id → displayed label
 * @param {object} input.rule     the investmentByLevel rule, built with its exempt Categories
 * @param {string} input.formula  the point formula
 * @param {object} [input.selection]  from blankSelection, as the dialog edited it
 * @returns {object}
 */
export function buildReviewPayload(input) {
  const {
    moduleId,
    moduleVersion,
    exportedAt,
    reviewerNote = '',
    registry = {},
    feats = [],
    refNames = {},
    categories = [],
    types = [],
    labels = { categories: {}, types: {} },
    rule = null,
    formula = '',
    selection = blankSelection()
  } = input ?? {};

  const records = selectionRecords(feats, { categories, types });
  const recordOf = new Map(records.map(r => [r.uuid, r]));
  const byUuid = new Map(feats.map(f => [f.uuid, f]));
  const withheld = uuid => {
    const record = recordOf.get(uuid);
    return Boolean(record) && excludedByWithhold(record, selection);
  };
  const nameOf = uuid => byUuid.get(uuid)?.item?.name ?? null;
  const categoryLabel = id => (id ? labels.categories?.[id] ?? id : null);

  // Reverse index for requiredBy, over the FULL registry: a chunk still shows the Feats in
  // other chunks that build on it. An entry points at a Feat by uuid, or by a name that
  // Feat answers to — the evaluator tests both, so both are dependencies.
  const requiredBy = new Map();
  for (const { uuid, feat } of feats) {
    for (const ref of feat.requirements?.features ?? []) {
      const targets = byUuid.has(ref)
        ? [ref]
        : looksLikeUuid(ref)
          ? []
          : feats.filter(f => f.item?.name && sameName(f.item.name, ref)).map(f => f.uuid);
      for (const target of targets) {
        if (target === uuid) continue;
        if (!requiredBy.has(target)) requiredBy.set(target, new Set());
        requiredBy.get(target).add(uuid);
      }
    }
  }

  const resolveRef = ref => {
    if (byUuid.has(ref)) {
      if (withheld(ref)) return { uuid: ref, withheld: true };
      const target = byUuid.get(ref);
      return {
        uuid: ref,
        name: nameOf(ref),
        categoryLabel: categoryLabel(target.feat.category),
        level: Number(target.feat.level) || 1,
        // A registry entry whose item is gone cannot be acquired, so it is a broken link.
        kind: target.item?.missing ? 'unresolved' : 'feat'
      };
    }
    if (looksLikeUuid(ref)) {
      const name = refNames[ref] ?? null;
      return { uuid: ref, name, categoryLabel: null, level: null, kind: name ? 'feature' : 'unresolved' };
    }
    // A plain name. Pointed at a Feat only when one answers to it and is in view; the
    // name itself is already in requirements.features, so stating it reveals nothing.
    const match = feats.find(f => f.item?.name && sameName(f.item.name, ref) && !withheld(f.uuid));
    return match
      ? {
          uuid: match.uuid,
          name: ref,
          categoryLabel: categoryLabel(match.feat.category),
          level: Number(match.feat.level) || 1,
          kind: 'featByName'
        }
      : { uuid: null, name: ref, categoryLabel: null, level: null, kind: 'name' };
  };

  const exported = feats
    .filter(f => matchesSelection(recordOf.get(f.uuid), selection))
    .sort(
      (a, b) =>
        String(categoryLabel(a.feat.category) ?? '￿').localeCompare(String(categoryLabel(b.feat.category) ?? '￿')) ||
        (Number(a.feat.level) || 1) - (Number(b.feat.level) || 1) ||
        String(a.item?.name ?? a.uuid).localeCompare(String(b.item?.name ?? b.uuid))
    );

  const entries = {};
  const validation = [];
  const categoryIds = new Set(categories.map(c => c.id));

  for (const f of exported) {
    const { uuid, feat, stored, item } = f;
    const record = recordOf.get(uuid);
    const investment = investmentOf(feat, rule);
    entries[uuid] = {
      // Every field the registry stores, with its meaning unchanged.
      ...feat,
      name: item?.name ?? null,
      descriptionText: item?.descriptionText ?? '',
      ...(item?.missing ? { missingItem: true } : {}),
      registered: Boolean(stored),
      categoryLabel: categoryLabel(feat.category),
      typeLabels: (feat.types ?? []).map(t => labels.types?.[t] ?? t),
      dates: {
        published: isoDate(feat.filedAt),
        announced: isoDate(feat.curatedAt),
        lastChanged: isoDate(feat.updatedAt)
      },
      visibility: record.visibility,
      requirements: {
        ...feat.requirements,
        featuresResolved: (feat.requirements?.features ?? []).map(resolveRef),
        effectiveInvestment: investment.rows,
        investmentSource: investment.source
      },
      requiredBy: [...(requiredBy.get(uuid) ?? [])].map(by =>
        withheld(by) ? { uuid: by, withheld: true } : { uuid: by, name: nameOf(by) }
      )
    };
    validation.push(
      ...validateFeat(f, { byUuid, refNames, categoryIds, published: record.visibility.published })
    );
  }

  const validationCounts = {};
  for (const v of validation) validationCounts[v.code] = (validationCounts[v.code] ?? 0) + 1;

  // A Category or Type the GM chose to keep out (the taxonomy box) is left out of the
  // taxonomy lists too: its existence is part of what was withheld.
  const keepEntry = entry => !(selection.include?.taxonomy === false && entry?.hidden);
  const shownCategories = categories.filter(keepEntry);
  const shownTypes = types.filter(keepEntry);

  return {
    module: moduleId,
    version: moduleVersion,
    format: REVIEW_FORMAT,
    formatVersion: REVIEW_FORMAT_VERSION,
    exportedAt: new Date(exportedAt).toISOString(),
    reviewerNote: String(reviewerNote ?? '').trim(),
    selection: {
      include: { ...blankSelection().include, ...(selection.include ?? {}) },
      categories: selection.categories ?? 'all',
      types: selection.types ?? 'all',
      levels: {
        min: Number.parseInt(selection.levelMin, 10) || null,
        max: Number.parseInt(selection.levelMax, 10) || null
      },
      exported: exported.length,
      total: feats.length,
      partial: exported.length < feats.length
    },
    context: buildContext({ categories: shownCategories, types: shownTypes, labels }),
    schemaNotes: buildSchemaNotes({ rule, formula }),
    validation,
    validationCounts,
    registry: { sources: registry.sources ?? [], feats: entries },
    categories: shownCategories,
    types: shownTypes,
    pointFormula: formula
  };
}

/* ── Validation ────────────────────────────────────────────────────────────── */

/** Atom prefixes the evaluator recognises, without their colon. */
const KNOWN_PREFIXES = ATOMS.filter(a => a.endsWith(':')).map(a => a.slice(0, -1));
const BARE_ATOMS = ATOMS.filter(a => !a.endsWith(':'));
const THRESHOLD_ATOMS = ['traitAtLeast', 'resourceAtLeast', 'categoryAtLeast'];
const LEVEL_ATOMS = ['tierAtLeast', 'levelAtLeast'];

function badNumber(value) {
  return value === undefined || value === null || String(value).trim() === '' || !Number.isFinite(Number(value));
}

/** The atoms of an expression, split exactly as evaluateExpression splits them. */
export function expressionAtoms(expression) {
  if (!expression || !String(expression).trim()) return [];
  return String(expression)
    .split(/ OR /i)
    .flatMap(branch => branch.split(/ AND /i))
    .map(a => a.trim())
    .filter(Boolean);
}

/**
 * Every problem the module can detect on one Feat. Reports only — nothing is changed.
 * Each issue is `{ uuid, name, issue, code }`; `code` is the machine key the counts use.
 *
 * @param {{uuid: string, feat: object, stored: object|null, item: object}} f
 * @param {{byUuid: Map, refNames: object, categoryIds: Set<string>, published: boolean}} ctx
 * @returns {Array<{uuid: string, name: string, issue: string, code: string}>}
 */
export function validateFeat(f, { byUuid = new Map(), refNames = {}, categoryIds = new Set(), published } = {}) {
  const { uuid, feat, stored, item } = f;
  const name = item?.name ?? uuid;
  const out = [];
  const say = (code, issue) => out.push({ uuid, name, issue, code });
  const reqs = feat.requirements ?? {};

  if (item?.missing) {
    say('missingItem', 'The UUID no longer resolves to an item, so the Feat has no name or text. Prune it or restore the item.');
  } else if (!String(feat.summary ?? '').trim() && !String(item?.descriptionText ?? '').trim()) {
    say('placeholder', 'Both the summary and the description are empty: a placeholder with no rules text.');
  }

  if (!(published ?? isPublished(feat))) {
    say(
      'unpublished',
      stored
        ? 'Not published (filedAt is 0): players cannot see it until the GM files it on the Curation tab.'
        : 'Never curated: the Feature sits in a registered pack with no registry entry, so it is unpublished.'
    );
  }
  if (stored && stored.filedAt === undefined && stored.category) {
    say('legacyPublication', 'No filedAt stamp: read as published from its Category (an entry from before v1.7.0). A GM loading the world adds the stamp.');
  }

  // requirements.features
  const refs = reqs.features ?? [];
  for (const ref of refs) {
    const target = byUuid.get(ref);
    if ((looksLikeUuid(ref) && !target && !refNames[ref]) || target?.item?.missing) {
      say('unresolvedFeatureRef', `requirements.features entry "${ref}" is a UUID that resolves to nothing, so no character can ever meet it through this entry.`);
    }
  }
  if (refs.length && refs.every(ref => byUuid.has(ref)) && refs.every(ref => !isPublished(byUuid.get(ref).feat))) {
    say(
      'unreachablePrerequisite',
      'Every Feat its requirements.features lists is unpublished, so no player can acquire any of them and this Feat can never be met (short of a GM grant).'
    );
  }

  // expression
  const atoms = expressionAtoms(reqs.expression);
  for (const atom of atoms) {
    if (BARE_ATOMS.includes(atom)) continue;
    const colon = atom.indexOf(':');
    const prefix = colon < 0 ? atom : atom.slice(0, colon);
    const value = colon < 0 ? '' : atom.slice(colon + 1).trim();
    const [first, second] = value.split(':').map(s => s?.trim());

    if (colon < 0 || !KNOWN_PREFIXES.includes(prefix)) {
      const near = [...KNOWN_PREFIXES, ...BARE_ATOMS].find(p => p.toLowerCase() === prefix.toLowerCase());
      const why = near
        ? `atom prefixes are case-sensitive; write "${near}${near === 'hasSpellcasting' ? '' : ':'}"`
        : /^[(]|[)]$/.test(atom)
          ? 'the grammar has no parentheses'
          : 'it is not an atom the evaluator recognises';
      say('unknownAtom', `Expression atom "${atom}" always passes, silently: ${why}.`);
      continue;
    }

    if (prefix === 'traitAtLeast') {
      const trait = String(first ?? '').toLowerCase();
      if (!TRAITS.includes(trait)) {
        say('unknownTrait', `Expression atom "${atom}" names no Daggerheart trait (${TRAITS.join(', ')}), so it can never be met.`);
      } else if (reqs.traits?.[trait] !== null && reqs.traits?.[trait] !== undefined && reqs.traits?.[trait] !== '') {
        say(
          'traitInBoth',
          `${trait} is required both in traits (${reqs.traits[trait]}) and in the expression ("${atom}"). Every clause is ANDed, so the traits minimum always applies; an OR in the expression cannot relax it.`
        );
      }
    }
    if (prefix === 'resourceAtLeast' && !(first in RESOURCE_REQS)) {
      const near = Object.keys(RESOURCE_REQS).find(k => k.toLowerCase() === String(first ?? '').toLowerCase());
      say(
        'unknownResource',
        `Expression atom "${atom}" names no resource${near ? ` (keys are case-sensitive; write "${near}")` : ` (${Object.keys(RESOURCE_REQS).join(', ')})`}, so it can never be met.`
      );
    }
    if (prefix === 'categoryAtLeast' && !categoryIds.has(first)) {
      const near = [...categoryIds].find(id => id.toLowerCase() === String(first ?? '').toLowerCase());
      say(
        'unknownCategory',
        `Expression atom "${atom}" names no Category id${near ? ` (ids are case-sensitive; write "${near}")` : ''}, so the count is always 0.`
      );
    }
    if (THRESHOLD_ATOMS.includes(prefix) && badNumber(second)) {
      say('badThreshold', `Expression atom "${atom}" has no numeric threshold, so it ${String(second ?? '').trim() === '' && second !== undefined ? 'always passes' : 'can never be met'}.`);
    }
    if (LEVEL_ATOMS.includes(prefix) && badNumber(value)) {
      say('badThreshold', `Expression atom "${atom}" has no numeric threshold, so it ${value === '' ? 'always passes' : 'can never be met'}.`);
    }
  }

  // categoryInvestment, read off the STORED rows: normalizing fills a missing join in.
  const rows = Array.isArray(stored?.requirements?.categoryInvestment) ? stored.requirements.categoryInvestment : [];
  rows.forEach((row, i) => {
    const n = i + 1;
    if (!row?.category || !Number(row.count)) {
      say('investmentRowDropped', `categoryInvestment row ${n} has ${row?.category ? 'a count of 0' : 'no Category'}, so the evaluator ignores it.`);
      return;
    }
    if (!categoryIds.has(row.category)) {
      say('unknownCategory', `categoryInvestment row ${n} names Category id "${row.category}", which the taxonomy does not have, so its count is always 0.`);
    }
    if (i > 0 && row.join !== 'and' && row.join !== 'or') {
      say('investmentJoin', `categoryInvestment row ${n} has no valid join (${JSON.stringify(row.join ?? null)}); it is read as AND.`);
    }
  });

  return out;
}

/* ── schemaNotes ───────────────────────────────────────────────────────────── */

/** What each atom tests. Keyed by the atom as ATOMS lists it. */
const ATOM_NOTES = {
  'hasFeature:': 'hasFeature:<text> — the character has a Feature whose name CONTAINS <text> (case-insensitive substring).',
  'hasDomain:': 'hasDomain:<name> — the character has that Domain (case-insensitive exact name).',
  hasSpellcasting: 'hasSpellcasting — the character has a spellcasting trait (from a subclass). Takes no value.',
  'traitAtLeast:': 'traitAtLeast:<trait>:<n> — the trait is at least n. Trait name case-insensitive: agility, strength, finesse, instinct, presence, knowledge.',
  'resourceAtLeast:': 'resourceAtLeast:<key>:<n> — the resource MAXIMUM (capacity) is at least n. Keys case-sensitive: hitPoints, stress, hope, evasion.',
  'categoryAtLeast:': 'categoryAtLeast:<categoryId>:<n> — the character holds at least n Feats in that Category. The id is case-sensitive (the id, not the label).',
  'tierAtLeast:': 'tierAtLeast:<n> — the character tier is at least n.',
  'levelAtLeast:': 'levelAtLeast:<n> — the character level is at least n.',
  'classIs:': 'classIs:<name> — main class or multiclass is <name>, matched as the classes field matches.',
  'subclassIs:': 'subclassIs:<name> — subclass or multiclass subclass is <name>, matched as the subclasses field matches.',
  'communityIs:': 'communityIs:<name> — the character community (case-insensitive exact name).',
  'ancestryIs:': 'ancestryIs:<name> — the character ancestry (case-insensitive exact name).'
};

/**
 * How every field is evaluated, as the code does it — with this world's curve and
 * formula filled in. The curve is a PARAMETER, never the seeded default: a GM edits it on
 * the Automation tab, and the file must state the curve the derived rows were built from.
 *
 * @param {{rule: object|null, formula: string}} args
 * @returns {object}
 */
export function buildSchemaNotes({ rule = null, formula = '' } = {}) {
  const table = Object.fromEntries(
    Object.entries(rule?.table ?? {})
      .map(([level, count]) => [String(level), Number(count) || 0])
      .sort(([a], [b]) => Number(a) - Number(b))
  );
  return {
    about:
      'How the module evaluates each field, read from its code. Field names alone are not a reliable guide; these notes are. Values marked as world values come from the world this file was exported from.',
    requirementCombination:
      'Every clause a Feat states is ANDed: level, classes, subclasses, resources, traits, features, expression and categoryInvestment (the effective chain, see below). A clause left blank (null, empty list, empty string) is not checked. narrative entries are shown and never checked.',
    level: "The Feat's own level is a hard requirement: character level >= level.",
    cost: 'Every Feat costs exactly 1 Feat Point. There is no per-Feat cost field. A GM may grant a Feat for free; a player cannot.',
    features:
      'requirements.features: ANY ONE entry is enough (OR). Each entry is either a UUID — met when the character has acquired that Feat — or a plain name — met when the character has any Feature item of that exact name (case-insensitive, surrounding spaces ignored). Every entry is tried both ways. featuresResolved shows what each entry points at: kind feat (a Feat by UUID), featByName (a Feat answering to the name), feature (a non-Feat document), name (a name no exported Feat answers to; usually a class Feature), unresolved (a UUID that resolves to nothing). { uuid, withheld: true } is a Feat the exporting GM chose to keep out of this file.',
    classes:
      'requirements.classes / subclasses: any one entry is enough. Matched against the main class and the multiclass (subclass and multiclass subclass), case-insensitive. The character item name is also split at "(", ")" and "/" and each piece tried, so a class renamed "Warlock (Dread)" still answers "Warlock". Never split at spaces, and one-way: requiring "Warlock (Dread)" is not met by a plain "Warlock".',
    resources:
      'requirements.resources: minimum MAXIMUM values (capacity), never the current value — hitPoints, stress, hope (their max) and evasion. Each one set must be met.',
    traits:
      'requirements.traits: minimum trait values. Each one set must be met (AND). An OR between traits can only be written in expression.',
    narrative:
      'requirements.narrative: conditions stated in prose. Shown to the player and NEVER evaluated — they never block acquisition. The player and GM settle them at the table.',
    categoryInvestment: {
      meaning:
        'A count of Feats the character already holds in a Category: acquired Feats, GM grants included. Not Feat Points and not a sum of Levels.',
      chain:
        'Rows evaluate left to right as an OR of AND groups: AND binds tighter than OR. join is the connector to the PREVIOUS row, so the first row never has one (a stored value there is ignored). A later row with a missing or unrecognised join reads as AND. A row with no category or a count of 0 is ignored.',
      versusDefault:
        'Authored rows REPLACE the default Investment requirement (investmentCurve); they never add to it. A Feat with any authored row opts out of the curve. One exception: a single authored row in the Feat\'s own Category equal to the curve\'s value is treated as the curve applied by hand — the module deletes that row and the curve keeps governing the Feat.',
      effective:
        'requirements.effectiveInvestment is the chain players actually face, and investmentSource says where it came from: derived (the curve, never stored on the Feat), authored (the GM\'s rows), exempt (autoExempt, curve on, no authored rows: nothing), none (no requirement: curve off, or the curve does not apply to this Feat — see investmentCurve.appliesTo — or it asks 0 at this Level).'
    },
    expression: {
      combination: 'The expression is ONE clause, ANDed with every other clause. Inside it, OR and AND combine atoms.',
      grammar:
        'The text is split on " OR ", then each part on " AND ". The operators are case-insensitive but need a space on both sides. AND binds tighter than OR. There are no parentheses, no NOT and no other operators.',
      caseSensitivity:
        'Atom prefixes are case-sensitive (traitAtLeast, not TraitAtLeast). Trait names are case-insensitive (traitAtLeast:Instinct:1 works). resourceAtLeast keys and categoryAtLeast ids are case-sensitive. Name atoms are case-insensitive; hasFeature is a substring match.',
      unrecognised:
        'An atom the evaluator does not recognise PASSES, silently, so a typo never locks a Feat away. validation reports these.',
      atoms: ATOMS.map(atom => ATOM_NOTES[atom] ?? `${atom} — see scripts/logic/requirements.mjs`)
    },
    autoExempt:
      'Opts the Feat out of every Rule Automation rule. There is one today: the default Investment requirement by Level (investmentCurve). It has no other effect.',
    standalone:
      'The Feat was registered by dropping a single Feature in, not found in a registered compendium pack (registry.sources). Its registry entry IS its registration, so resetting it keeps it registered. No effect on players.',
    hidden:
      'A GM secret: the Feat is withheld from players absolutely until the GM unticks it. Nothing a character does reveals it. A character who already owns it keeps it.',
    hiddenTaxonomy:
      'A Category or Type with hidden: true withholds every Feat filed under it (a Feat with ANY hidden Type is withheld). With reveal: true as well, its Feats are Secret Feats: shown to a character once they meet the Feat\'s prerequisites — its features, classes and subclasses clauses only, never Level, traits, resources, investment, expression or narrative. A Secret Feat with none of those clauses never reveals.',
    untracked:
      'On a Category: the Category is a bucket with no level ladder. The curve derives nothing for its Feats and the GM statistics raise no coverage or Level-ceiling warnings for it. General is always untracked. Authored investment rows on its Feats are still evaluated.',
    publication:
      'filedAt > 0 means published; 0 means never published and invisible to players. curatedAt is when the Feat was announced (drives the NEW chip). updatedAt is its last mechanically relevant change after publication — Level or requirements, or a manual mark (drives UPDATED); updateNote is the GM\'s note to owners about that change. All are Unix milliseconds; dates gives them as ISO 8601 UTC, null for never.',
    taxonomyDescription:
      'The top-level categories array mirrors the stored setting, and its entries carry a description key. Nothing edits or reads it, so it is always empty: ignore it. Types have no such key.',
    visibility:
      'visibility.state is the strictest withhold: unpublished > hidden > withheld (a hidden Category or Type not in reveal mode) > secret (every hidden entry on it is in reveal mode) > visible. Characters who own a Feat always keep seeing it.',
    investmentCurve: {
      source: 'World value: the Rule Automation curve as the GM set it on the registry\'s Automation tab (unsaved edits included). Not the module\'s seeded default.',
      enabled: rule?.enabled === true,
      table,
      meaning:
        'Feats a character must already hold IN THE SAME CATEGORY before a Feat of that Level in that Category can be taken. A Feat above the highest Level listed uses the top value.',
      appliesTo:
        'Only while enabled, and only to a Feat with a Category that is not General and not untracked, that is not autoExempt, that has no authored investment rows (see categoryInvestment.versusDefault), and whose Level asks more than 0.',
      untrackedCategories: Array.isArray(rule?.exempt) ? [...rule.exempt] : []
    },
    pointFormula: {
      formula: String(formula ?? ''),
      meaning:
        'World value. A Foundry roll formula evaluated against the character (@level, @tier and @prof are available). Its result plus the GM\'s per-character adjustment is the character\'s TOTAL Feat Points. Spent = Feats acquired minus free GM grants; remaining = total - spent.'
    }
  };
}

/* ── context ───────────────────────────────────────────────────────────────── */

/**
 * How Feats work at the table, for a reader who has never seen the module — plus the
 * world's own taxonomy: each entry's label and flags. Generic prose only: the world's
 * content enters through the taxonomy entries and nowhere else.
 *
 * No `description`. A Category stores that key (seeded and written blank since v1.1.0),
 * but nothing edits it and nothing reads it, so it is blank in every world; carrying it
 * here told the reviewer to look for design intent that cannot exist.
 *
 * @param {{categories: Array<object>, types: Array<object>, labels: object}} args
 * @returns {object}
 */
export function buildContext({ categories = [], types = [], labels = { categories: {}, types: {} } } = {}) {
  const untracked = new Set(untrackedCategoryIds(categories));
  const entry = (e, label) => ({
    id: e.id,
    label,
    hidden: e.hidden === true,
    reveal: e.hidden === true && e.reveal === true
  });
  return {
    purpose:
      'A self-contained export of a Daggerheart Hero Feats catalog for a design review. Everything needed to read each Feat is in this file; nothing has to be looked up in Foundry.',
    feats:
      'A Feat is a Daggerheart Feature item the GM has made purchasable outside the class and Domain progression. Characters earn Feat Points (pointFormula) and spend 1 per Feat from a catalog. A Feat has a Level (a hard minimum character level), one Category, any number of Types, and requirements. Once taken, the Feat works like any other Feature on the character sheet.',
    categories:
      'A Category is the Feat\'s filing place and usually a progression ladder: with Rule Automation on, higher-Level Feats in a tracked Category require already holding a number of Feats in that same Category (schemaNotes.investmentCurve), so players climb a ladder by investing in it. An untracked Category, and General always, is a bucket with no ladder.',
    types: 'Types are cross-cutting tags (what kind of play a Feat serves). They gate nothing: they only filter the catalog and, when hidden, withhold Feats.',
    discovery:
      'Players see only published Feats that nothing withholds. hidden withholds a Feat outright; a hidden Category or Type withholds its Feats, and in reveal mode turns them into Secret Feats that appear once a character meets their prerequisites. The catalog marks recently published Feats NEW and recently changed ones UPDATED.',
    narrative:
      'requirements.narrative are conditions the GM states in prose. The module shows them to the player and never checks them.',
    leftOut:
      'Deliberately not in this file: how the Feature is built in Foundry (actions, resources, active effects, GM notes), the description\'s raw HTML (descriptionText carries it as text) and acquisition statistics. The review judges the Feat as written, not its Foundry implementation.',
    taxonomy: {
      categories: categories.map(c => ({
        ...entry(c, labels.categories?.[c.id] ?? c.id),
        untracked: untracked.has(c.id)
      })),
      types: types.map(t => entry(t, labels.types?.[t.id] ?? t.id))
    }
  };
}
