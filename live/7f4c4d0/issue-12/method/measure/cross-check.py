import sys,json,csv,math,glob,re,pathlib,collections
from pathlib import Path
def get(path):
 return json.loads(path.read_text())
def export(path,rows):
 with path.open('w',encoding='utf-8-sig')as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def p95(nums):return sorted(nums)[math.ceil(len(nums)*.95)-1]
def number(s):return int(s.replace(',',''))
out=Path('proof')
batch=sys.argv[1]if len(sys.argv)>1 else 'survey'
src=Path('measure/raid/prod')/batch
live=[];notes=[];prev=0
for f in sorted(src.glob('round-*.json')):
 d=get(f);row=d['debrief'];lbl=row['caption']
 won=lbl=='撤离成功'
 n=d['meta']['number']
 series=d.get('exitFrames',[])
 last=float(series[-1][1].strip('%')) if series else None
 guessed=round(3*(1-last/100),4)if series else None
 text=row['manifest'];msg=bool(re.search('还差|最后一刻',text))
 reported=re.search(r'约 ([0-9.]+) 秒',text)
 shown=float(reported[1])if reported else 0 if msg else None
 before=number(d['balanceBefore']);after=number(d['balanceAfter'])
 value=number(row['value'])
 assert before==prev,(n,before,prev)
 assert after==before+(value if won else 0),(n,after,before,value)
 assert d['events'][0][1]=='100' and d['events'][0][3]=='0'
 assert (won and '存入' in text)or(not won and '资产不变' in text),(n,text)
 if msg:
  assert not won and (src/(f.stem+'-margin.jpg')).is_file()
  if not series or abs(guessed-shown)>.15:notes.append([n,shown,guessed])
 elif not won and series:notes.append([n,'review loss after exit',guessed])
 prev=after
 live.append(dict(round=n,**{k:v for k,v in d['meta'].items()if k!='number'},caption=lbl,cargo=value,before=before,after=after,meter_pct=last,estimated_s=guessed,shown_s=shown,manifest=text,advice=row.get('loss','').replace('\n',' · '),max_ms=max(i[1]for i in d['gaps'])))
export(out/(batch+'-ledger.csv'),live)
print('settlements',len(live),dict(collections.Counter(d['caption'] for d in live)),'hold',sum(r['shown_s'] is not None for r in live),'issues',notes,'balance',prev)
print('hold details',[(r['round'],r['meter_pct'],r['shown_s'],r['estimated_s'])for r in live if r['shown_s']!=None])
if (src/'result.json').exists():assert len(live)==get(src/'result.json')['rounds']
