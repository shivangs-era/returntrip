import {plan,minute,clock,japanDate,sampleTrip} from './engine.mjs';
const $=id=>document.getElementById(id), form=$('trip'), output=$('options'), status=$('status');
const preferred=new Map([
 ['S014000000100100','Saroma Bus Terminal'],
 ['S014000001100100','Engaru Kosei Hospital'],
 ['S014000006200100','Kitami Red Cross Hospital']
]);
const routeEnglish={'R014000001':'Engaru Line','R014000014':'Kitami Line','R014000015':'Abashiri Line'};
let labels=new Map();
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
let data;
function show(){
  const date=$('day').value, from=$('from').value,to=$('to').value;
  const stay=$('stay').valueAsNumber;
  const r=plan(data,{from,to,date,earliest:minute($('earliest').value),stay});
  output.replaceChildren();
  const messages={'no-pair':'No direct bus is listed between these stops on this date. Transfers are not supported yet.',invalid:'Choose two different stops, a date, a time, and a stay from 0 to 720 minutes.',outside:'That date is outside the published timetable. Choose a date between '+data.from+' and '+data.to+'.',closed:'No Saroma bus service is listed that day. Try a different date.', 'no-out':'No outbound bus is listed after that time. Try an earlier departure.', 'no-return':'No direct return bus is listed for this stop pair on that date.', short:'No return leaves late enough for that stay. Try an earlier departure or a shorter stay.'};
  if(r.status!=='ok'){status.textContent=messages[r.status];return;}
  status.textContent=r.options.length+' viable outbound '+(r.options.length===1?'departure':'departures')+' · '+date+' JST';
  for(const {out,returns} of r.options){
    const card=node('article',undefined,'card');
    card.append(node('h3','Leave '+clock(out.depart)+' · Back '+clock(returns[0].arrive)));
    const routeName=b=>routeEnglish[b.route]??data.routes[b.route]??'Saroma bus';
    const list=node('div',undefined,'legs');
    list.append(node('p','Out · '+routeName(out)+': '+labels.get(from)+' '+clock(out.depart)+' → '+labels.get(to)+' '+clock(out.arrive)));
    list.append(node('p','Stay: '+(returns[0].depart-out.arrive)+' min with earliest return'));
    list.append(node('p','Back · '+routeName(returns[0])+': leave '+clock(returns[0].depart)+', arrive '+clock(returns[0].arrive)));
    card.append(list);
    if(out.checkReservation||returns.some(b=>b.checkReservation)) card.append(node('p','Some local runs require reservations. Confirm with the operator before travel.','reservation'));
    if(returns.length>1){
      const detail=node('details'), ul=node('ul');
      detail.append(node('summary','Show all '+returns.length+' returns'));
      for(const b of returns) ul.append(node('li',routeName(b)+': '+clock(b.depart)+' → '+clock(b.arrive)+' · '+(b.depart-out.arrive)+' min at destination'));
      detail.append(ul);card.append(detail);
    }
    output.append(card);
  }
}
function init(d){
  if(!d||!Array.isArray(d.trips)||!Array.isArray(d.groups)||!d.routes||![sampleTrip.from,sampleTrip.to].every(id=>d.groups.some(x=>x[0]===id))) throw new Error('Unexpected feed');
  data=d;
  labels=new Map(d.groups.map(([id,ja])=>[id,preferred.has(id)?preferred.get(id)+' / '+ja:ja]));
  $('coverage').textContent=Object.keys(d.routes).length+' routes · '+labels.size+' stop names';
  const choices=[...labels].sort((a,b)=>Number(preferred.has(b[0]))-Number(preferred.has(a[0]))||a[1].localeCompare(b[1],'ja'));
  for(const key of ['from','to']) for(const [id,label] of choices){const op=node('option',label);op.value=id;$(key).append(op);}
  $('from').value=sampleTrip.from;$('to').value=sampleTrip.to;
  $('day').min=d.from;$('day').max=d.to;
  const now=japanDate();
  if(now>d.to){$('day').value=d.to;$('snapshot').textContent='Historical demo only · expired '+d.to+' JST. Do not use for travel.';status.textContent='This timetable has expired. Select a historical date to try the demo.';}
  else{$('day').value=now<d.from?d.from:now;$('snapshot').textContent='Published timetable: '+d.from+' to '+d.to+' · JST';show();}
  $('swap').addEventListener('click',()=>{const a=$('from'),b=$('to');[a.value,b.value]=[b.value,a.value];show()});
  $('example').addEventListener('click',()=>{
    $('from').value=sampleTrip.from;$('to').value=sampleTrip.to;
    $('day').value=sampleTrip.date;$('earliest').value=clock(sampleTrip.earliest);$('stay').value=String(sampleTrip.stay);
    $('exampleNote').hidden=false;show();
  });
  $('example').disabled=false;
  form.addEventListener('submit',ev=>{ev.preventDefault();$('exampleNote').hidden=true;show();});
  $('submit').disabled=false;
}
fetch('./saroma-202612.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error('Feed unavailable');return r.json()}).then(init).catch(()=>{$('snapshot').textContent='Timetable unavailable.';status.textContent='Could not load the timetable. Reload or check the operator site.';});

