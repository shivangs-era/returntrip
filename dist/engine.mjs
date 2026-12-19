export function japanDate(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get = k => p.find(x=>x.type===k).value;
  return [get('year'),get('month'),get('day')].join('-');
}
export function validDate(s){
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d=new Date(s+'T00:00:00Z'); return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;
}
export function minute(s){
  if(typeof s!=='string'||!/^\d\d:\d\d$/.test(s)) return NaN;
  const [h,m]=s.split(':').map(Number); return h<24&&m<60?h*60+m:NaN;
}
export function clock(n){ return [Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':'); }
export function active(data,id,d){
  if(Object.hasOwn(data.overrides[d]??{},id)) return data.overrides[d][id];
  const c=Object.hasOwn(data.calendar,id)?data.calendar[id]:null;
  return !!(c&&d>=c[0]&&d<=c[1]&&c[2][new Date(d+'T00:00:00Z').getUTCDay()]);
}
function legs(trips,from,to,aliases){
  const id=x=>Object.hasOwn(aliases,x)?aliases[x]:x;
  const out=[];
  for(const trip of trips) for(let i=0;i<trip.events.length;i++){
    const a=trip.events[i]; if(id(a[0])!==from||!a[3]) continue;
    for(let j=i+1;j<trip.events.length;j++){
      const b=trip.events[j];
      if(id(b[0])===to&&b[4]&&a[2]>=0&&b[1]>=a[2]&&b[1]<1440)
        out.push({depart:a[2],arrive:b[1],trip:trip.id,route:trip.route,checkReservation:!!trip.checkReservation,board:a[0],alight:b[0]});
    }
  }
  return out.sort((a,b)=>a.depart-b.depart||a.arrive-b.arrive);
}
export function plan(data,{from,to,date,earliest,stay,mode='round-trip'}){
  const known=new Set((data.groups??data.stops).map(x=>x[0]));
  if(!['round-trip','one-way'].includes(mode)||from===to||!known.has(from)||!known.has(to)||!validDate(date)||!Number.isInteger(earliest)||earliest<0||earliest>1439||!Number.isInteger(stay)||stay<0||stay>720) return {status:'invalid',options:[]};
  if(date<data.from||date>data.to) return {status:'outside',options:[]};
  const trips=data.trips.filter(t=>active(data,t.service,date));
  if(!trips.length) return {status:'closed',options:[]};
  const aliases=data.aliases??{};
  const possibleOut=legs(trips,from,to,aliases), back=legs(trips,to,from,aliases);
  if(mode==='one-way'){
    const options=possibleOut.filter(x=>x.depart>=earliest).map(out=>({out,returns:[]}));
    return {status:options.length?'ok':possibleOut.length?'no-out':'no-pair',options};
  }
  if(!possibleOut.length&&!back.length) return {status:'no-pair',options:[]};
  const go=possibleOut.filter(x=>x.depart>=earliest);
  let bestShorterStay=null;
  const options=go.map(out=>{
    const sameDay=back.filter(r=>r.trip!==out.trip&&r.depart>=out.arrive);
    const last=sameDay.at(-1);
    if(last){
      const minutes=last.depart-out.arrive;
      if(!bestShorterStay||minutes>bestShorterStay.minutes||
        (minutes===bestShorterStay.minutes&&last.arrive<bestShorterStay.back.arrive)){
        bestShorterStay={out,back:last,minutes};
      }
    }
    return {out,returns:sameDay.filter(r=>r.depart>=out.arrive+stay)};
  }).filter(x=>x.returns.length);
  const status=options.length?'ok':!go.length?'no-out':!back.length?'no-return':'short';
  return status==='short'&&bestShorterStay ? {status,options,bestShorterStay} : {status,options};
}


export const sampleTrip=Object.freeze({from:'S014000000100100',to:'S014000001100100',date:'2026-12-16',earliest:480,stay:45,mode:'round-trip'});

// Search a bounded timetable: at most one change in each direction.
export function fastestConnection(data,q,direct=plan(data,q)){
  if(!['no-pair','no-out','no-return','short'].includes(direct.status)) return null;
  const trips=data.trips.filter(t=>active(data,t.service,q.date));
  const aliases=data.aliases??{}, ids=(data.groups??data.stops).map(x=>x[0]);
  const collect=(from,to)=>{
    const directLegs=legs(trips,from,to,aliases);
    const candidates=directLegs.map(x=>({depart:x.depart,arrive:x.arrive,steps:[x]}));
    for(const hub of ids){
      if(hub===from||hub===to)continue;
      const first=legs(trips,from,hub,aliases), second=legs(trips,hub,to,aliases);
      for(const a of first)for(const b of second){
        const mins=a.alight===b.board?8:15;
        if(a.trip===b.trip||b.depart<a.arrive+mins)continue;
        candidates.push({depart:a.depart,arrive:b.arrive,steps:[a,b],hub,wait:b.depart-a.arrive});
      }
    }
    return candidates;
  };
  const outward=collect(q.from,q.to);
  if(q.mode==='one-way'){
    const viable=outward.filter(x=>x.steps.length===2&&x.depart>=q.earliest);
    viable.sort((a,b)=>(a.arrive-a.depart)-(b.arrive-b.depart)||a.arrive-b.arrive);
    const out=viable[0];return out?{out,back:null,elapsed:out.arrive-out.depart,changes:1}:null;
  }
  const homeward=collect(q.to,q.from);
  let best=null;
  for(const out of outward){
    if(out.depart<q.earliest)continue;
    for(const back of homeward){
      if(out.steps.length+back.steps.length===2||back.depart<out.arrive+q.stay)continue;
      if(back.steps.some(b=>out.steps.some(a=>a.trip===b.trip)))continue;
      const elapsed=back.arrive-out.depart;
      const changes=out.steps.length+back.steps.length-2;
      if(!best||elapsed<best.elapsed||(elapsed===best.elapsed&&(changes<best.changes||(changes===best.changes&&back.arrive<best.back.arrive)))){
        best={out,back,elapsed,changes};
      }
    }
  }
  return best;
}

// Follow the published calendar and search no farther than two weeks ahead.
export const alternativeDays = 14;
function scheduledJourney(data,q,direct=plan(data,q)){
  if(direct.status==='ok'){
    const {out,returns}=direct.options[0], home=returns[0];
    const first={depart:out.depart,arrive:out.arrive,steps:[out]};
    const back=home?{depart:home.depart,arrive:home.arrive,steps:[home]}:null;
    return {out:first,back,elapsed:(back??first).arrive-first.depart,changes:0};
  }
  return fastestConnection(data,q,direct);
}

export function suggestAlternatives(data,q,direct=plan(data,q)){
  if(!['no-pair','no-out','no-return','short','closed'].includes(direct.status))return null;
  const round=q.mode!=='one-way';
  const sameDate=scheduledJourney(data,q,direct);
  if(sameDate)return {sameDate,outbound:null,next:null};
  const asOneWay={...q,mode:'one-way',stay:0};
  const outbound=round?scheduledJourney(data,asOneWay):null;
  let next=null,nextOneWay=null;
  const start=new Date(q.date+'T00:00:00Z');
  for(let i=1;i<=alternativeDays;i++){
    const date=new Date(+start+i*86400000).toISOString().slice(0,10);
    if(date>data.to)break;
    const journey=scheduledJourney(data,{...q,date});
    if(journey){next={date,journey};break;}
    if(round&&!outbound&&!nextOneWay){
      const trip=scheduledJourney(data,{...asOneWay,date});
      if(trip)nextOneWay={date,journey:trip};
    }
  }
  return {sameDate:null,outbound,next:next??nextOneWay};
}
