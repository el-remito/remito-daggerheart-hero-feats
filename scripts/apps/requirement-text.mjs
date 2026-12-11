/**
 * requirement-text.mjs
 * The app layer's one place for turning requirement DESCRIPTORS into display text.
 *
 * logic/requirements.mjs deliberately emits { kind, key, data, met } and never a
 * sentence, so every string that needs a language lives here. Two apps now render the
 * same requirements — the player catalog with met/unmet state, the GM registry's Feats
 * rows without it — and a second copy of this would be a second place for a connector
 * word to go missing. It is a leaf: it imports logic/ and constants only, never another
 * app, so the one-way apps/ -> data/ -> logic/ direction still holds.
 */

import { checkRequirements } from '../logic/requirements.mjs';

/**
 * The keys whose sentence is a PREFIX and a value, so several of them can state the prefix
 * once: "Has A, B, or C" rather than "Has A or Has B or Has C". A Trait, resource, Level or
 * Tier has no prefix to drop, and sharing its number instead would mislead — "Agility,
 * Instinct, or Knowledge 1" leaves open whether the 1 applies to all three.
 */
const SHARED_PREFIX = new Set([
  'RDHF.requirement.feature',
  'RDHF.requirement.class',
  'RDHF.requirement.subclass',
  'RDHF.requirement.atom.domain',
  'RDHF.requirement.atom.community',
  'RDHF.requirement.atom.ancestry',
  'RDHF.requirement.categoryInvestment'
]);

/**
 * "A", "A or B", "A, B, or C". With `compound`, a list of two also takes the comma:
 * one of the two is itself a list, and "Has A or B or Domain: Blade" hides where it ends.
 *
 * @param {string[]} texts
 * @param {'and'|'or'} join
 * @param {boolean} [compound]
 * @returns {string}
 */
function joinList(texts, join, compound = false) {
  if (texts.length < 2) return texts[0] ?? '';
  const key = texts.length > 2 || compound ? 'listSeries' : 'listPair';
  return game.i18n.format(`RDHF.requirement.${key}`, {
    items: texts.slice(0, -1).join(', '),
    join: game.i18n.localize(join === 'or' ? 'RDHF.requirement.joinOr' : 'RDHF.requirement.joinAnd'),
    last: texts.at(-1)
  });
}

/** One Investment in Category row: "3 Alchemy feats". */
function investmentRow(part) {
  return game.i18n.format('RDHF.requirement.investmentRow', {
    category: part.category,
    value: part.count
  });
}

/** An atom's value with its prefix left off, for a key in SHARED_PREFIX. */
function bareValue({ data }) {
  if (data.items) return joinList(data.items, 'or');
  if (data.parts) return joinList(data.parts.map(investmentRow), 'and');
  return data.value;
}

/**
 * Atoms all joined by the SAME connector, as phrases. Atoms of one kind are gathered where
 * the first of them stands — the connector is the same throughout, so moving them cannot
 * change the meaning — and those with a prefix to share become a single phrase.
 *
 * @param {Array<{key: string|null, data: object, raw: string}>} atoms
 * @param {'and'|'or'} join
 * @returns {Array<{text: string, compound: boolean}>}  compound: the phrase is itself a list
 */
function phraseAtoms(atoms, join) {
  const groups = new Map();
  for (const atom of atoms) {
    // An atom the grammar did not recognize is shown as typed and never grouped.
    const kind = atom.key ?? atom;
    if (groups.has(kind)) groups.get(kind).push(atom);
    else groups.set(kind, [atom]);
  }
  return [...groups.values()].flatMap(group => {
    const [{ key }] = group;
    if (group.length > 1 && SHARED_PREFIX.has(key)) {
      const value = joinList(group.map(bareValue), join);
      return [{ text: game.i18n.format(key, { value }), compound: true }];
    }
    return group.map(atom => ({
      text: atom.key ? localizeCheck(atom).label : atom.raw,
      compound: false
    }));
  });
}

/** Phrases as one, joined. The result is a list of its own unless there was only one. */
function joinPhrases(phrases, join) {
  const compound = phrases.some(phrase => phrase.compound);
  return {
    text: joinList(phrases.map(phrase => phrase.text), join, compound),
    compound: compound || phrases.length > 1
  };
}

/**
 * The parsed expression, an OR of ANDs, in words. A branch of one atom is gathered with
 * every other such branch — that is the plain "any of these" a GM most often writes. A
 * branch of several is a phrase of its own and never shares its prefix with another
 * branch: "Has A and B, or Has C" is what keeps the precedence readable.
 *
 * A clause repeated in every branch ("A and Level 5, or B and Level 5") is NOT factored
 * out. One that always applies belongs in the structured fields, which are ANDed already.
 *
 * @param {Array<Array<{key: string|null, data: object, raw: string}>>} branches
 * @returns {string}
 */
function describeBranches(branches) {
  if (branches.length === 1) return joinPhrases(phraseAtoms(branches[0], 'and'), 'and').text;

  const singles = branches.filter(branch => branch.length === 1).flat();
  const pooled = phraseAtoms(singles, 'or');
  const phrases = [];
  let placed = false;
  for (const branch of branches) {
    if (branch.length > 1) phrases.push(joinPhrases(phraseAtoms(branch, 'and'), 'and'));
    else if (!placed) {
      phrases.push(...pooled);
      placed = true;
    }
  }
  return joinPhrases(phrases, 'or').text;
}

/**
 * The Investment chain in words. Rows carry a connector to the PREVIOUS row and AND binds
 * tighter, so an `or` row opens a new group — the reading evaluateInvestment gives it.
 */
function describeInvestment(parts) {
  const groups = [];
  parts.forEach((part, index) => {
    if (!index || part.join === 'or') groups.push([]);
    groups.at(-1).push({ text: investmentRow(part), compound: false });
  });
  return joinPhrases(groups.map(group => joinPhrases(group, 'and')), 'or').text;
}

/**
 * Turns a requirement descriptor into display text.
 *
 * Two descriptor shapes carry a LIST rather than a finished string, and both are joined
 * here because the connector is a word:
 *
 * - `data.items` — the any-of clauses (Features, Classes, Subclasses). These are ORed
 *   by checkRequirements, so a bare comma actively misinforms: "Has Expert: Heavy
 *   Armor, Expert: Light Armor" reads as needing both when either will do.
 * - `data.parts` — the Investment in Category chain, which carries its own per-row
 *   connector because it mixes AND and OR.
 *
 * A third, `data.branches`, is the parsed free-text expression: an OR of ANDs whose
 * atoms are themselves descriptors, so this function recurses one level into them. The
 * recursion terminates because an atom never carries branches of its own.
 *
 * All three go through joinList, so the same requirement reads the same way whichever
 * control the GM typed it into.
 *
 * @param {{kind: string, key: string, data: object, met: boolean}} check
 * @returns {object} the same descriptor with a `label`
 */
export function localizeCheck(check) {
  const data = { ...check.data };
  if (data.traitKey) data.trait = game.i18n.localize(data.traitKey);

  if (Array.isArray(data.items)) data.value = joinList(data.items, 'or');

  // The expression escape hatch. Before this the chip printed the GM's grammar at the
  // player — "traitAtLeast:agility:2 AND hasDomain:Blade" — in the one place a player
  // reads what a Feat will cost them. An atom the grammar did not recognize has no key
  // and is shown as typed, which is the same permissiveness evaluateAtom applies.
  if (Array.isArray(data.branches)) data.value = describeBranches(data.branches);

  if (Array.isArray(data.parts)) data.value = describeInvestment(data.parts);

  return { ...check, label: game.i18n.format(check.key, data) };
}

/**
 * The requirement labels for one feat, with no character to measure them against.
 *
 * This is the GM's read: checkRequirements is given a snapshot holding nothing but the
 * label maps, so every `met` it computes is meaningless and is discarded. Going through
 * the real evaluator anyway — rather than walking feat.requirements by hand — is the
 * point: the GM sees the same clauses, in the same order, worded the same way as the
 * table will, and a future requirement kind shows up here without being added twice.
 *
 * The feat's own Level is dropped. It is a requirement, but the row already carries a
 * Level chip and repeating it in the same line is noise.
 *
 * Returns `{ label, soft }` rather than bare strings. Every `met` here is meaningless and
 * discarded, but `soft` is not a verdict — it says the module cannot reach one — so the
 * GM's line has to be able to mark those clauses the same way the player's does.
 *
 * @param {object} feat  normalized feat record
 * @param {{categoryLabels?: object, featLabels?: object}} labels
 * @returns {Array<{label: string, soft: boolean}>}
 */
export function describeRequirements(feat, { categoryLabels = {}, featLabels = {} } = {}) {
  return checkRequirements(feat, { categoryLabels, featLabels })
    .filter(check => check.kind !== 'level')
    .map(check => ({ label: localizeCheck(check).label, soft: check.soft === true }));
}
