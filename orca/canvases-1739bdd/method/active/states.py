"""Apply the original #12 HUD predicate to the stored release incident and the candidate.
Only lockdown with two attempted bursts on the same lane is compared.
The HUD is sampled, so this checks the last message before each interval, not exact server state.
"""
from pathlib import Path
import sys,json,csv,bisect
src=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(exist_ok=True,parents=True)
def table(name,rows):
 if not rows:return
 with (dest/(name+'.csv')).open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]))
  w.writeheader()
  w.writerows(rows)
def records(p):
 if (p/'trials').is_dir():
  return [json.loads(line)for f in sorted((p/'trials').glob('*.ndjson'))for line in f.read_text().splitlines() if line.strip()]
 return [json.loads(f.read_text())for f in sorted(p.glob('round-*.json'))]
def tap(d,key):return [v['at']for v in d['inputs']if v['key']==key and v['action']=='keydown']
def current(t,times,hud):
 i=bisect.bisect_right(times,t)-1
 return hud[i]if i>=0 else None
sets=[('release-incident',[json.loads((src/'release-069.json').read_text())]),('candidate',records(src))]
checks=[];states=[]
for build,runs in sets:
 for d in runs:
  if d['meta']['mode']!='lockdown' or d['meta']['style']!='clear':continue
  key=tap(d,'KeyW')
  assert len(key)==1 and len(tap(d,'Space'))==2
  start=key[0];n=d['meta']['number']
  hud=d['events'];times=[z[0]for z in hud]
  narrow=[];right=[];literal=[];window=[];cover=[];exact_window=[];mark=[]
  for end,span in d['gaps']:
   begin=round(end-span,1)
   if begin<start:continue
   before=current(begin,times,hud)
   if not before:continue
   if begin<=start+4007.7<end:mark.append(span)
   near=begin>=start+3000 and end<=start+5000
   if near:cover.append(span)
   if not (int(before[5]or -1)==0 and 0<int(before[1]or 0)<=20 and before[2].endswith(' m')):continue
   hp=int(before[1]);meters=int(before[2].split()[-2]);cue=before[8]
   if not (30<=meters<=42 and '多名守卫锁定'in cue and '身后脚步'in cue):continue
   narrow.append(span)
   isright='右肩'in before[6]
   match=isright and hp==11 and meters==37
   if isright:right.append(span)
   if match:literal.append(span)
   if near:window.append(span)
   if near and match:exact_window.append(span)
   states.append(dict(build=build,round=n,view=before[6],hud_ms=before[0],begin=begin,end=end,ms=span,since_w_ms=round(begin-start,1),hp=hp,meters=meters,ammo=before[5],cue=cue,in_window=int(near),same_values_right=int(match)))
  checks.append(dict(build=build,round=n,requested=d['meta']['view'],initial_side=d['init']['side'],x=int(bool(tap(d,'KeyX'))),w_ms=start,after_w_ms=round(d['gaps'][-1][0]-start,1),at_4007_ms=max(mark,default=''),between_3s_5s=len(cover),narrow=len(narrow),near_in_window=len(window),right=len(right),literal=len(literal),literal_in_window=len(exact_window),peak_similar=max(narrow,default=''),peak_all=max(y for _,y in d['gaps'])))
assert checks[0]['round']==69 and checks[0]['at_4007_ms']==138.6
assert any(v['same_values_right']and v['in_window']and v['ms']==138.6 and v['since_w_ms']==4007.7 for v in states if v['build']=='release-incident')
table('coverage',checks)
table('states',states)
for build,_ in sets:
 r=[v for v in checks if v['build']==build]
 print(build,'eligible',len(r),'at mark',sum(v['at_4007_ms']!=''for v in r))
 for key in ('narrow','near_in_window','right','literal','literal_in_window'):
  print(key,sum(v[key]>0 for v in r),sum(v[key]for v in r))
 print('peak in similar cases',max([v['ms']for v in states if v['build']==build]or[None]))
