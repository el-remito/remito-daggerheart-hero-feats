/**
 * plain-text.mjs
 * A Feature's stored description (HTML with Foundry and Daggerheart enricher syntax) as
 * clean, readable plain text — for the review export, whose reader is an agent working
 * from one JSON file with no Foundry to render anything.
 *
 * Pure: a string in, a string out. No DOM, so node can exercise it directly; the price is
 * that this is a tag-level reading of HTML rather than a parse, which is enough for what a
 * Feature description holds (paragraphs, lists, emphasis, the odd table) and is the same
 * trade stripHtml in data/registry.mjs already makes.
 *
 * It is NOT the catalog's rendering. The catalog enriches through Foundry for a live
 * player; this flattens for a reader who will never click anything, so every link becomes
 * the words it shows and every roll the formula it rolls.
 */

/** Named entities worth decoding by name. Anything numeric is decoded by number. */
const ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  times: '×',
  minus: '−',
  bull: '•',
  middot: '·',
  deg: '°',
  frac12: '½',
  frac14: '¼',
  frac34: '¾'
};

/** Daggerheart's own enrichers, by the word a reader needs when no label was written. */
const DH_ENRICHERS = {
  Damage: 'Damage',
  Effect: 'Effect',
  Template: 'Template',
  Resolve: 'Resolve'
};

/**
 * `key:value|key:value` (Daggerheart's inline parameter syntax) as "value key, …" words.
 * @param {string} params
 * @returns {string}
 */
function readableParams(params) {
  return String(params ?? '')
    .split('|')
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const colon = part.indexOf(':');
      return colon < 0 ? part : `${part.slice(0, colon).trim()} ${part.slice(colon + 1).trim()}`;
    })
    .join(', ');
}

/** An inline roll's formula without its `# flavor` text. */
function formulaOf(text) {
  return String(text ?? '')
    .replace(/#.*$/, '')
    .trim();
}

/**
 * Every document a description links to WITHOUT a label of its own, so the caller can
 * resolve their names before converting. A labelled link needs nothing: its label is
 * what a reader sees.
 *
 * @param {string} html
 * @returns {string[]}  uuids, de-duplicated
 */
export function unlabelledLinks(html) {
  const found = new Set();
  const re = /@(UUID|Compendium|Embed)\[([^\]]+)\](\{[^}]*\})?/g;
  let match;
  while ((match = re.exec(String(html ?? '')))) {
    if (match[3]) continue;
    const target = match[2].split(/\s/)[0];
    found.add(match[1] === 'Compendium' ? `Compendium.${target}` : target);
  }
  return [...found];
}

/**
 * The description as text: paragraphs separated by a blank line, list items on their own
 * line led by "- ", every enricher reduced to the words it displays.
 *
 * @param {string} html
 * @param {object} [options]
 * @param {Object<string, string>} [options.names]  uuid → document name, for links that
 *   carry no label (see unlabelledLinks); a link that is not in here prints its uuid
 * @param {string} [options.selfName]  the Feature's own name, which `@Lookup[@name]` shows
 * @returns {string}
 */
export function htmlToText(html, { names = {}, selfName = '' } = {}) {
  if (!html) return '';
  let text = String(html);

  // GM secrets first, while their boundaries are still tags. Kept, because the export
  // is a GM's file and a secret is part of what the Feat says; marked, because a player
  // never sees it.
  text = text.replace(
    /<section\b[^>]*\bclass\s*=\s*["'][^"']*\bsecret\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/gi,
    (_m, inner) => `<p>[GM secret: ${htmlToText(inner, { names, selfName }).replace(/\s*\n\s*/g, ' ')}]</p>`
  );

  // Daggerheart's rolls before core's, because `[[/dr …]]` would otherwise read as an
  // inline roll with the formula "dr …".
  text = text.replace(/\[\[\/(dr|fr)\s?(.*?)\]\](?:\{([^}]*)\})?/g, (_m, kind, params, label) => {
    if (label?.trim()) return label.trim();
    const word = kind === 'dr' ? 'Duality Roll' : 'Fate Roll';
    const detail = readableParams(params);
    return detail ? `${word} (${detail})` : word;
  });

  // Core inline rolls — `[[/r 1d6]]`, `[[/roll …]]`, the other roll modes, and the
  // deferred `[[1d6]]` — become their formula, labelled or not: the formula is the rule.
  // One level of nested brackets is allowed so `1d6[fire]` survives.
  text = text.replace(
    /\[\[(?:\/(?:r|roll|gmr|gmroll|br|broll|blindroll|sr|selfroll|pr|publicroll)\s+)?((?:[^[\]]|\[[^[\]]*\])*?)\]\](?:\{([^}]*)\})?/g,
    (_m, formula) => formulaOf(formula)
  );

  // Document links: the label a reader sees, else the linked document's name.
  text = text.replace(/@(UUID|Compendium|Embed)\[([^\]]+)\](?:\{([^}]*)\})?/g, (_m, kind, target, label) => {
    if (label?.trim()) return label.trim();
    const id = target.split(/\s/)[0];
    const key = kind === 'Compendium' ? `Compendium.${id}` : id;
    return names[key] ?? names[id] ?? id;
  });

  // `@Lookup[@name]` is how the SRD writes a Feature's own name into its text.
  text = text.replace(/@Lookup\[([^[\]]*)\](?:\{([^}]*)\})?/g, (_m, path, label) => {
    if (label?.trim()) return label.trim();
    const key = String(path).trim();
    if (key === '@name' && selfName) return selfName;
    return key;
  });

  text = text.replace(/@(Damage|Effect|Template|Resolve)\[([^[\]]*)\](?:\{([^}]*)\})?/g, (_m, kind, params, label) => {
    if (label?.trim()) return label.trim();
    const detail = readableParams(params);
    return detail ? `${DH_ENRICHERS[kind]} (${detail})` : DH_ENRICHERS[kind];
  });
  text = text.replace(/@EmbedTable\[([^[\]]*)\]/g, (_m, target) => names[target.trim()] ?? 'table');

  // Structure. A list item opens its own line; a block element closes with a paragraph
  // break; a line break is a line break. The list's own close ends the list.
  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '')
    .replace(/<\/(ul|ol)>/gi, '\n\n')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|blockquote|section|table|dl|dd|dt|figure|pre)>/gi, '\n\n')
    .replace(/<[^>]*>/g, '');

  text = decodeEntities(text);

  return text
    .split('\n')
    .map(line => line.replace(/[ \t\f\v ]+/g, ' ').replace(/ \|\s*$/, '').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** HTML entities, by name for the common ones and by number for every other. */
function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}
