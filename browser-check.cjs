'use strict';
// Exercise the real form and event listeners with no persistence in a disposable Chrome profile.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {mkdtempSync, readFileSync, writeFileSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');

function captureBrowserErrors() {
  // Listener exceptions and rejected async handlers can escape the clicker's try/catch.
  for (const event of ['error', 'unhandledrejection']) {
    window.addEventListener(event, () => { document.body.dataset.runtimeError = event; });
  }
}

function walkthrough(width) {
  const one = selector => document.querySelector(selector);
  const click = selector => one(selector).click();
  const check = (test, reason) => { if (!test) throw new Error(reason); };
  const totals = () => {
    const {assigned, unplaced} = one('#fit-summary').dataset;
    check(/^\d+$/.test(assigned) && /^\d+$/.test(unplaced), 'missing placement counts');
    return [+assigned, +unplaced];
  };
  const layout = () => {
    check(matchMedia('(max-width:630px)').matches === (width <= 630), 'wrong viewport');
    const root = document.documentElement;
    check(root.scrollWidth <= root.clientWidth + 1, 'horizontal page overflow');
    for (const wrap of document.querySelectorAll('.wrap:not([hidden])')) {
      check(wrap.scrollWidth <= wrap.clientWidth + 1, 'horizontal overflow in ' + wrap.tagName);
    }
  };
  const preview = () => {
    const select = one('#fit-minutes');
    select.value = '30';
    select.dispatchEvent(new Event('change', {bubbles:true}));
    check(one('#fit-minutes').value === '30', 'preview duration missing');
    check(one('[data-a="fit-apply"]') && one('[data-a="fit-cancel"]'), 'missing preview actions');
    layout();
  };
  try {
    check(one('#status').textContent.includes('Demonstração'), 'missing demo status');
    check(!one('[name="url"],[data-a="backup"]'), 'personal controls visible');
    click('#create button.main');
    check(!one('[data-a="view:materials"]'), 'materials available');
    click('[data-a^="log:"]');
    const form = one('#entry');
    const sample = {topic:'Exemplo', n:20, o:1, a:16, u:2, t:45};
    for (const [name,value] of Object.entries(sample)) form.elements.namedItem(name).value = value;
    form.requestSubmit();
    check(!one('#modal').open, 'record was not accepted');
    click('#nav [data-a="view:report"]');
    for (const score of ['84,2%', '73,7%']) check(one('#main').textContent.includes(score), 'wrong score');
    click('#nav [data-a="view:review"]');
    check(document.querySelectorAll('[data-a^="check:"]').length === 3, 'wrong review count');

    click('[data-a="filter:fav"]');
    click('#nav [data-a="view:setup"]');
    click('[data-a="sample"]');
    check(one('#modal').open, 'replacing the cycle requires confirmation');
    click('#modal [data-a="replace"]');
    check(!one('#modal').open && one('#fit-minutes').value === '15', 'sample did not open');
    layout();
    const [assigned, unplaced] = totals();
    check(assigned === 15 && unplaced === 9, 'sample must show both outcomes');
    click('[data-a="fit-block"]');
    check(totals().join() === '14,10', 'day off did not reduce capacity');
    click('[data-a="fit-cancel"]');
    click('#nav [data-a="view:now"]');
    const review = one('[data-a^="check:"]').dataset.a;
    click('[data-a^="check:"]');
    check(!one('[data-a^="check:"]'), 'spent time offered twice');
    click('#nav [data-a="view:review"]');
    check(document.querySelectorAll('[data-a^="check:"]').length === 23, 'stale filter or completion');
    click('[data-a="filter:all"]');
    click('[data-a="' + review + '"]');
    click('#nav [data-a="view:fit"]');
    check(totals().join() === '15,9', 'undo failed');
    const before = JSON.stringify(p.fit);
    preview();
    const [placed, waiting] = totals();
    check(placed === 0 && waiting === 24, 'invalid preview counts');
    check(JSON.stringify(p.fit) === before, 'preview changed the active plan');
    click('[data-a="fit-cancel"]');
    check(one('#fit-minutes').value === '15' && JSON.stringify(p.fit) === before, 'cancel failed');
    check(totals().join() === [assigned, unplaced].join(), 'cancel lost original counts');
    preview();
    click('[data-a="fit-apply"]');
    check(p.fit.minutes === 30, 'preview settings were not committed');
    click('#nav [data-a="view:agenda"]');
    check(!one('#fit-summary'), 'agenda did not open');
    click('#nav [data-a="view:fit"]');
    check(one('#fit-minutes').value === '30', 'duration lost after navigation');
    check(totals().join() === [placed, waiting].join(), 'preview disagrees with applied plan');
    layout();
    check(localStorage.length === 0, 'unexpected persistent data');
    document.body.dataset.walkthrough = 'passed';
  } catch (error) {
    document.body.dataset.walkthrough = 'failed';
    document.body.dataset.reason = error.message;
  }
}

const dir = mkdtempSync(join(tmpdir(), 'rota-check-'));
try {
  const source = readFileSync(join(__dirname, 'Rota_Fiscal.html'), 'utf8');
  const page = join(dir, 'walkthrough.html');
  // Attach the test only to a temporary copy. The shipped HTML stays unchanged.
  for (const width of [390, 1280]) {
    writeFileSync(page, source
      .replace('<script>', () => `<script>(${captureBrowserErrors})()</script><script>`)
      .replace('</body>', () => `<script>(${walkthrough})(${width})</script></body>`));
    const dom = execFileSync(process.env.CHROME_BIN || 'google-chrome', [
      '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
      '--window-size=' + width + ',900', '--user-data-dir=' + join(dir,'profile-' + width),
      '--dump-dom', pathToFileURL(page).href + '?demo=1'
    ], {encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']});
    const body = dom.match(/<body\b[^>]*>/)?.[0] || 'No body found';
    assert.match(body, /data-walkthrough="passed"/, width + 'px: ' + body);
    assert.doesNotMatch(body, /data-runtime-error=/, width + 'px: ' + body);
    console.log('Chrome passed demo, scores, review scheduling, layout and storage at width', width);
  }
} finally {
  rmSync(dir, {recursive:true,force:true});
}
