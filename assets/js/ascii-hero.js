import { AsciiStage } from './ascii3d.js';
import { SCENES } from './ascii-scenes.js';

function sceneFromUrl() {
  const q = new URLSearchParams(location.search).get('scene');
  return SCENES.find((s) => s.id === q) ? q : null;
}

for (const root of document.querySelectorAll('[data-ascii-hero]')) {
  const el = root.querySelector('[data-ascii-stage]');
  const tabs = root.querySelector('[data-ascii-tabs]');
  const caption = root.querySelector('[data-ascii-caption]');
  const stage = new AsciiStage(el, { zoom: parseFloat(root.dataset.zoom) || 1, portraitZoom: parseFloat(root.dataset.portraitZoom) || 1 });
  window.__ascii ??= stage;

  const buttons = SCENES.map((s) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ascii-tab';
    btn.setAttribute('role', 'tab');
    btn.dataset.scene = s.id;
    btn.textContent = s.label;
    btn.addEventListener('click', () => show(s.id));
    tabs?.append(btn);
    return btn;
  });

  function show(id) {
    const s = SCENES.find((x) => x.id === id) || SCENES[0];
    stage.setScene(s);
    root.dataset.active = s.id;
    for (const b of buttons) {
      const on = b.dataset.scene === s.id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on);
    }
    el.setAttribute('aria-label', `ASCII-art 3D ${s.label}. Drag, move the cursor, or use arrow keys to rotate.`);
    if (caption) {
      caption.textContent = s.caption;
      if (s.legend) {
        const lg = document.createElement('span');
        lg.className = 'ascii-legend';
        for (const it of s.legend) {
          const k = document.createElement('span');
          k.style.setProperty('--c', it.color);
          k.textContent = it.label;
          lg.append(k);
        }
        caption.append(lg);
      }
    }
    if (root.hasAttribute('data-ascii-url')) history.replaceState(null, '', `?scene=${s.id}`);
  }

  show(sceneFromUrl() || root.dataset.scene || SCENES[0].id);
}
