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

// A shared browser profile may already have a cycle. A demo must ignore it.
const profile = api.preset();
profile.name = 'Synthetic saved cycle';
profile.subs[0].url = 'https://example.org/book';
const stored = JSON.stringify(profile);
function openPlanner(query,initial=stored) {
  const calls = {reads:0, writes:0};
  let current=initial;
  const handlers = {};
  const elements = {};
  const tab = vm.createContext({
    location:{href:'file:///Rota_Fiscal.html'+query}, URL,window:{scrollTo(){}},
    localStorage:{
      getItem() { calls.reads++; return current; },
      setItem(key,value) { calls.writes++; current=value; }
    },
    document:{
      addEventListener(name,fn) { handlers[name]=fn; },
      querySelector(id) { return elements[id] ||= {showModal(){},close(){}}; }
    }
  });
  const source = parts[1].replace(/\ndraw\(\)\s*$/,
    '\n;({save,setup,safe,draw,loadPlan,active:()=>p})');
  const planner = vm.runInContext(source,tab,{timeout:3000});
  const click = a=>handlers.click({target:{closest:()=>({dataset:{a}})}});
  return {planner,calls,handlers,elements,click,stored:()=>current};
}
const personal = openPlanner('');
assert.equal(personal.planner.active().name,profile.name);
personal.planner.save();
assert.deepEqual(personal.calls,{reads:1,writes:1});
const demo = openPlanner('?demo=1');
assert.equal(demo.planner.active(),null);
assert.doesNotMatch(demo.planner.setup(),/name="url"|data-a="backup"/);
assert(!demo.planner.safe(profile));
demo.planner.loadPlan(api.preset());
demo.planner.draw();
demo.planner.save();
for (const action of ['backup','import','export','view:materials']) {
  demo.handlers.click({target:{closest:()=>({dataset:{a:action}})}});
}
assert.equal(demo.elements['#modal'],undefined);
let fileReads = 0;
demo.handlers.change({target:{id:'load',files:[{size:1,text(){ fileReads++; return '{}'; }}]}});
assert.equal(fileReads,0);
assert.doesNotMatch(demo.elements['#nav'].innerHTML,/view:materials/);
assert.doesNotMatch(demo.elements['#tools'].innerHTML,/data-a="backup"/);
assert.match(demo.elements['#status'].textContent,/Demonstração/);
assert.deepEqual(demo.calls,{reads:0,writes:0});

const links = [
  ['',true], ['https://example.org/book',true], ['http://example.org',false],
  ['https://reader@example.org/book',false], ['https://example.org:bad/',false],
  ['https://example.org/unescaped space',false]
];
for (const [url,expected] of links) {
  const sample = api.preset();
  sample.subs[0].url = url;
  assert.equal(api.safe(sample),expected,'Check optional material link');
}
async function checkRecovery() {
  const legacy=JSON.parse(JSON.stringify({...data,records:{[key]:corrected},review:checked}));
  legacy.subs[0].url='https://reader@example.org/book';
  legacy.subs[1].url='https://example.org/second';
  const raw=JSON.stringify(legacy);
  const recovered=openPlanner('',raw);
  const clean=recovered.planner.active();
  assert.equal(clean.subs[0].url,'');
  assert.equal(clean.subs[1].url,legacy.subs[1].url);
  assert.equal(clean.records[key].topic,corrected.topic);
  assert.equal(clean.review[key+'/1'],true);
  recovered.planner.save();
  assert.match(recovered.elements['#warning'].innerHTML,/Exportar cópia/);
  recovered.click('recover');
  recovered.click('close');
  assert.equal(recovered.stored(),raw);
  assert.equal(recovered.calls.writes,0);
  recovered.click('recover');
  recovered.click('replace');
  assert.equal(recovered.calls.writes,1);
  assert.equal(recovered.stored(),JSON.stringify(clean));
  assert(!recovered.stored().includes('reader@'));
  const backup = async (tab,x)=>tab.handlers.change({target:{id:'load',files:[
    {size:1000,text:async()=>JSON.stringify({app:'RotaFiscal09',p:x})}
  ]}});
  for (const initial of [null,stored]) {
    const tab=openPlanner('',initial);
    await backup(tab,legacy);
    assert.match(tab.elements['#modal'].innerHTML,/Links incompatíveis/);
    tab.click('close');
    assert.equal(tab.stored(),initial);
    await backup(tab,legacy);
    tab.click('replace');
    assert.equal(tab.stored(),JSON.stringify(clean));
  }
  const blocked=openPlanner('',stored);
  await backup(blocked,{...legacy,records:{}});
  assert.match(blocked.elements['#importMsg'].textContent,/inválido/);
  assert.equal(blocked.stored(),stored);
  const isolated=openPlanner('?demo=1',raw);
  await backup(isolated,legacy);
  isolated.click('recover');
  assert.equal(isolated.planner.active(),null);
  assert.deepEqual(isolated.calls,{reads:0,writes:0});
}
checkRecovery().then(()=>console.log('Passed',cases,'schedule scenarios,',backups.length,
  'backup checks and',links.length,'link checks plus legacy recovery, demo isolation, scoring, review dates, exam cutoff and record validation.'
)).catch(error=>{console.error(error);process.exitCode=1;});
