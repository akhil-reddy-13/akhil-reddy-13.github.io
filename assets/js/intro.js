/* The site's intro: One Across in a full-screen frame. It reports when it is solved or skipped,
   then lifts like a curtain. The final chord rings out before the frame is removed. */
const html = document.documentElement;
const screen = document.getElementById('intro');
const page = [...document.body.children].filter((el) => el !== screen && el.tagName !== 'SCRIPT');
let frame = null, timer = 0;

function open(drop) {
  if (frame) return;
  frame = document.createElement('iframe');
  frame.src = drop ? 'one-across/?intro&walk' : 'one-across/?intro'; // coming back: explore the finished city
  frame.title = 'Intro: my life so far, as a crossword';
  screen.className = drop ? 'intro-screen is-above' : 'intro-screen';
  screen.hidden = false;
  screen.replaceChildren(frame);
  html.classList.add('intro-on');
  page.forEach((el) => { el.inert = true; });
  if (drop) { // coming back to it: comes back down the way it left
    void screen.offsetWidth;
    screen.classList.remove('is-above');
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'instant' }), 950);
  } else window.scrollTo(0, 0);
  timer = setTimeout(() => close(true), 10000); // never trap anyone behind a slow or broken intro
}

function close(now) {
  if (!frame || screen.classList.contains('is-lifting')) return;
  clearTimeout(timer);
  try { sessionStorage.setItem('intro-seen', '1'); } catch {}
  const old = frame;
  screen.classList.add('is-lifting');
  html.classList.remove('intro-on');
  page.forEach((el) => { el.inert = false; });
  setTimeout(() => { if (frame === old) { frame = null; screen.hidden = true; screen.replaceChildren(); } }, now ? 1000 : 3600);
}

window.addEventListener('message', (e) => {
  if (!frame || e.origin !== location.origin || e.source !== frame.contentWindow) return;
  if (e.data?.oa === 'ready') { clearTimeout(timer); screen.classList.add('is-ready'); frame.focus(); }
  if (e.data?.oa === 'done') close(e.data.now);
  if (e.data?.oa === 'error') close(true);
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
document.querySelectorAll('[data-intro-play]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); open(true); }));
if (html.classList.contains('intro-on')) open();
