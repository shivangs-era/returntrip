import {plan,minute,clock,japanDate,sampleTrip,suggestAlternatives,alternativeDays} from './engine.mjs';
const $=id=>document.getElementById(id), form=$('trip'), output=$('options'), status=$('status');
const preferred=new Map([
 ['S014000000100100','Saroma Bus Terminal'],
 ['S014000001100100','Engaru Kosei Hospital'],
 ['S014000006200100','Kitami Red Cross Hospital'],
 ['S014000006600100','Abashiri Kosei Hospital']
]);
const routeEnglish={'R014000001':'Engaru Line','R014000014':'Kitami Line','R014000015':'Abashiri Line'};
let labels=new Map();
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
let data, previous=null;
const fields=['mode','from','to','day','earliest','stay'];
function syncMode(){
  const one=$('mode').value==='one-way';$('stayField').hidden=one;$('stay').disabled=one;
  $('submit').textContent=one?'Find one-way trips':'Find round trips';
  $('resulttitle').textContent=one?'One-way options':'Round-trip options';
}

function setExample(on){
  $('example').setAttribute('aria-pressed',String(on));
  $('example').textContent=on?'✓ Example selected':'Try an example';
  $('exampleNote').hidden=!on;
}
const routeName=b=>routeEnglish[b.route]??data.routes[b.route]??'Saroma bus';
function stopName(id){return labels.get(data.aliases[id]??id)??id;}
function mapPoint(id){
 const point=data.boardingPoints?.[id];
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return null;
 const [lat,lon]=point;
 return lat>=-90&&lat<=90&&lon>=-180&&lon<=180?point.join(','):null;
}
function boardingLink(id, label){
 const point=mapPoint(id);
 if(!point)return node('span',label+': map point unavailable','point-link');
 const a=node('a',label+' on map','point-link');
 a.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(point);
 a.rel='noopener noreferrer';a.target='_blank';
 a.setAttribute('aria-label',label+' on map: '+stopName(id)+' (opens in a new tab)');
 return a;
}
function addBoarding(holder, step, label='Board'){
 const row=node('p',undefined,'boarding-row');
 row.append(boardingLink(step.board,label),boardingLink(step.alight,'Get off'));
 holder.append(row);
}
function operatorNote(card,steps){
  if(steps.some(x=>x.route==='R014000015')){
    const note=node('p','The Abashiri bus may turn back at Tokoro if nobody is going to Abashiri. Confirm with the driver or Saroma terminal, especially for the return. ','reservation');
    const link=node('a','Official Abashiri Line timetable');
    link.href='https://www.town.saroma.hokkaido.jp/shoukai/fureaibass.html';
    note.append(link);card.append(note);
  }
}
function showJourney(f,date,heading,apply){
  const holder=$('fallback');
  const card=node('section',undefined,'card connection-note');
  card.append(node('h3',heading));
  card.append(node('p',date+' JST · '+f.elapsed+(f.back?' min from first departure to arrival back, including your stay.':' min from departure to arrival.')));
  for(const [title,leg] of (f.back?[['Outward',f.out],['Return',f.back]]:[['Journey',f.out]])){
    card.append(node('strong',title));
    const ul=node('ul',undefined,'leg-list');
    for(const s of leg.steps){
      const item=node('li',routeName(s)+' · '+clock(s.depart)+' '+stopName(s.board)+' → '+clock(s.arrive)+' '+stopName(s.alight));
      addBoarding(item,s);ul.append(item);
    }
    if(leg.hub) ul.append(node('li','Change at '+labels.get(leg.hub)+' · '+leg.wait+' min between buses.'));
    card.append(ul);
  }
  if([...f.out.steps,...(f.back?.steps??[])].some(x=>x.checkReservation))card.append(node('p','Some runs may require reservations. Confirm with the town before travel.','reservation'));
  operatorNote(card,[...f.out.steps,...(f.back?.steps??[])]);
  card.append(node('p','These are scheduled times. Check the stop and timetable before you travel.'));
  if(apply){
    const button=node('button','Show trips for '+date,'example');
    button.type='button';button.addEventListener('click',apply);card.append(button);
  }
  holder.append(card);
}
function showOutsideOptions(from,to){
  const holder=$('fallback'), origin=mapPoint(from), destination=mapPoint(to);
  const note=node('p','Need to travel on your chosen date? Check other operators or a taxi. ReturnTrip does not verify service, fares or availability outside its timetable.','connection-note');
  holder.append(note);
  if(origin&&destination){
    const link=node('a','Open transit directions in Google Maps','point-link');
    const url=new URL('https://www.google.com/maps/dir/');
    url.search=new URLSearchParams({api:'1',origin,destination,travelmode:'transit'});
    link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';
    const row=node('p',undefined,'connection-note');row.append(link);holder.append(row);
  }
}

function show(){
  const date=$('day').value, from=$('from').value,to=$('to').value;
  const mode=$('mode').value, one=mode==='one-way';
  const stay=one?0:$('stay').valueAsNumber;
  const query={from,to,date,earliest:minute($('earliest').value),stay,mode};
  const r=plan(data,query);
  output.replaceChildren();$('fallback').replaceChildren();
  const messages={'no-pair':'No direct bus between these stops on this day.',invalid:one?'Choose two different stops, a valid date, and a departure time.':'Choose two different stops, a valid date and time, and a stay from 0 to 720 minutes.',outside:'That date is outside the published timetable. Choose a date between '+data.from+' and '+data.to+'.',closed:'No Saroma bus service is listed that day. Try a different date.', 'no-out':'No direct bus leaves after that time.', 'no-return':'No direct return bus is listed for this stop pair on that date.', short:'No return leaves late enough for that stay. Try an earlier departure or a shorter stay.'};
  if(r.status!=='ok'){
    status.textContent=messages[r.status];
    if(r.bestShorterStay){
      const {out,back,minutes}=r.bestShorterStay;
      $('fallback').append(node('p','With direct buses leaving at or after '+clock(query.earliest)+', the longest possible stay is '+minutes+' min: leave at '+clock(out.depart)+', return at '+clock(back.depart)+' ('+date+' JST). To see this trip, lower your minimum stay.','connection-note'));
    }
    const alternatives=suggestAlternatives(data,query,r);
    if(!alternatives)return;
    const {sameDate,outbound,next}=alternatives;
    if(sameDate){
      showJourney(sameDate,date,'Fastest route with a change');
      return;
    }
    if(outbound)showJourney(outbound,date,'You can get there, but no return fits this search');
    if(next){
      const {journey,date:nextDate}=next;
      const heading=journey.back?'Next date with a round trip':one?'Next date with a bus':'Next outbound bus only';
      showJourney(journey,nextDate,heading,()=>{
        previous=null;setExample(false);
        $('day').value=nextDate;
        if(!journey.back){$('mode').value='one-way';syncMode();}
        const outputHeading=$('resulttitle');outputHeading.setAttribute('tabindex','-1');
        show();outputHeading.focus?.();
      });
    }else if(!outbound){
      $('fallback').append(node('p','No matching trip found in the next '+alternativeDays+' days of the published timetable.','connection-note'));
    }
    showOutsideOptions(from,to);
    return;
  }
  status.textContent=r.options.length+' viable outbound '+(r.options.length===1?'departure':'departures')+' · '+date+' JST';
  if(one){
    status.textContent=r.options.length+' scheduled '+(r.options.length===1?'departure':'departures')+' · '+date+' JST';
    for(const {out} of r.options){
      const card=node('article',undefined,'card');
      card.append(node('h3','Leave '+clock(out.depart)+' · Arrive '+clock(out.arrive)));
      card.append(node('p',routeName(out)+' · '+labels.get(from)+' to '+labels.get(to),'routecaption'));
      addBoarding(card,out);
      operatorNote(card,[out]);
      if(out.checkReservation)card.append(node('p','Some runs may require reservations. Confirm before travelling.','reservation'));
      output.append(card);
    }
    return;
  }
  for(const {out,returns} of r.options){
    const card=node('article',undefined,'card');
    card.append(node('h3','Leave '+clock(out.depart)+' · Back '+clock(returns[0].arrive)));
    const list=node('div',undefined,'legs');
    list.append(node('p','Out · '+routeName(out)+': '+labels.get(from)+' '+clock(out.depart)+' → '+labels.get(to)+' '+clock(out.arrive)));
    addBoarding(list,out,'Board outward bus');
    list.append(node('p','Stay: '+(returns[0].depart-out.arrive)+' min with earliest return'));
    list.append(node('p','Back · '+routeName(returns[0])+': leave '+clock(returns[0].depart)+', arrive '+clock(returns[0].arrive)));
    addBoarding(list,returns[0],'Board return bus');
    const last=returns.at(-1);
    list.append(node('p','Last scheduled direct return for this departure: '+clock(last.depart)+' · '+(last.depart-out.arrive)+' min at destination','routecaption'));
    card.append(list);
    operatorNote(card,[out,...returns]);
    if(out.checkReservation||returns.some(b=>b.checkReservation)) card.append(node('p','Some local runs require reservations. Confirm with the operator before travel.','reservation'));
    if(returns.length>1){
      const detail=node('details'), ul=node('ul');
      detail.append(node('summary','Show all '+returns.length+' returns'));
      for(const b of returns){const item=node('li',routeName(b)+': '+clock(b.depart)+' → '+clock(b.arrive)+' · '+(b.depart-out.arrive)+' min at destination');addBoarding(item,b,'Board return bus');ul.append(item);}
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
  $('mode').value=sampleTrip.mode;syncMode();
  $('from').value=sampleTrip.from;$('to').value=sampleTrip.to;
  $('day').min=d.from;$('day').max=d.to;
  const now=japanDate();
  if(now>d.to){$('day').value=d.to;$('snapshot').textContent='Historical demo only · expired '+d.to+' JST. Do not use for travel.';status.textContent='This timetable has expired. Select a historical date to try the demo.';}
  else{$('day').value=now<d.from?d.from:now;$('snapshot').textContent='Published timetable: '+d.from+' to '+d.to+' · JST';show();}
  $('swap').addEventListener('click',()=>{previous=null;setExample(false);const a=$('from'),b=$('to');[a.value,b.value]=[b.value,a.value];show()});
  $('example').addEventListener('click',()=>{
    if(previous){for(const k of fields)$(k).value=previous[k];previous=null;setExample(false);syncMode();show();return;}
    previous=Object.fromEntries(fields.map(k=>[k,$(k).value]));
    $('mode').value=sampleTrip.mode;syncMode();
    $('from').value=sampleTrip.from;$('to').value=sampleTrip.to;
    $('day').value=sampleTrip.date;$('earliest').value=clock(sampleTrip.earliest);$('stay').value=String(sampleTrip.stay);
    setExample(true);show();
  });
  $('example').disabled=false;
  form.addEventListener('input',()=>{previous=null;setExample(false);});
  $('mode').addEventListener('change',()=>{syncMode();show();});
  form.addEventListener('submit',ev=>{ev.preventDefault();show();});
  $('submit').disabled=false;
}
fetch('./saroma-202612.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error('Feed unavailable');return r.json()}).then(init).catch(()=>{$('snapshot').textContent='Timetable unavailable.';status.textContent='Could not load the timetable. Reload or check the operator site.';});

