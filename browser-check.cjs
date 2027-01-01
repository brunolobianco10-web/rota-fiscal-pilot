'use strict';
// Exercise the real form and event listeners with no persistence in a disposable Chrome profile.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {mkdtempSync, readFileSync, writeFileSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');

function walkthrough() {
  const one = selector => document.querySelector(selector);
  const click = selector => one(selector).click();
  const check = (test, reason) => { if (!test) throw new Error(reason); };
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
  writeFileSync(page, source.replace('</body>', () => '<script>(' + walkthrough + ')()</script></body>'));
  const dom = execFileSync(process.env.CHROME_BIN || 'google-chrome', [
    '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
    '--user-data-dir=' + join(dir,'profile'), '--dump-dom', pathToFileURL(page).href + '?demo=1'
  ], {encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']});
  const body = dom.match(/<body\b[^>]*>/)?.[0] || 'No body found';
  assert.match(body, /data-walkthrough="passed"/, body);
  console.log('Chrome passed the demo, score, review and storage checks.');
} finally {
  rmSync(dir, {recursive:true,force:true});
}
