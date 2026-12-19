import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const d=JSON.parse(fs.readFileSync(new URL('../dist/saroma-202612.json',import.meta.url)));
test('example button fills four inputs and displays the verified round trip',async()=>{
 const els={};class Element{
  constructor(){this.children=[];this.handlers={};this.value='';}
  get valueAsNumber(){return this.value===''?NaN:Number(this.value);}
  setAttribute(k,v){this[k]=v;}
  addEventListener(k,h){this.handlers[k]=h;}
  append(...x){this.children.push(...x);} replaceChildren(...x){this.children=x;}
 }
 const get=id=>els[id]??=new Element();
 globalThis.document={getElementById:get,createElement:()=>new Element()};
 globalThis.fetch=async()=>({ok:true,json:async()=>d});
 get('earliest').value='08:00';get('stay').value='45';
 await import('../dist/app.mjs');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(els.from.children.length,70);
 assert.equal(els.example.disabled,false);els.day.value='2026-12-30';els.example.handlers.click();
 assert.equal(els.day.value,'2026-12-16');assert.equal(els.stay.value,'45');
 assert.equal(els.options.children[0].children[0].textContent,'Leave 08:20 · Back 13:05');
 const card=els.options.children[0];
 const allText=v=>[v.textContent??'',...v.children.map(allText)].join(' ');
 assert.match(allText(card),/Last scheduled direct return for this departure: 16:25/);
 const links=(v)=>[...(v.href?[v]:[]),...v.children.flatMap(links)];
 const saroma=d.boardingPoints['S014000000100100'].join(',');
 const engaru=d.boardingPoints['S014000001100100'].join(',');
 const maplinks=links(card);
 assert(maplinks.length>=4);
 assert.equal(new URL(maplinks[0].href).searchParams.get('query'),saroma);
 assert.equal(new URL(maplinks[2].href).searchParams.get('query'),engaru);

 assert.equal(els.exampleNote.hidden,false);assert.equal(els.example['aria-pressed'],'true');
 els.example.handlers.click();assert.equal(els.day.value,'2026-12-30');assert.equal(els.example['aria-pressed'],'false');
 els.day.value='2026-12-16';els.mode.value='one-way';els.mode.handlers.change();
 assert.equal(els.stayField.hidden,true);assert.match(els.options.children[0].children[0].textContent,/Arrive 09:10/);
 els.mode.value='round-trip';els.mode.handlers.change();assert.equal(els.stayField.hidden,false);
 els.earliest.value='15:25';els.trip.handlers.submit({preventDefault(){}});
 assert.match(allText(els.fallback),/longest possible stay is 10 min: leave at 15:25, return at 16:25/);
 assert.equal(els.options.children.length,0);
 els.stay.value='10';els.trip.handlers.submit({preventDefault(){}});
 assert.match(allText(els.options),/Leave 15:25 · Back 17:15/);
 assert.equal(els.fallback.children.length,0);
 els.day.value='2026-12-30';els.trip.handlers.submit({preventDefault(){}});
 assert.match(els.status.textContent,/No Saroma bus service/);
 assert.equal(els.options.children.length,0);

 els.day.value='2026-12-19';els.earliest.value='08:00';els.stay.value='45';
 els.to.value='S014000006600100';els.trip.handlers.submit({preventDefault(){}});
 assert.match(allText(els.fallback),/Next date with a round trip.*2026-12-23 JST.*08:30.*09:40.*12:50.*14:00/);
 assert.match(allText(els.fallback),/may turn back at Tokoro/);
 const directions=links(els.fallback).map(x=>new URL(x.href)).find(x=>x.pathname==='/maps/dir/');
 assert.equal(directions.searchParams.get('travelmode'),'transit');
 assert.equal(directions.searchParams.get('destination'),d.boardingPoints[els.to.value].join(','));
 const suggestion=els.fallback.children.find(x=>x.children.some(y=>y.textContent==='Next date with a round trip'));
 suggestion.children.find(x=>x.textContent==='Show trips for 2026-12-23').handlers.click();
 assert.equal(els.day.value,'2026-12-23');assert.equal(els.mode.value,'round-trip');
 assert.equal(els.stay.value,'45');
 assert.match(allText(els.options),/Leave 08:30 · Back 14:00/);
});
