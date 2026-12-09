const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const html = fs.readFileSync('../guide_src/guide.html', 'utf8');
const srcs = [...html.matchAll(/<iframe src="([^"]+)"[^>]*title="([^"]+)"/g)].map(m => ({ src: m[1].replace(/&amp;/g, '&'), title: m[2] }));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2, locale: 'fr-FR' });
  for (const [i, m] of srcs.entries()) {
    const p = await ctx.newPage();
    await p.setContent(`<body style="margin:0"><iframe id="f" src="${m.src}" width="880" height="660" style="border:0;display:block" referrerpolicy="no-referrer"></iframe></body>`);
    await p.waitForTimeout(6000);
    await p.locator('#f').screenshot({ path: `assets/map-${i}.jpg`, type: 'jpeg', quality: 82 });
    console.log(i, m.title);
    await p.close();
  }
  await b.close();
})();
