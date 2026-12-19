import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {plan,minute,validDate,japanDate,active,clock,sampleTrip,fastestConnection,suggestAlternatives} from '../dist/engine.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../dist/saroma-202612.json',import.meta.url)));
const q={from:'S014000000100100',to:'S014000001100100',date:'2026-12-16',earliest:480,stay:45};
const run=x=>plan(data,{...q,...x});
test('real weekday: 08:20–09:10, 12:15–13:05',()=>{const p=run({});assert.equal(p.options.length,2);assert.deepEqual([p.options[0].out.depart,p.options[0].out.arrive,p.options[0].returns[0].depart,p.options[0].returns[0].arrive].map(clock),['08:20','09:10','12:15','13:05']);});
test('real late buses cannot fit 45 minutes',()=>assert.equal(run({earliest:925}).status,'short'));
test('equality qualifies, a minute over does not',()=>{assert.equal(run({earliest:925,stay:10}).status,'ok');assert.equal(run({earliest:925,stay:11}).status,'short');});
test('real Saturday and Sunday have no Engaru service',()=>{assert.equal(run({date:'2026-12-19'}).status,'no-pair');assert.equal(run({date:'2026-12-20'}).status,'closed');});
test('real holiday exception overrides weekday',()=>{assert.equal(run({date:'2026-12-30'}).status,'closed');assert.equal(run({date:'2027-01-11'}).status,'closed');});
test('real return direction reversible',()=>assert.equal(run({from:q.to,to:q.from}).status,'ok'));
test('no outbound after last departure',()=>assert.equal(run({earliest:1430}).status,'no-out'));
test('expired and future uncovered feed dates',()=>{assert.equal(run({date:'2027-06-01'}).status,'outside');assert.equal(run({date:'2026-11-30'}).status,'outside');});
test('invalid date, minutes, stops, fractional stay',()=>{for(const x of [{date:'2026-02-30'},{earliest:NaN},{earliest:1440},{from:q.to},{from:'unknown'},{stay:45.5}])assert.equal(run(x).status,'invalid');});
test('date parsing and Tokyo midnight do not follow device timezone',()=>{assert(!validDate('2026-02-30'));assert(Number.isNaN(minute('24:00')));assert(Number.isNaN(minute('08:60')));assert.equal(japanDate(new Date('2026-12-15T15:00:00Z')),'2026-12-16');});
test('exception can add service with no base calendar',()=>{const d={...data,overrides:{[q.date]:{special:true}}};assert(active(d,'special',q.date));});
const small=()=>({stops:[[q.from,'A'],[q.to,'B']],from:q.date,to:q.date,calendar:{},overrides:{[q.date]:{s:true}},trips:[{id:'g',service:'s',events:[[q.from,600,600,true,true],[q.to,620,620,true,true]]},{id:'r',service:'s',events:[[q.to,690,690,true,true],[q.from,710,710,true,true]]}]});
test('no drop-off or pickup is respected',()=>{let d=small();d.trips[0].events[1][4]=false;assert.equal(plan(d,q).status,'no-out');d=small();d.trips[1].events[0][3]=false;assert.equal(plan(d,q).status,'no-return');});
test('out-of-order stops do not create phantom trips',()=>{let d=small();d.trips[0].events.reverse();assert.equal(plan(d,q).status,'no-out');});
test('cross-midnight return excluded from same-day MVP',()=>{let d=small();d.trips[1].events[1][1]=1450;assert.equal(plan(d,q).status,'no-return');});

test('example preset uses the real weekday option',()=>{const r=plan(data,sampleTrip);assert.equal(r.status,'ok');assert.equal(r.options[0].returns[0].arrive,785);});
test('all 8 published routes and 94 physical stops have usable group references',()=>{
 assert.equal(Object.keys(data.routes).length,8);assert.equal(data.stops.length,94);assert.equal(data.groups.length,70);
 const groups=new Set(data.groups.map(x=>x[0]));assert.equal(new Set(data.trips.map(x=>x.route)).size,8);
 for(const t of data.trips)for(const x of t.events)assert(groups.has(data.aliases[x[0]]));
});
test('Kitami is a second real destination and identifies its route',()=>{
 const r=run({to:'S014000006200100'}); assert.equal(r.status,'ok');
 assert.deepEqual([r.options[0].out.depart,r.options[0].out.arrive,r.options[0].returns[0].depart,r.options[0].returns[0].arrive].map(clock),['08:20','09:16','12:00','12:56']);
 assert.equal(r.options[0].out.route,'R014000014');
});
test('different platform IDs can map to one verified stop group',()=>{
 const d=small(); d.groups=d.stops;d.aliases={returnSide:q.to};d.trips[1].events[0][0]='returnSide';
 assert.equal(plan(d,q).status,'ok');delete d.aliases.returnSide;assert.equal(plan(d,q).status,'no-return');
});
test('never use the same trip as both legs on a loop',()=>{
 const d=small();d.trips[0].events.push([q.from,720,720,true,true]);d.trips[1]=null;d.trips=d.trips.filter(Boolean);
 assert.equal(plan(d,{...q,stay:0}).status,'short');
});
test('reservation advisory and physical boarding ID are carried to the UI',()=>{
 const d=small();d.trips[0].checkReservation=true;const r=plan(d,q);
 assert.equal(r.options[0].out.checkReservation,true);assert.equal(r.options[0].out.board,q.from);
});

test('one-way results do not require a return or a stay',()=>{
 const r=run({mode:'one-way',earliest:925,stay:400});
 assert.equal(r.status,'ok');assert.equal(r.options[0].out.arrive,975);assert.deepEqual(r.options[0].returns,[]);
 assert.equal(run({mode:'bogus'}).status,'invalid');
});
const regionalQ={from:'S014000000200100',to:'S014000000600100',date:'2026-12-16',earliest:360,stay:30};
test('real no-direct pairing offers the fastest same-day regional connection',()=>{
 assert.equal(plan(data,regionalQ).status,'no-pair');
 const r=fastestConnection(data,regionalQ);
 assert.equal(r.out.steps.length,2);assert.equal(r.back.steps.length,2);
 assert.equal(r.out.hub,'S014000000100100');assert.equal(r.out.wait,10);assert.equal(r.back.arrive,1032);assert.equal(r.elapsed,120);
 assert(r.back.depart-r.out.arrive>=30);
});
test('one-way connections do not show a return and never override a direct result',()=>{
 const a=fastestConnection(data,{...regionalQ,mode:'one-way',stay:0});
 assert.equal(a.back,null);assert.equal(a.out.steps.length,2);
 assert.equal(fastestConnection(data,q),null);
 assert.equal(fastestConnection(data,{...regionalQ,date:'2026-12-30'}),null);
});
test('reject a transfer with too little time or one run used twice',()=>{
 const a=q.from,b=q.to,h='hub',c=(i,events)=>({id:i,service:'s',events});
 const d={stops:[[a,'A'],[b,'B'],[h,'Hub']],from:q.date,to:q.date,calendar:{},overrides:{[q.date]:{s:true}},trips:[
 c('one',[[a,500,500,true,true],[h,510,510,true,true]]),c('two',[[h,517,517,true,true],[b,540,540,true,true]])
 ]};
 const one={...q,mode:'one-way',stay:0};
 assert.equal(fastestConnection(d,one),null);
 d.trips[1].events[0][1]=d.trips[1].events[0][2]=518;
 assert.equal(fastestConnection(d,one).out.wait,8);
 d.trips[1].id='one';assert.equal(fastestConnection(d,one),null);
});

test('short stay hint uses only eligible departures and real return trips',()=>{
  const r=run({earliest:925,stay:45});
  assert.equal(r.status,'short');
  assert.deepEqual([r.bestShorterStay.out.depart,r.bestShorterStay.back.depart].map(clock),['15:25','16:25']);
  assert.equal(r.bestShorterStay.minutes,10);
  assert.equal(run({earliest:925,stay:10}).bestShorterStay,undefined);
  assert.equal(run({earliest:1430,stay:45}).bestShorterStay,undefined);
  assert.equal(run({earliest:925,stay:45,mode:'one-way'}).bestShorterStay,undefined);
  const loop=small();
  loop.trips.pop();
  loop.trips[0].events.push([q.from,720,720,true,true]);
  assert.equal(plan(loop,q).bestShorterStay,undefined);
});

test('Saroma to Abashiri on Saturday suggests the next real Wednesday round trip',()=>{
  const search={...q,to:'S014000006600100',date:'2026-12-19',mode:'round-trip'};
  const result=suggestAlternatives(data,search);
  assert.equal(result.sameDate,null);assert.equal(result.outbound,null);
  assert.equal(result.next.date,'2026-12-23');
  const {out,back}=result.next.journey;
  assert.deepEqual([out.depart,out.arrive,back.depart,back.arrive].map(clock),['08:30','09:40','12:50','14:00']);
  assert.equal(back.depart-out.arrive,190);
});

test('show the outbound trip separately when no return meets the stay',()=>{
  const search={...q,to:'S014000006600100',date:'2026-12-23',stay:250,mode:'round-trip'};
  const result=suggestAlternatives(data,search);
  assert.equal(result.sameDate,null);
  assert.equal(result.outbound.back,null);
  assert.equal(result.outbound.out.depart,510);
  assert.equal(result.next,null);
});

test('next dates respect the time constraint and the end of the feed',()=>{
  const search={...q,to:'S014000006600100',date:'2026-12-19',mode:'one-way',earliest:540,stay:0};
  assert.equal(suggestAlternatives(data,search).next,null);
  assert.equal(suggestAlternatives(data,{...search,date:data.to,earliest:480}).next,null);
  assert.equal(suggestAlternatives(data,{...search,date:'2027-06-01'}),null);
});
