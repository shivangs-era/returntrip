"""Check the allowlisted Saroma feed without changing the bundled timetable."""
import argparse
import datetime as dt
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT=Path(__file__).resolve().parents[1]
URL='https://ckan.hoda.jp/dataset/24d1dd70-5395-4d6b-b41f-0d83e8eabdb9/resource/be66e348-db27-423f-8668-8b90b828c871/download/saromacho_com.zip'
MAX_ZIP=8_000_000
JST=dt.timezone(dt.timedelta(hours=9))
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def validate(data):
    start,end=map(dt.date.fromisoformat,(data['from'],data['to']))
    if not start<=end or not data['trips'] or not data['groups']:
        raise ValueError('Invalid feed coverage or empty routes')
    points=data['boardingPoints']
    if set(points)!={row[0] for row in data['stops']}:
        raise ValueError('Feed is missing boarding coordinates')
    return start,end

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    src=parser.add_mutually_exclusive_group()
    src.add_argument('--fetch',action='store_true',help='Fetch only the allowlisted official URL')
    src.add_argument('--zip',type=Path,help='Check a local copy of a trusted candidate ZIP')
    parser.add_argument('--candidate',type=Path,help='Write a new review file, never the production snapshot')
    args=parser.parse_args()
    if args.candidate and not (args.fetch or args.zip):
        parser.error('Candidate output needs --fetch or --zip')
    current=json.loads((ROOT/'dist/saroma-202612.json').read_text(encoding='utf-8'))
    _,end=validate(current)
    with tempfile.TemporaryDirectory(prefix='saroma-review-') as tmp:
        tmp=Path(tmp); path=tmp/'feed.zip'; converted=tmp/'candidate.json'
        if args.fetch:
            with build_opener(NoRedirect()).open(Request(URL,headers={'User-Agent':'ReturnTrip-feed-check/1'}),timeout=12) as response:
                if response.geturl()!=URL:
                    raise ValueError('Unexpected feed URL')
                data=response.read(MAX_ZIP+1)
            if len(data)>MAX_ZIP:
                raise ValueError('Downloaded archive exceeds size limit')
            path.write_bytes(data)
        if args.zip or args.fetch:
            subprocess.run([sys.executable,str(ROOT/'tools/import_gtfs.py'),str(args.zip or path),'all',str(converted)],check=True,timeout=20)
            candidate=json.loads(converted.read_text(encoding='utf-8'));start,new_end=validate(candidate)
            if args.candidate:
                with args.candidate.open('x',encoding='utf-8') as out:
                    out.write(converted.read_text(encoding='utf-8'))
            if candidate['hash']!=current['hash']:
                print(f'NOTICE: Updated source {start} to {new_end}; review changes and rerun route tests before replacing the snapshot.')
            else:
                print('Source ZIP unchanged.')
    days=(end-dt.datetime.now(JST).date()).days
    if days<0:
        raise SystemExit(f'Bundled timetable expired on {end} JST.')
    if days<=30: print(f'NOTICE: Timetable expires in {days} days.')
    print(f'Bundled feed valid through {end} JST.')

if __name__=='__main__':
    main()
