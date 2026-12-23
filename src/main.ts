import './style.css';
import { loadCore } from './data';
import { whenVoicesLoad } from './speech';
import { loadState } from './store';
import { button, h, show } from './ui/dom';
import { home, offerUpdate } from './ui/home';

// Older iPads do not support dynamic viewport units, so measure instead.
const measure = () => document.documentElement.style.setProperty('--vh', `${window.innerHeight / 100}px`);
measure();
window.addEventListener('resize', measure);
document.addEventListener('gesturestart', (e) => e.preventDefault());

async function boot() {
  show(h('main', { class: 'page' }, h('p', { class: 'lead' }, 'Loading characters...')));
  try {
    await loadState();
    await loadCore();
  } catch (e) {
    console.error(e);
    show(h('main', { class: 'page' }, h('h1', {}, 'Could not start'), h('p', { class: 'lead' }, 'The first start needs an internet connection. Check it and try again. Private browsing can also stop the app from saving.'), button('Try again', () => void boot(), 'main')));
    return;
  }
  home();
  // Ask the browser not to clear her progress when space runs low.
  void navigator.storage?.persist?.();
}
whenVoicesLoad(() => {});
void boot();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadOne = !!navigator.serviceWorker.controller;
  void navigator.serviceWorker.register('./sw.js').then((reg) => {
    const ready = (w: ServiceWorker | null) => {
      if (!w || !hadOne) return;
      const tell = () => w.state === 'installed' && offerUpdate(() => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        w.postMessage('activate');
      });
      tell();
      w.addEventListener('statechange', tell);
    };
    ready(reg.waiting);
    reg.addEventListener('updatefound', () => ready(reg.installing));
  }).catch((e) => console.error('Offline use is not available', e));
}
