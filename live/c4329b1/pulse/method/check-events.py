from pathlib import Path
from tempfile import TemporaryDirectory
import csv,json,subprocess,shutil,sys
root=Path(__file__).resolve().parents[1]
def read(path):
 return list(csv.DictReader(path.open(encoding='utf-8-sig')))
with TemporaryDirectory()as temp:
 for folder,script,nruns in [('pulse','pulse-stat.py',9),('radio','guard-stats.py',12)]:
  orig=root/folder
  copy=Path(temp)/folder
  copy.mkdir()
  for f in orig.glob('*.json'):shutil.copyfile(f,copy/f.name)
  proc=subprocess.run([sys.executable,str(root/'method'/script),str(copy)],capture_output=True,text=True)
  assert proc.returncode==0,proc.stderr
  assert sorted(f.name for f in orig.glob('*.csv'))==sorted(f.name for f in copy.glob('*.csv'))
  for f in sorted(copy.glob('*.csv')):
   a=read(f);b=read(orig/f.name)
   assert a==b,f
   print(folder,f.name,len(a))
  scans=sorted(copy.glob('*-clock.json' if folder=='pulse'else '*-*-*.json'))
  assert len(scans)==nruns
  for file in scans:
   sample=json.loads(file.read_text())
   assert sample['loss']is False and sample['anchorSpread_ms']<=5
   assert all(len(stamps)>100 and all(b>a for a,b in zip(stamps,stamps[1:])) for stamps in sample['times'].values())
   assert all(v==1 for v in sample['threads'].values())
   assert 'gpuSwap' in sample['times'] and 'drawSwap'in sample['times']
   if folder=='radio':
    assert sample['requested']==sample['run'].split('-')[0]
    assert sample['endCall']is not None
    assert 0<sample['cue']<sample['endCall']<=sample['scene'][-1][0]
    if sample['run'].endswith('-rush'):
     assert sample['turn']is None and sample['sent']is not None
     assert 1400<sample['sent']-sample['cue']<1800
    if sample['run'].endswith('-cover'):
     assert sample['sent']is None and sample['cue']<sample['turn']<sample['endCall']
     assert sample['scene'][-1][0]-sample['cue']>=2000

    assert not sample['interrupted'] and sample['cue']is not None
    assert all(row[1:]==['visible',True]for row in sample['state'])
    assert sample['view']==('first' if '-first-'in sample['run']else 'shoulder')
   else:assert sample['initialState'][:2]==['visible',True]and not sample['otherStates']
  print(folder,'events OK',len(scans))
