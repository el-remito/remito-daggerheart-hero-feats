/**
 * review-export.mjs
 * The Foundry half of the review export: reads every Feat's item — name and stored
 * description — and the names of the documents its text and requirements point at, and
 * hands logic/review.mjs plain records. Nothing here decides what the file says.
 *
 * Reads, never writes. It takes the registry as a PARAMETER for the reason
 * loadAllSourceFeatures does: the GM app exports its working copy, unsaved edits
 * included, and reading the saved setting would export a different registry from the one
 * on screen.
 */

import { loadPackFeatures, normalizeFeat, resolveQuietly } from './registry.mjs';
import { htmlToText, unlabelledLinks } from '../logic/plain-text.mjs';
import { looksLikeUuid } from '../logic/review.mjs';

/**
 * Every Feat the review can export: each Feature in an enabled source pack (registered or
 * not — an untouched one gets a blank entry) and each registry entry besides, whether or
 * not its item still resolves.
 *
 * The pack index already carries `system.description` (loadPackFeatures asks for it), so
 * a pack-sourced Feat costs no document load. Standalone Features and link targets are
 * resolved one by one, in parallel.
 *
 * @param {object} registry  the registry working copy ({ sources, feats })
 * @returns {Promise<{feats: Array<{uuid: string, feat: object, stored: object|null,
 *   item: {name: string|null, descriptionText: string, missing: boolean}}>,
 *   refNames: Object<string, string>}>}
 */
export async function gatherReviewFeats(registry) {
  const raw = new Map(); // uuid -> { name, html, missing }

  for (const source of registry?.sources ?? []) {
    if (source.enabled === false) continue;
    for (const [uuid, entry] of await loadPackFeatures(source.packId)) {
      raw.set(uuid, { name: entry.name ?? null, html: entry.system?.description ?? '', missing: false });
    }
  }

  const standalone = Object.keys(registry?.feats ?? {}).filter(uuid => !raw.has(uuid));
  const docs = await Promise.all(standalone.map(uuid => resolveQuietly(uuid)));
  standalone.forEach((uuid, i) => {
    const doc = docs[i];
    raw.set(
      uuid,
      doc
        ? { name: doc.name ?? null, html: doc.system?.description ?? '', missing: false }
        : { name: null, html: '', missing: true }
    );
  });

  // Names for what the text and the requirements point at, when that is not itself a
  // Feat. A labelled link needs nothing — its label is what a reader sees.
  const wanted = new Set();
  for (const { html } of raw.values()) {
    for (const uuid of unlabelledLinks(html)) if (!raw.has(uuid)) wanted.add(uuid);
  }
  for (const stored of Object.values(registry?.feats ?? {})) {
    for (const ref of stored?.requirements?.features ?? []) {
      if (looksLikeUuid(ref) && !raw.has(ref)) wanted.add(ref);
    }
  }
  const targets = [...wanted];
  const resolved = await Promise.all(targets.map(uuid => resolveQuietly(uuid)));
  const refNames = {};
  targets.forEach((uuid, i) => {
    if (resolved[i]?.name) refNames[uuid] = resolved[i].name;
  });

  const names = { ...refNames };
  for (const [uuid, item] of raw) if (item.name) names[uuid] = item.name;

  const feats = [...raw].map(([uuid, item]) => {
    const stored = registry?.feats?.[uuid] ?? null;
    return {
      uuid,
      feat: normalizeFeat(uuid, stored),
      stored,
      item: {
        name: item.name,
        descriptionText: htmlToText(item.html, { names, selfName: item.name ?? '' }),
        missing: item.missing
      }
    };
  });

  return { feats, refNames };
}
