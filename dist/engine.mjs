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
function legs(trips,from,to){
  const out=[];
  for(const trip of trips) for(let i=0;i<trip.events.length;i++){
    const a=trip.events[i]; if(a[0]!==from||!a[3]) continue;
    for(let j=i+1;j<trip.events.length;j++){
      const b=trip.events[j];
      if(b[0]===to&&b[4]&&a[2]>=0&&b[1]>=a[2]&&b[1]<1440)
        out.push({depart:a[2],arrive:b[1],trip:trip.id});
    }
  }
  return out.sort((a,b)=>a.depart-b.depart||a.arrive-b.arrive);
}
export function plan(data,{from,to,date,earliest,stay}){
  const known=new Set(data.stops.map(x=>x[0]));
  if(from===to||!known.has(from)||!known.has(to)||!validDate(date)||!Number.isInteger(earliest)||earliest<0||earliest>1439||!Number.isInteger(stay)||stay<0||stay>720) return {status:'invalid',options:[]};
  if(date<data.from||date>data.to) return {status:'outside',options:[]};
  const trips=data.trips.filter(t=>active(data,t.service,date));
  if(!trips.length) return {status:'closed',options:[]};
  const go=legs(trips,from,to).filter(x=>x.depart>=earliest), back=legs(trips,to,from);
  const options=go.map(out=>{
    const returns=back.filter(r=>r.depart>=out.arrive+stay);
    return {out,returns};
  }).filter(x=>x.returns.length);
  return {status:options.length?'ok':!go.length?'no-out':!back.length?'no-return':'short',options};
}

