'use strict';
// Exercise the actual planner logic with synthetic data and Node's built-in modules.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, 'Rota_Fiscal.html'), 'utf8');
const parts = html.match(/<script>([\s\S]+?)<\/script>/);
assert(parts && parts[1].trimEnd().endsWith('draw()'), 'Check planner entry point');
const context = vm.createContext({
  localStorage: {getItem: () => null},
  document: {addEventListener() {}},
  URL
});
const api = vm.runInContext(parts[1].replace(/\ndraw\(\)\s*$/, '\n;({preset,plan,safe,stats,due,recommended,add})'), context, {timeout: 3000});
let cases = 0;
for (const limit of [45, 60, 90]) {
  for (const days of [1, 7, 28, 90, 366]) {
    const data = api.preset();
    data.start = '2028-02-28';
    data.end = api.add(data.start, days);
    data.hours = [2, 1.5, 0, 3, 0.5, 4, 0];
    data.limit = limit;
    assert(api.safe(data));
    const plan = api.plan(data);
    assert.equal(plan.length, days);
    assert.equal(plan.at(-1).date, api.add(data.end, -1));
    const ids = new Set();
    for (const [i, day] of plan.entries()) {
      assert.equal(day.min, data.hours[i % 7]*60);
      assert.equal(day.blocks.reduce((count, b) => count+b.m, 0), day.min);
      for (const b of day.blocks) {
        assert(!ids.has(b.id));
        ids.add(b.id);
        assert(b.m > 0 && b.m <= limit);
        assert.equal(b.tec+2*b.r, b.m);
      }
    }
    cases++;
  }
}
const data = api.preset();
data.start = '2028-02-28';
data.end = '2028-03-28';
const blocks = api.plan(data).flatMap(day => day.blocks);
const key = blocks[0].id;
data.records[key] = {topic:'Unit 1',note:'Synthetic example',n:20,o:1,a:16,u:2,t:45,fav:false,done:true};
assert(api.safe(data));
const stats = api.stats(blocks, data);
assert.equal(stats.v,19);
assert.equal((100*stats.a/stats.v).toFixed(1),'84.2');
assert.equal((100*(stats.a-stats.u)/stats.v).toFixed(1),'73.7');
assert.equal(api.recommended(blocks, data).length,1);
assert.deepEqual(Array.from(api.due(blocks,data), x=>x.date),['2028-02-29','2028-03-06','2028-03-13']);
assert(api.safe(JSON.parse(JSON.stringify(data))));

// Each example goes through the same JSON round trip as a restored plan.
const [firstDay, nextDay] = api.plan(data);
const second = firstDay.blocks[1].id;
const tomorrow = nextDay.blocks[0].id;
const record = (t, done = true) => ({...data.records[key], t, done});
const corrected = {...record(45), a:19, u:0};
const checked = {[key+'/1']:true};
const backups = [
  ['one minute under the daily limit', {[key]:record(720), [second]:record(719)}, {}, true],
  ['exact daily limit', {[key]:record(720), [second]:record(720)}, {}, true],
  ['one minute over the daily limit', {[key]:record(720), [second]:record(721)}, {}, false],
  ['unfinished time also counts', {[key]:record(720), [second]:record(721,false)}, {}, false],
  ['separate daily limits', {[key]:record(1440), [tomorrow]:record(1440)}, {}, true],
  ['finished without time', {[key]:record(0)}, {}, false],
  ['unfinished without time', {[key]:record(0,false)}, {}, true],
  ['blank study topic', {[key]:{...record(10), topic:'  '}}, {}, false],
  ['checked review without a record', {}, checked, false],
  ['reopened review without a record', {}, {[key+'/1']:false}, false],
  ['extra path in review key', data.records, {[key+'/x/1']:true}, false],
  ['completed and reopened reviews', data.records, {...checked, [key+'/7']:false, [key+'/14']:true}, true],
  ['review history after a score correction', {[key]:corrected}, checked, true]
];
assert.equal(api.due(blocks,{...data,records:{[key]:corrected}}).length,0);
for (const [name,records,review,expected] of backups) {
  const restored = JSON.parse(JSON.stringify({...data,records,review}));
  assert.equal(api.safe(restored),expected,name);
  assert.deepEqual(restored.review,review,'Preserve review history during validation');
}

data.end = '2028-03-06';
assert.deepEqual(Array.from(api.due(blocks,data), x=>x.n), [1]);
data.records[key].u = 17;
assert(!api.safe(data));
console.log('Passed', cases, 'schedule scenarios and', backups.length, 'backup checks plus scoring, review dates, exam cutoff and record validation.');
