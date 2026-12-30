import type { Focus } from './focus.ts';
import { el, setText } from './studio.ts';

/**
 * The panel of pictures to pick from: a row of parts, a grid of items and a button under them. The
 * voting screen uses it without the parts and the button.
 */

export interface PickerView {
  /** The row of parts, which only shows with two or more. `icon` is HTML. */
  tabs: { name: string; icon: string; dressed: boolean }[];
  /** Which tab is showing. */
  tab: number;
  title: string;
  items: { picture: string; name: string; on: boolean; off?: boolean; tag?: string }[];
  button: { text: string; ready: boolean } | null;
  focus: Focus;
}

export interface PickerPresses {
  tab(i: number): void;
  item(i: number): void;
  button(): void;
}

export function createPicker(wrap: HTMLElement, presses: PickerPresses) {
  const panel = el('kc-panel', wrap);
  const tabRow = el('kc-parts', panel);
  const title = el('kc-part-title', panel);
  const grid = el('kc-items', panel);
  const button = el('kc-done', panel, 'button');
  button.type = 'button';
  button.addEventListener('click', () => presses.button());

  const cells: { cell: HTMLButtonElement; picture: HTMLImageElement; tag: HTMLElement }[] = [];
  let tabsFor = '';
  let page = '';

  /** Makes the buttons there aren't enough of, and hides the ones that aren't needed. */
  function haveCells(count: number) {
    while (cells.length < count) {
      const i = cells.length;
      const cell = el('kc-item', grid, 'button');
      cell.type = 'button';
      const picture = el('', cell, 'img');
      picture.alt = '';
      picture.draggable = false;
      cell.addEventListener('click', () => presses.item(i));
      cells.push({ cell, picture, tag: el('kc-item-tag', cell, 'span') });
    }
    cells.forEach(({ cell }, i) => { cell.hidden = i >= count; });
  }

  return {
    panel,
    /** How many items are in each row, which goes by the screen's shape. */
    columns() {
      const tops = cells.filter(({ cell }) => !cell.hidden).map(({ cell }) => cell.offsetTop);
      return Math.max(1, tops.filter((y) => y === tops[0]).length);
    },
    show({ tabs, tab, title: words, items, button: under, focus }: PickerView) {
      const key = tabs.map((t) => t.name).join();
      if (tabsFor !== key) {
        tabsFor = key;
        tabRow.replaceChildren(...tabs.map(({ name, icon }, i) => {
          const node = el('kc-part', tabRow, 'button');
          node.type = 'button';
          node.title = name;
          node.setAttribute('aria-label', name);
          node.innerHTML = icon;
          node.addEventListener('click', () => presses.tab(i));
          return node;
        }));
      }
      tabRow.hidden = tabs.length < 2;
      [...tabRow.children].forEach((node, i) => {
        node.classList.toggle('is-on', i === tab);
        node.classList.toggle('is-dressed', tabs[i]!.dressed);
        node.classList.toggle('is-focus', focus.row === 'parts' && i === tab);
      });
      setText(title, words);

      haveCells(items.length);
      items.forEach(({ picture: url, name, on, off = false, tag = '' }, i) => {
        const { cell, picture, tag: corner } = cells[i]!;
        if (picture.src !== url) picture.src = url;
        cell.title = name;
        cell.setAttribute('aria-label', name);
        cell.classList.toggle('is-on', on);
        cell.setAttribute('aria-pressed', String(on));
        cell.classList.toggle('is-off', off);
        cell.setAttribute('aria-disabled', String(off));
        cell.classList.toggle('is-focus', focus.row === 'items' && i === focus.item);
        corner.hidden = !tag;
        setText(corner, tag);
      });

      // A closet too big for the panel scrolls: back to the top for a new part, and along with the ring.
      if (page !== `${key} ${tab}`) {
        page = `${key} ${tab}`;
        grid.scrollTop = 0;
      }
      const at = cells[focus.item]?.cell;
      if (at && focus.row === 'items' && wrap.classList.contains('is-keys')) {
        const y = at.offsetTop - grid.offsetTop;
        grid.scrollTop = Math.min(y - 6, Math.max(grid.scrollTop, y + at.offsetHeight + 6 - grid.clientHeight));
      }

      button.hidden = !under;
      if (!under) return;
      button.disabled = !under.ready;
      button.classList.toggle('is-focus', focus.row === 'done');
      setText(button, under.text);
    },
  };
}
