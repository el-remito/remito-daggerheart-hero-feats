/**
 * display/row-parking.mjs
 * Parks the rows of a long Feat list that are far from view (v1.12.1, issue #2).
 *
 * Every row the browser has laid out costs something on EVERY frame, on screen or off it,
 * and the cost is paid again whenever anything on the page moves: a scroll, or any animation
 * anywhere (the pulsing My Feats tab, or whatever the host page animates). On ~180 Feats at
 * 75 Hz, once the whole list had been scrolled through, the registry's Feats tab ran at
 * ~44 fps and the catalog at ~54. Only `display: none` gives that layout back:
 *   - content-visibility: auto skips drawing an off-screen row but KEEPS its layout, so it
 *     helped only until the list had been scrolled once (it shipped in no release);
 *   - display:none on a closed <details>'s hidden part, and plain <div>s in place of
 *     <details>, barely moved it;
 *   - taking the rows far from view out of rendering brought the tab back to 72-75 fps.
 *
 * So a row more than half the list's height above or below the visible part is PARKED:
 * the `is-parked` class sets its children to display:none, and `--rdhf-parked-size` keeps
 * the row exactly as tall as it was, so the scrollbar and every other row stay put. It is
 * unparked as it comes back toward view. The DOM itself is untouched: open state, field
 * values and data-* attributes all survive, so filtering, repainting and the open-row
 * capture work on a parked row exactly as on any other.
 *
 * Three rules keep it honest:
 *   - A row with no box (a hidden catalog tab, a filtered-out row, a minimized window) is
 *     never parked: there is nothing to give back, and its zero height must not become its
 *     parked height.
 *   - A row holding focus is never parked, or display:none would blur the field being typed in.
 *   - A row changing size re-asks the question. An IntersectionObserver only reports
 *     CROSSINGS, so a row unhidden by a filter far from view would otherwise stay laid out
 *     for good; the ResizeObserver re-observes it, which makes the IntersectionObserver
 *     report its current state afresh.
 *
 * Every row is laid out at its real size on the window's first frame, before any is parked,
 * so a scroll restored in _onRender lands exactly where it was; the cost of that frame is
 * what every render cost before v1.12.1.
 *
 * A leaf: it imports nothing. The browser's own Find (Ctrl+F) does not see a parked row; the
 * windows' search boxes filter on data-* attributes and are unaffected.
 */

const PARKED_CLASS = 'is-parked';
const PARKED_SIZE = '--rdhf-parked-size';
/** How far beyond the visible part a row stays laid out, as a share of the list's height. */
const MARGIN = '50% 0px';

/**
 * Starts parking the given rows of one scrolling list. Call the returned function to stop
 * — before the rows are replaced by a re-render, and when the window closes.
 * @param {HTMLElement|null} scroller  the element that scrolls, an ancestor of every row
 * @param {HTMLElement[]} rows
 * @returns {() => void}
 */
export function parkDistantRows(scroller, rows) {
  if (!scroller || !rows.length || typeof IntersectionObserver !== 'function') return () => {};

  const intersections = new IntersectionObserver(entries => {
    for (const { target: row, isIntersecting, boundingClientRect } of entries) {
      const parked = row.classList.contains(PARKED_CLASS);
      if (isIntersecting) {
        if (parked) {
          row.classList.remove(PARKED_CLASS);
          row.style.removeProperty(PARKED_SIZE);
        }
        continue;
      }
      if (parked || !boundingClientRect.height) continue;
      if (row.contains(document.activeElement)) continue;
      row.style.setProperty(PARKED_SIZE, `${boundingClientRect.height}px`);
      row.classList.add(PARKED_CLASS);
    }
  }, { root: scroller, rootMargin: MARGIN });

  const sizes = typeof ResizeObserver === 'function'
    ? new ResizeObserver(entries => {
      for (const { target } of entries) {
        intersections.unobserve(target);
        intersections.observe(target);
      }
    })
    : null;

  for (const row of rows) {
    intersections.observe(row);
    sizes?.observe(row);
  }
  return () => {
    intersections.disconnect();
    sizes?.disconnect();
  };
}
