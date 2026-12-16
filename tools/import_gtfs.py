import csv, io, json, zipfile, hashlib, sys
from pathlib import Path
p=Path(sys.argv[1]); source=p.read_bytes()
with zipfile.ZipFile(io.BytesIO(source)) as z:
    files={i.filename: i for i in z.infolist()}
    def rows(n, required=True):
        if n not in files and not required: return []
        info=files[n]
        if info.file_size>10_000_000: raise ValueError("Feed member too large")
        return list(csv.DictReader(io.StringIO(z.read(info).decode('utf-8-sig'), newline='')))
    stops=rows('stops.txt'); routes=rows('routes.txt'); trips=rows('trips.txt'); times=rows('stop_times.txt')
    cal=rows('calendar.txt',False); exc=rows('calendar_dates.txt',False)
    info=rows('feed_info.txt')[0]; agency=rows('agency.txt')[0]
sort=lambda s:int(s['stop_sequence'])
if len(sys.argv)<3:
    from collections import Counter
    print({x:info[x] for x in info}); print(agency);print(Counter(t['route_id'] for t in trips))
    for i in routes: print(i)
    print([(s['stop_id'],s['stop_name']) for s in stops][:75]); print('calendar',cal[:8]); print('exceptions',exc[:10])
    sys.exit()
route=next(i for i in routes if i['route_id']==sys.argv[2])
assert agency['agency_timezone']=='Asia/Tokyo'
tt={x['trip_id']:[] for x in trips if x['route_id']==route['route_id']}
for x in times:
    if x['trip_id'] in tt: tt[x['trip_id']].append(x)
def minute(v):
    h,m,s=map(int,v.split(':')); assert 0<=h<48 and 0<=m<60 and s==0
    return h*60+m
def event(x):
    return [x['stop_id'],minute(x['arrival_time']),minute(x['departure_time']),x.get('pickup_type','0') in ('','0'),x.get('drop_off_type','0') in ('','0')]
mapped=[{'id':x['trip_id'],'service':x['service_id'],'headsign':x.get('trip_headsign',''),'events':[event(y) for y in sorted(tt[x['trip_id']],key=sort)]} for x in trips if x['trip_id'] in tt]
assert mapped and all(len(x['events'])>=2 for x in mapped)
for t in mapped:
    e=t['events']; assert all(x[1]<=x[2] for x in e) and all(a[2]<=b[1] for a,b in zip(e,e[1:]))
used={y[0] for x in mapped for y in x['events']}; services={x['service'] for x in mapped}
fmt=lambda x:f'{x[:4]}-{x[4:6]}-{x[6:]}'
overrides={}
for x in exc:
    if x['service_id'] not in services: continue
    k=fmt(x['date']); d=overrides.setdefault(k,{})
    assert x['service_id'] not in d and x['exception_type'] in ('1','2')
    d[x['service_id']]=x['exception_type']=='1'
o={'name':route['route_long_name'] or route['route_short_name'],'agency':agency['agency_name'],'from':fmt(info['feed_start_date']),'to':fmt(info['feed_end_date']),'version':info.get('feed_version'),'hash':hashlib.sha256(source).hexdigest(),'stops':[[x['stop_id'],x['stop_name']] for x in stops if x['stop_id'] in used],'trips':mapped,'calendar':{x['service_id']:[fmt(x['start_date']),fmt(x['end_date']),[x[d]=='1' for d in ('sunday','monday','tuesday','wednesday','thursday','friday','saturday')]] for x in cal if x['service_id'] in services},'overrides':overrides}
assert len(o['stops'])==len(used)
Path(sys.argv[3]).write_text(json.dumps(o,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Packaged',o['name'],len(mapped),'trips',len(used),'stops',o['from'],o['to'],o['hash'])

