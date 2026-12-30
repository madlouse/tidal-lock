"""Read the digital game sound-effects bus. Capture is not hardware audio latency."""
import json,math,array,subprocess,sys
from pathlib import Path
d=Path(sys.argv[1])
record=json.loads((d/'sound.json').read_text())
raw=d/'trial.webm'
meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,channels,sample_rate','-of','json',str(raw)]))
assert len(meta['streams'])==1 and meta['streams'][0]['codec_type']=='audio'
hz=int(meta['streams'][0]['sample_rate'])
channels=int(meta['streams'][0]['channels'])
samples=array.array('f',subprocess.check_output(['ffmpeg','-v','error','-i',str(raw),'-f','f32le','-']))
if sys.byteorder!='little':samples.byteswap()
assert all(map(math.isfinite,samples))
def db(mag):
 if mag>0:return round(20*math.log10(mag),2)
def measure(name,a,b):
 t=samples[max(0,int(a*hz/1000))*channels:int(b*hz/1000)*channels]
 rms=math.sqrt(sum(v*v for v in t)/len(t))
 return {'name':name,'t0_ms':round(a,1),'t1_ms':round(b,1),'rms_dbfs':db(rms),'sample_peak_dbfs':db(max(map(abs,t))),'over_unity_samples':sum(abs(v)>1 for v in t)}
duration=len(samples)*1000/channels/hz
assert duration>record[-1]['ms']-200
full=measure('all',0,duration)
windows=[]
for row in record:
 if row['name'].endswith('-trigger'):
  # Approximate 650 ms per group. Includes target reactions and weapon action.
  point=row['ms']
  windows.append(measure(row['gun'],point-40,point+610))
assert len(windows)==3 and all(t['rms_dbfs']is not None and t['rms_dbfs']>-60 for t in windows)
print(json.dumps(dict(stream=meta['streams'][0],full=full,trigger_windows=windows),indent=2))
