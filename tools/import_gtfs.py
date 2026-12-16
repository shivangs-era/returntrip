import csv, io, json, zipfile, hashlib, sys
from pathlib import Path

import math, unicodedata
def group_stops(stops, used, radius=90):
    names={}
    for x in sorted(stops,key=lambda x:x.get('stop_id','')):
        if x['stop_id'] in used:
            n=unicodedata.normalize('NFKC',x['stop_name']).strip()
            names.setdefault(n,[]).append(x)
    groups=[]; aliases={}
    def dist(a,b):
        lat1,lon1,lat2,lon2=map(math.radians,map(float,[a['stop_lat'],a['stop_lon'],b['stop_lat'],b['stop_lon']]))
        return 6371000*math.hypot(lat2-lat1,(lon2-lon1)*math.cos((lat1+lat2)/2))
    for n,rows in names.items():
        clusters=[]
        for a in rows:
            c=next((xs for xs in clusters if all(dist(a,b)<=radius for b in xs)),None)
            if c is None: clusters.append([a])
            else: c.append(a)
        for i,xs in enumerate(clusters):
            id=xs[0]['stop_id']; label=n+(f' ({i+1})' if len(clusters)>1 else '')
            groups.append([id,label])
            for x in xs: aliases[x['stop_id']]=id
    return groups,aliases


MAX_ZIP=8_000_000
MAX_FILES=60
MAX_TOTAL=32_000_000
MAX_MEMBER=10_000_000
p=Path(sys.argv[1])
with p.open('rb') as fp:
    source=fp.read(MAX_ZIP+1)
if len(source)>MAX_ZIP: raise ValueError('Compressed feed exceeds size limit')
with zipfile.ZipFile(io.BytesIO(source)) as z:
    members=z.infolist()
    if not members or len(members)>MAX_FILES: raise ValueError('Invalid ZIP entry count')
    if sum(x.file_size for x in members)>MAX_TOTAL: raise ValueError('Expanded feed exceeds total size limit')
    files={i.filename: i for i in members}
    if len(files)!=len(members): raise ValueError('Duplicate ZIP member')
    if any(x.file_size>MAX_MEMBER or x.flag_bits&1 for x in members): raise ValueError('Large or encrypted ZIP member')
    def rows(n, required=True):
        if n not in files and not required: return []
        info=files[n]
        with z.open(info) as raw:
            payload=raw.read(MAX_MEMBER+1)
        if len(payload)>MAX_MEMBER: raise ValueError('Expanded member exceeds size limit')
        return list(csv.DictReader(io.StringIO(payload.decode('utf-8-sig'), newline='')))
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
route_names={i['route_id']:i['route_long_name'] or i['route_short_name'] for i in routes if sys.argv[2]=='all' or i['route_id']==sys.argv[2]}
local_route_ids={'R014000002','R014000004','R014000008','R014000010','R014000012'}
assert agency['agency_timezone']=='Asia/Tokyo'
tt={x['trip_id']:[] for x in trips if x['route_id'] in route_names}
for x in times:
    if x['trip_id'] in tt: tt[x['trip_id']].append(x)
def minute(v):
    h,m,s=map(int,v.split(':')); assert 0<=h<48 and 0<=m<60 and s==0
    return h*60+m
def event(x):
    return [x['stop_id'],minute(x['arrival_time']),minute(x['departure_time']),x.get('pickup_type','0') in ('','0'),x.get('drop_off_type','0') in ('','0')]
mapped=[{'id':x['trip_id'],'service':x['service_id'],'route':x['route_id'],'checkReservation':x['route_id'] in local_route_ids,'headsign':x.get('trip_headsign',''),'events':[event(y) for y in sorted(tt[x['trip_id']],key=sort)]} for x in trips if x['trip_id'] in tt]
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
groups, aliases=group_stops(stops,used)
assert set(aliases)==used
points={}
for x in stops:
    if x['stop_id'] not in used: continue
    lat,lon=float(x['stop_lat']),float(x['stop_lon'])
    if not (40.0<=lat<=46.0 and 139.0<=lon<=146.5): raise ValueError('Stop coordinate outside the expected region')
    points[x['stop_id']]=[lat,lon]
o={'name':'Saroma Community Bus','routes':route_names,'groups':groups,'aliases':aliases,'boardingPoints':points,'agency':agency['agency_name'],'from':fmt(info['feed_start_date']),'to':fmt(info['feed_end_date']),'version':info.get('feed_version'),'hash':hashlib.sha256(source).hexdigest(),'stops':[[x['stop_id'],x['stop_name']] for x in stops if x['stop_id'] in used],'trips':mapped,'calendar':{x['service_id']:[fmt(x['start_date']),fmt(x['end_date']),[x[d]=='1' for d in ('sunday','monday','tuesday','wednesday','thursday','friday','saturday')]] for x in cal if x['service_id'] in services},'overrides':overrides}
assert len(o['stops'])==len(used)
Path(sys.argv[3]).write_text(json.dumps(o,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Packaged',o['name'],len(mapped),'trips',len(used),'stops',o['from'],o['to'],o['hash'])

