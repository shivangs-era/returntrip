import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('theme and seasonal effects are separate, validated preferences', async () => {
  const attrs = {}, events = {}, mediaEvents = {};
  const pickers = Object.fromEntries(['theme','season'].map(key => [
    key, {value:'', addEventListener:(name, fn) => { events[key] = fn; }}
  ]));
  const seasonLabel = {hidden:true};
  const media = {matches:true, addEventListener:(name,fn) => {mediaEvents[name]=fn;}};
  globalThis.document = {
    getElementById:id => pickers[id],
    documentElement:{setAttribute:(k,v) => {attrs[k]=v;}},
    querySelector:()=>seasonLabel
  };
  globalThis.matchMedia = query => {
    assert.match(query, /prefers-reduced-motion: no-preference/);
    return media;
  };
  const values = {'returntrip-theme':'blue'};
  globalThis.localStorage = {getItem:k=>values[k],setItem:(k,v)=>{values[k]=v;}};
  const {chooseTheme,chooseSeason} = await import('../dist/theme.mjs');
  assert.equal(pickers.theme.value,'blue');
  assert.equal(pickers.season.value,'off');
  assert.equal(seasonLabel.hidden,false);
  pickers.season.value='autumn';events.season();
  assert.equal(attrs['data-season'],'autumn');
  assert.equal(values['returntrip-season'],'autumn');
  pickers.theme.value='contrast';events.theme();
  assert.equal(attrs['data-theme'],'contrast');
  assert.equal(values['returntrip-theme'],'contrast');
  assert.equal(pickers.season.value,'autumn');
  assert.equal(chooseTheme(null),'castle');
  assert.equal(chooseSeason('not-a-season'),'off');
  media.matches=false;mediaEvents.change();
  assert.equal(seasonLabel.hidden,true);
  globalThis.localStorage={setItem:()=>{throw Error('blocked');}};
  pickers.season.value='spring';events.season();
  assert.equal(attrs['data-season'],'spring');
  pickers.season.value='bad';events.season();
  assert.equal(attrs['data-season'],'off');
});

test('the decorative layer cannot capture input and stays off unless permitted', async () => {
  const [html,css] = await Promise.all(['index.html','style.css'].map(name=>
    readFile(new URL('../dist/'+name,import.meta.url),'utf8')));
  assert.match(html, /<label[^>]+for="season" hidden>/);
  assert.match(html, /<div class="season-layer" aria-hidden="true">(?:<i><\/i>){8}<\/div>/);
  assert.match(css, /\.hero \.season-layer\s*\{[^}]*display:none[^}]*pointer-events:none/);
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\) and \(forced-colors:none\)\{\s*:root:not\(\[data-theme="contrast"\]\):is\(\[data-season="spring"\],\[data-season="autumn"\]\) \.hero \.season-layer\{\s*display:block/);
  assert.doesNotMatch(html, /<video\b/);
});
