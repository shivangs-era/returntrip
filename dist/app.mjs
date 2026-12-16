import {plan,minute,clock,japanDate} from './engine.mjs';
const $=id=>document.getElementById(id), form=$('trip'), output=$('options'), status=$('status');
const places=[['S014000000100100','Saroma Bus Terminal','バスターミナル'],['S014000001100100','Engaru Kosei Hospital','遠軽厚生病院']];
const labels=new Map(places.map(([id,n])=>[id,n]));
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
let data;
function show(){
  const date=$('day').value, from=$('from').value,to=$('to').value;
  const stay=$('stay').valueAsNumber;
  const r=plan(data,{from,to,date,earliest:minute($('earliest').value),stay});
  output.replaceChildren();
  const messages={invalid:'Choose two different stops, a date, a time, and a stay from 0 to 720 minutes.',outside:'That date is outside the published timetable. Choose a date between '+data.from+' and '+data.to+'.',closed:'No Engaru Line service is listed that day. Try a different date.', 'no-out':'No outbound bus is listed after that time. Try an earlier departure.', 'no-return':'No direct return bus is listed for this stop pair on that date.', short:'No return leaves late enough for that stay. Try an earlier departure or a shorter stay.'};
  if(r.status!=='ok'){status.textContent=messages[r.status];return;}
  status.textContent=r.options.length+' viable outbound '+(r.options.length===1?'departure':'departures')+' · '+date+' JST';
  for(const {out,returns} of r.options){
    const card=node('article',undefined,'card');
    card.append(node('h3','Leave '+clock(out.depart)+' · Back '+clock(returns[0].arrive)));
    const list=node('div',undefined,'legs');
    list.append(node('p','Out: '+labels.get(from)+' '+clock(out.depart)+' → '+labels.get(to)+' '+clock(out.arrive)));
    list.append(node('p','Stay: '+(returns[0].depart-out.arrive)+' min with earliest return'));
    list.append(node('p','Back: leave '+clock(returns[0].depart)+', arrive '+clock(returns[0].arrive)));
    card.append(list);
    if(returns.length>1){
      const detail=node('details'), ul=node('ul');
      detail.append(node('summary','Show all '+returns.length+' returns'));
      for(const b of returns) ul.append(node('li',clock(b.depart)+' → '+clock(b.arrive)+' · '+(b.depart-out.arrive)+' min at destination'));
      detail.append(ul);card.append(detail);
    }
    output.append(card);
  }
}
function init(d){
  if(!d||!Array.isArray(d.trips)||!places.every(([id])=>d.stops.some(x=>x[0]===id))) throw new Error('Unexpected feed');
  data=d;
  for(const key of ['from','to']) for(const [id,en,ja] of places){const op=node('option',en+' / '+ja);op.value=id;$(key).append(op);}
  $('to').selectedIndex=1;
  $('day').min=d.from;$('day').max=d.to;
  const now=japanDate();
  if(now>d.to){$('day').value=d.to;$('snapshot').textContent='Historical demo only · expired '+d.to+' JST. Do not use for travel.';status.textContent='This timetable has expired. Select a historical date to try the demo.';}
  else{$('day').value=now<d.from?d.from:now;$('snapshot').textContent='Published timetable: '+d.from+' to '+d.to+' · JST';show();}
  $('swap').addEventListener('click',()=>{const a=$('from'),b=$('to');[a.value,b.value]=[b.value,a.value];show()});
  form.addEventListener('submit',ev=>{ev.preventDefault();show();});
  $('submit').disabled=false;
}
fetch('./saroma-202612.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error('Feed unavailable');return r.json()}).then(init).catch(()=>{$('snapshot').textContent='Timetable unavailable.';status.textContent='Could not load the timetable. Reload or check the operator site.';});

