/* Era filter: buttons in .efilter show only the cards and reading links whose data-eras holds that era.
   A band (heading, sub-line, grid) with nothing left in it is hidden. The choice is kept in the URL as #era=<slug>. */
(() => {
  const bar = document.querySelector('.efilter');
  if (!bar) return;
  const boxes = [...document.querySelectorAll('.grid, .reading')];
  const show = era => {
    bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.e === era));
    for (const box of boxes) {
      let any = false;
      for (const el of box.querySelectorAll('[data-eras]')) {
        const ok = !era || el.dataset.eras.split(' ').includes(era);
        el.hidden = !ok;
        any = any || ok;
      }
      box.hidden = !any;
      // the heading, sub-line and family title just above this box go with it
      for (let h = box.previousElementSibling; h && h.matches('h2.band, h3.fam, p.band-sub'); h = h.previousElementSibling) {
        h.hidden = !any;
        if (h.matches('h2.band')) break;
      }
    }
    const jump = document.querySelector('p.jump');
    if (jump) jump.hidden = !!era;
  };
  bar.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    history.replaceState(null, '', b.dataset.e ? '#era=' + b.dataset.e : location.pathname);
    show(b.dataset.e);
  });
  const m = location.hash.match(/era=([\w-]+)/);
  if (m && bar.querySelector(`button[data-e="${m[1]}"]`)) show(m[1]);
})();
