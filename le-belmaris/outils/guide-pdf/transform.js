// Exécuté dans la page (page.evaluate) : transforme la page web en document A4.
// Ne retire ni n'ajoute d'information : réorganise seulement la présentation.
async function transform({ qr, maps, pageNums, online, onlineLabel, css, backImg }) {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const qrBox = url => { if (!qr[url]) throw new Error('QR manquant : ' + url); return el('span', 'qrbox', qr[url]); };
  const pad = n => String(n).padStart(2, '0');

  // Visionneuse photo de l'écran (image vide) : inutile dans le PDF
  $$('dialog').forEach(d => d.replaceWith(document.createComment('lightbox')));
  // Images : tout charger tout de suite
  $$('img').forEach(i => { i.loading = 'eager'; i.removeAttribute('loading'); });

  // 1. Couverture : lien vers la version en ligne
  const foot = el('div', 'cover-foot');
  foot.append(qrBox(online));
  foot.append(el('div', '', `<b>Version en ligne de ce guide</b><a href="${online}">${onlineLabel}</a>`));
  $('.hero .wrap').append(foot);

  // 2. Sommaire (= barre de navigation du site, dans le même ordre)
  const nav = $('.nav');
  const head = el('div', 'toc-head', '<p class="eyebrow">Le Belmaris · Guide de bienvenue</p><h2>Sommaire</h2>');
  nav.prepend(head);
  const links = $$('#navlist a');
  links.forEach((a, i) => {
    const id = a.getAttribute('href').slice(1);
    const sec = document.getElementById(id);
    const label = a.textContent.trim();
    const h2 = sec.querySelector('h2').textContent.trim();
    a.classList.remove('active'); a.removeAttribute('aria-current');
    a.innerHTML = `<span class="n">${pad(i + 1)}</span><span class="t">${label}</span>` +
      `<span class="s">${h2 === label ? '' : h2}</span><span class="p">${pageNums[id] || '00'}</span>`;

    // 3. En-tête de chapitre numéroté
    const wrap = sec.querySelector('.wrap');
    const eb = wrap.querySelector(':scope > .eyebrow');
    const t = wrap.querySelector(':scope > h2');
    const chap = el('div', 'chap');
    const right = el('div');
    if (eb) right.append(eb);
    right.append(t);
    chap.append(el('span', 'num', pad(i + 1)), right);
    wrap.prepend(chap);
  });

  // 4. Rubriques repliables : toutes ouvertes
  $$('details').forEach(d => d.open = true);

  // 5. Carrousels -> planches photo légendées
  $$('.carousel').forEach(c => {
    const imgs = $$('img', c);
    const g = el('div', 'gallery' + (imgs.length === 2 ? ' two' : ''));
    imgs.forEach(im => {
      const f = el('figure');
      const ni = el('img'); ni.src = im.closest('button').getAttribute('data-full'); ni.alt = im.alt;
      f.append(ni, el('figcaption', '', im.alt));
      g.append(f);
    });
    c.replaceWith(g);
  });

  // 5 bis. Wimereux : les 4 rubriques sur deux colonnes (même ordre)
  { const ds = $$('#wimereux .wrap > details');
    if (ds.length) { const g = el('div', 'dgrid'); ds[0].before(g); ds.forEach(d => g.append(d)); } }

  // 6. Stationnement : plan et photo côte à côte
  $$('.park').forEach(p => {
    const figs = $$(':scope > .pfig', p);
    if (figs.length > 1) { const row = el('div', 'figrow'); figs[0].before(row); figs.forEach(f => row.append(f)); }
  });

  // 7. Boutons-liens web : QR code à scanner
  $$('a.btn[href^="http"]').forEach(a => {
    const t = el('span', 't');
    while (a.firstChild) t.append(a.firstChild);
    a.append(qrBox(a.href), t);
    a.classList.add('has-qr');
  });
  $$('.actions').forEach(x => { if (x.children.length === 1) x.classList.add('solo'); });

  // 8. Restaurants : QR « Voir sur la carte »
  $$('.addr a').forEach(a => { const txt = a.textContent.trim(); a.innerHTML = ''; a.append(el('span', '', txt), qrBox(a.href)); });

  // 9. Cartes Google -> images figées (mêmes cartes que sur le site)
  $$('.mapframe iframe').forEach((f, i) => { const im = el('img'); im.src = maps[i]; im.alt = f.title; f.replaceWith(im); });

  // 10. Photos de la procédure TV : format selon l'orientation
  $$('.shot img').forEach(im => {
    const r = im.getAttribute('width') / im.getAttribute('height');
    im.closest('.shot').classList.add(r < 0.9 ? 'portrait' : r <= 1.25 ? 'square' : 'landscape');
  });

  // 11. Fin du document : mention du site + lien vers la page web
  //     (4e de couverture : photo de la digue de Wimereux fournie pour la fin du guide)
  const footer = $('footer');
  const fw = $('footer .wrap');
  const note = fw.querySelector('p:not(.noprint)');
  note.className = 'end-note';
  const bg = el('img', 'bg'); bg.src = backImg; bg.alt = 'La digue de Wimereux au coucher du soleil';
  footer.classList.add('back');
  footer.prepend(bg);
  bg.after(el('div', 'fade'));
  const row = el('div', 'end-row');
  row.append(qrBox(online), el('p', '', `<b>Version en ligne de ce guide</b><a href="${online}">${onlineLabel}</a>`));
  fw.innerHTML = '';
  fw.append(el('p', 'end-eyebrow', 'Wimereux · Côte d’Opale'), el('p', 'end-title', 'Le Belmaris<br>Guide de bienvenue'), note, row);

  // 12. Feuille de style A4
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  await document.fonts.ready;
  const pending = $$('img[src]').filter(i => !(i.complete && i.naturalWidth));
  await Promise.race([
    Promise.all(pending.map(i => new Promise(r => { i.onload = i.onerror = r; }))),
    new Promise(r => setTimeout(r, 20000))
  ]);
  const broken = $$('img').filter(i => !i.naturalWidth).map(i => i.src);
  return { broken, chapters: links.length };
}
module.exports = transform;
