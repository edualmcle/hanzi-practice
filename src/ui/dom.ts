type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

function fill(el: Element, props: Props, kids: Child[]) {
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...(kids.filter((c) => c !== null && c !== undefined && c !== false) as (Node | string)[]));
}
/** Builds an element. Text is always inserted as text, never as markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  fill(el, props, kids);
  return el;
}
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  fill(el, props, kids);
  return el;
}
export const button = (label: string, onclick: () => void, cls = '', props: Props = {}) =>
  h('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, label);

/** A row of mutually exclusive choices. */
export function choice<T extends string | number>(label: string, options: [T, string][], value: T, onchange: (v: T) => void): HTMLElement {
  const box = h('div', { class: 'choice', role: 'group', 'aria-label': label });
  for (const [v, text] of options) {
    box.append(button(text, () => {
      box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btnFor.get(v))));
      onchange(v);
    }, 'seg', { 'aria-pressed': String(v === value) }));
  }
  const btnFor = new Map(options.map(([v], i) => [v, box.children[i]]));
  return box;
}
export function show(...nodes: Node[]) {
  const app = document.getElementById('app')!;
  app.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}
