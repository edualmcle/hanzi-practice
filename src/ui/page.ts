import { button, h, show } from './dom';
export const page = (title: string, back: () => void, ...body: (Node | null)[]) =>
  show(h('main', { class: 'page' }, h('header', { class: 'top' }, button('Back', back, 'quiet small')), h('h1', {}, title), ...body));
