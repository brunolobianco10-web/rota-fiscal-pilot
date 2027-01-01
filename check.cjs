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

// The production scheduler uses deadline queues. For small cases use a separate
// exact oracle: match pending reviews to individual seats via augmenting paths.
{
  const schedule = vm.runInContext('scheduleReviews', context);
  function maximumFit(jobs, seats) {
    const occupant = new Map();
    function place(job, visited) {
      for (let i = 0; i < seats.length; i++) {
        const block = seats[i];
        if (visited.has(i) || block.k !== job.subject ||
            block.date < job.release || block.date > job.end) continue;
        visited.add(i);
        if (!occupant.has(i) || place(occupant.get(i), visited)) {
          occupant.set(i, job);
          return true;
        }
      }
      return false;
    }
    for (const job of jobs) place(job, new Set());
    return occupant.size;
  }

  function verify(p, asOf, minutes = 15, blocked = [], exact = true) {
    assert(api.safe(p));
    const days = api.plan(p);
    const allBlocks = days.flatMap(day => day.blocks);
    const before = JSON.stringify([p, days, blocked]);
    const result = schedule(p, days, asOf, minutes, blocked);
    assert.equal(JSON.stringify([p, days, blocked]), before, 'Do not edit the cycle or exceptions');
    assert.deepEqual(schedule(p, days, asOf, minutes, blocked), result, 'Stable assignment');
    const jobs = new Map();
    const last = api.add(p.end, -1);
    for (const r of api.due(allBlocks, p)) {
      if (p.review[r.id]) continue;
      const next = r.n === 14 ? p.end : api.add(r.b.date, r.n === 1 ? 7 : 14);
      const end = next >= p.end ? last : api.add(next, -1);
      jobs.set(r.id, {subject:r.b.k, release:r.date, end});
    }
    const seats = [];
    const left = new Map();
    for (const b of allBlocks) {
      if (b.date < asOf || blocked.includes(b.date) || p.records[b.id]) continue;
      const count = Math.floor(b.tec / minutes);
      left.set(b, count);
      for (let i = 0; i < count; i++) seats.push(b);
    }
    assert.equal(result.capacity, seats.length);
    if (exact) assert.equal(result.assigned.length, maximumFit(jobs.values(), seats),
      'No feasible schedule can fit more reviews');
    for (const {review, deadline, block} of result.assigned) {
      const job = jobs.get(review.id);
      assert(job && jobs.delete(review.id), 'Every review appears exactly once');
      assert.equal(deadline, job.end);
      assert.equal(block.k, job.subject);
      assert(block.date >= job.release && block.date <= job.end);
      assert(left.get(block) > 0, 'Use an existing, eligible block with space left');
      left.set(block, left.get(block) - 1);
    }
    for (const {review, deadline, reason} of result.unplaced) {
      const job = jobs.get(review.id);
      assert(job && jobs.delete(review.id), 'No unknown or repeated pending review');
      assert.equal(deadline, job.end);
      assert.equal(reason, job.end < asOf ? 'expired' : 'capacity');
    }
    assert.equal(jobs.size, 0, 'Account for all pending reviews');
    return result;
  }

  function cycle(length, subjects, limit, hours) {
    const p = api.preset();
    p.start = '2028-02-28';
    p.end = api.add(p.start, length);
    p.subs.length = subjects;
    p.limit = limit;
    p.hours = hours;
    return p;
  }
  const sample = {topic:'Example',note:'',n:10,o:0,a:8,u:0,t:30,done:true,fav:false};

  // The only free seat is on leap day. Break equal deadlines by errors plus
  // uncertain answers, then by ID. Blocking that day must not mark anything done.
  const tie = cycle(2, 1, 45, [2,.5,0,0,0,0,0]);
  const original = api.plan(tie)[0].blocks;
  original.forEach((b,i) => { tie.records[b.id] = {...sample,u:i ? 2 : 0}; });
  const winner = original[1].id + '/1';
  assert.equal(verify(tie,tie.start).assigned[0].review.id, winner);
  assert.equal(verify(tie,tie.start,15,['2028-02-29']).unplaced.length, 3);
  tie.review[winner] = true;
  assert.equal(verify(tie,tie.start).assigned[0].review.id, original[2].id + '/1');
  assert(verify(tie,tie.end).unplaced.every(x => x.reason === 'expired'));

  // Only days 14, 20 and 21 are available. On day 14 favoring the larger
  // error count would waste the only feasible slot for the second topic's D+1.
  const urgency = cycle(22, 1, 45, [.5,0,0,0,0,0,.5]);
  const older = urgency.start + '_0';
  const newer = api.add(urgency.start,13) + '_0';
  urgency.records[older] = {...sample,a:1};
  urgency.records[newer] = {...sample,a:9};
  urgency.review[older+'/1'] = urgency.review[older+'/7'] = true;
  const urgent = verify(urgency, api.add(urgency.start,14));
  assert.equal(urgent.assigned.length, 3);
  assert.equal(urgent.assigned[0].review.id, newer+'/1');

  // D+1 ends on day 6. On day 7 only the D+7 review may use the new slot.
  const edge = cycle(15, 1, 60, [.5,0,0,0,0,0,0]);
  edge.records[edge.start + '_0'] = sample;
  const boundary = verify(edge, api.add(edge.start,7));
  assert.deepEqual(Array.from(boundary.assigned, x => x.review.n), [7,14]);
  assert.equal(boundary.unplaced[0].reason, 'expired');
  edge.records[api.add(edge.start,7)+'_0'] = {...sample,t:0,done:false,a:10};
  assert.deepEqual(Array.from(verify(edge,edge.start).assigned, x => x.review.n), [14]);
  for (const args of [['2028-02-30'],[edge.start,0],[edge.start,1.5],[edge.start,15,['bad']]]) {
    assert.throws(() => schedule(edge,api.plan(edge),...args), /Invalid review settings/);
  }

  let seed = 961;
  const pick = n => (seed = seed * 16807 % 2147483647) % n;
  const count = 512;
  for (let i = 0; i < count; i++) {
    const length = 2 + pick(26);
    const hours = Array.from({length:7}, () => pick(7)/2);
    hours[0] = 1;
    const p = cycle(length, 1 + pick(4), [45,60,90][i%3], hours);
    const blocked = [];
    for (const d of api.plan(p)) {
      if (!pick(5)) blocked.push(d.date);
      for (const b of d.blocks) {
        if (pick(5) > 1) continue;
        p.records[b.id] = {...sample, a:2+pick(9),u:pick(3),done:!!pick(2),fav:!pick(7)};
        if (!pick(5)) p.review[b.id+'/'+[1,7,14][pick(3)]] = true;
      }
    }
    verify(p,api.add(p.start,pick(length)),[10,15,20][pick(3)],blocked);
  }

  // Maximal calendar shape. Check feasibility and accounting, not the cubic oracle.
  const year = cycle(366, 6, 45, Array(7).fill(12));
  const full = api.plan(year).flatMap(d => d.blocks);
  assert.equal(full.length, 5856);
  full.forEach((b,i) => { if (i % 2 === 0) year.records[b.id] = sample; });
  const large = verify(year, year.start, 15, [], false);
  assert(large.assigned.length > 0 && large.unplaced.length > 0);
  console.log('Review checks passed:', count, 'seeded exact comparisons plus boundaries,',
    full.length, 'blocks in 366 days,', large.assigned.length, 'assigned,',
    large.unplaced.length, 'pending.');
}

// Exercise the actual event handlers and storage path, including old 0.9 backups.
{
  const {exampleCycle, allocation, today} = vm.runInContext('({exampleCycle,allocation,today})', context);
  const cycle = exampleCycle();
  const date = today();
  const layout = x => allocation(x, api.plan(x), date);
  const base = layout(cycle);
  assert.equal(base.assigned.length, 15);
  assert.equal(base.unplaced.length, 9);
  assert.equal(base.unplaced.filter(item => item.reason === 'expired').length, 2);
  const preview = openPlanner('?demo=1');
  preview.click('sample');
  const counts = (tab, n, wait) => assert(tab.elements['#main'].innerHTML.includes(
    `data-assigned="${n}" data-unplaced="${wait}"`));
  counts(preview, 15, 9);
  assert.deepEqual(preview.calls, {reads:0,writes:0});
  const old = structuredClone(cycle);
  delete old.fit;
  const raw = JSON.stringify(old);
  const tab = openPlanner('', raw);
  const change = minutes => tab.handlers.change({target:{id:'fit-minutes',value:String(minutes)}});
  tab.click('sample');
  assert.equal(tab.planner.active().name, old.name);
  assert.equal(tab.elements['#modal'], undefined);
  tab.click('view:fit');
  counts(tab, 15, 9);
  change(10);
  counts(tab, 22, 2);
  tab.click('fit-cancel');
  counts(tab, 15, 9);
  change(30);
  counts(tab, 0, 24);
  tab.click('view:agenda');
  tab.click('view:fit');
  counts(tab, 15, 9);
  assert.equal(tab.stored(), raw);
  tab.elements['#fit-date'] = {value:old.end};
  tab.click('fit-block');
  assert(tab.elements['#fit-error'].textContent);
  tab.elements['#fit-date'].value = date;
  tab.click('fit-block');
  counts(tab, 14, 10);
  assert.equal(tab.calls.writes, 0);
  tab.click('fit-apply');
  const restored = openPlanner('', tab.stored());
  restored.click('view:fit');
  counts(restored, 14, 10);
  restored.click('fit-unblock:'+date);
  restored.click('fit-apply');
  counts(restored, 15, 9);
  const {review,block} = base.assigned[0];
  restored.click('view:now');
  assert(restored.elements['#main'].innerHTML.includes(review.v.topic));
  restored.click('check:'+review.id);
  const done = JSON.parse(restored.stored());
  assert.equal(api.safe(done), true);
  assert.deepEqual(done.used[review.id], {block:block.id,minutes:15});
  assert.equal(layout(done).assigned.length, 14, 'Do not reuse consumed minutes');
  assert.equal(layout({...done,fit:{minutes:10,blocked:[]}}).byBlock.has(block.id), false);
  const reopened = openPlanner('', restored.stored());
  reopened.click('check:'+review.id);
  assert.equal(layout(reopened.planner.active()).assigned.length, 15);
  assert.deepEqual(JSON.parse(reopened.stored()).used, {});
  const future = base.assigned[1].review.id;
  reopened.click('check:'+future);
  assert.deepEqual(JSON.parse(reopened.stored()).used, {}, 'Manual check does not spend future time');
  const invalid = [
    {fit:null}, {fit:{minutes:0,blocked:[]}}, {fit:{minutes:10,blocked:[date,date]}},
    {fit:{minutes:10,blocked:[cycle.end]}}, {used:null}, {used:[]},
    {used:{[review.id]:{minutes:30,block:block.id}}}, {used:{[review.id]:{minutes:10,block:review.b.id}}},
    {used:{[review.id]:{minutes:10,block:base.assigned[1].block.id}}},
    {review:{[review.id]:false}}, {start:'2028-99-99'}, {subs:[null]}
  ];
  for (const patch of invalid) assert.equal(api.safe({...done,...patch}), false);
  const strange = structuredClone(old);
  strange.records[review.b.id].topic = '<em>example</em>';
  const escaped = openPlanner('',JSON.stringify(strange));
  escaped.click('view:fit');
  assert.match(escaped.elements['#main'].innerHTML,/&lt;em&gt;example/);
  console.log('Review UI passed: demo, legacy settings, preview, cancel, pauses, reload, completion, undo, escaping and',
    invalid.length, 'invalid backups.');
}

// A large personal cycle should not render thousands of review cards at once.
{
  const cycle = api.preset();
  cycle.start = '2028-01-01';
  cycle.end = '2028-02-01';
  cycle.hours.fill(1);
  const record = {topic:'Reading',note:'',n:5,a:4,o:0,u:0,t:40,done:true,fav:false};
  for (const d of api.plan(cycle).slice(0,12)) cycle.records[d.blocks[0].id] = record;
  const tab = openPlanner('',JSON.stringify(cycle));
  const cards = () => (tab.elements['#main'].innerHTML.match(/data-a="check:/g) || []).length;
  tab.click('view:review');
  assert.equal(cards(),30);
  tab.click('review-page:1');
  assert.equal(cards(),6);
  tab.click('filter:open');
  assert.equal(cards(),30);
  assert.equal(tab.calls.writes,0);
}
