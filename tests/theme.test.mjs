import test from 'node:test';
import assert from 'node:assert/strict';
test('theme picker restores preferences and works without browser storage',async()=>{
 const attrs={}, events={};const picker={value:'',addEventListener:(n,f)=>events[n]=f};
 globalThis.document={getElementById:()=>picker,documentElement:{setAttribute:(k,v)=>attrs[k]=v}};
 const values={'returntrip-theme':'blue'};
 globalThis.localStorage={getItem:k=>values[k],setItem:(k,v)=>{values[k]=v}};
 const {chooseTheme}=await import('../dist/theme.mjs');
 assert.equal(attrs['data-theme'],'blue');assert.equal(picker.value,'blue');
 picker.value='contrast';events.change();assert.equal(attrs['data-theme'],'contrast');assert.equal(values['returntrip-theme'],'contrast');
 picker.value='not-a-theme';events.change();assert.equal(picker.value,'castle');assert.equal(chooseTheme(null),'castle');
 globalThis.localStorage={setItem:()=>{throw Error('blocked')}};
 picker.value='blue';events.change();assert.equal(attrs['data-theme'],'blue');
});
