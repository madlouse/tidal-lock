import gzip
def counters(path):
 # Public archives use gzip; a fresh, isolated measurement writes raw CSV.
 return gzip.open(path,'rt') if path.exists() else path.with_suffix('').open()
import xml.sax.saxutils as util
from pathlib import Path
import json,csv,math
root=Path('measure/traced/gameB')
times=json.loads((root/'times-2.json').read_text())['clockTimes']
r=json.loads((root/'auto-2.json').read_text())
meta=json.loads((root/'slots-2.json').read_text())
raw=list(csv.DictReader(counters(root/'counts-2.csv.gz')))
left,right=4380,4780
W,H=1290,735
lo,hi=210,1220
x=lambda t:lo+(hi-lo)*(t-left)/(right-left)
slate='#52687a';text='#14283a';blue='#1965ae';teal='#087e76';red='#b03619'
svg=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="title desc"><title id="title">试射 B 第 2 轮，画面与进程时间线</title><desc id="desc">显示链路的回调继续，场景更新间隔 78.1 和 41.2 毫秒，缓冲交换调用间隔 105.732 毫秒。两进程的页面调入与其重合，不能据此断定原因。</desc><style>text{{font-family:system-ui, "PingFang SC",sans-serif;font-variant-numeric:tabular-nums}}</style>']
def box(x,y,w,h,color,rad=0):
 svg.append(f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" rx="{rad}" fill="{color}"/>')
def label(xx,y,txt,size=17,color=text,weight=450,align='start'):
 svg.append(f'<text x="{xx:.1f}" y="{y}" font-weight="{weight}" font-size="{size}" fill="{color}" text-anchor="{align}">{util.escape(str(txt))}</text>')
box(0,0,W,H,'#fafcfd')
label(42,51,'同一段 400 毫秒内，哪一步停了？',30,text,720)
label(42,86,'潮汐禁区  /  c4329b1 本地构建     ·     自动档 B 第 2 轮     ·     Mac mini M4     ·     Chrome 159     ·     120 Hz',18,slate)
box(42,108,1206,1,'#d5dfe6')
label(42,148,'试射计时（ms）',16,slate,570)
box(x(4515.5),167,x(4646.335)-x(4515.5),443,'#fff0e7',4)
for t in range(4400,4781,50):
 box(x(t),163,1,446,'#dce4eb')
 label(x(t),148,t,15,slate,500,'middle')
def channel(y,name,ticks,mode=False):
 label(42,y+6,name,18,text,590)
 box(lo,y-1,hi-lo,2,'#c8d7e1')
 for a,b in zip(ticks,ticks[1:]):
  if a<left or b>right or b-a<=25:continue
  box(x(a)+1,y-18,x(b)-x(a)-2,36,'#fff8f5',3)
  box(x(a)+1,y+15,x(b)-x(a)-2,3,red)
  label((x(a)+x(b))/2,y+5,f'{b-a:.1f} ms',16,red,670,'middle')
 for t in ticks:
  if left<=t<=right:box(x(t)-1.3,y-10,2.6,20,teal if mode else blue,1)
channel(196,'显示链路回调',times['macLink'],True)
channel(258,'场景更新',[a for a,v in r['gaps']])
channel(320,'合成绘制调用',times['drawSwap'])
channel(382,'缓冲交换调用',times['gpuSwap'])
label(42,453,'内存页面调入',18,text,600)
label(220,453,'每根柱对应相邻两次采样的计数差。柱高共用 0–80 次刻度。',16,slate)
def proc(role,y,name,col):
 k=next('r'+str(slot['slot'])+'_pageins'for slot in meta['roles']if slot['role']==role)
 box(lo,y,hi-lo,1,'#becfda')
 label(42,y-14,name,17,text,580)
 for a,b in zip(raw,raw[1:]):
  s=max(left,float(a['epoch_ms'])-meta['epoch'])
  e=min(right,float(b['epoch_ms'])-meta['epoch'])
  if e-s<.8:continue
  val=int(b[k])-int(a[k])
  if val:
   assert 0<=val<=80
   box(x(s)+1,y-val*.7,x(e)-x(s)-2,val*.7,col,1)
   if val>=40:label((x(s)+x(e))/2,y-val*.7-5,val,13,col,650,'middle')
proc('page',533,'渲染进程',blue)
proc('GPU',607,'GPU 进程',teal)
label(42,659,'两次场景更新间隔分别为 78.1 和 41.2 ms。同期缓冲交换调用相隔 105.7 ms，显示链路仍有回调。',19,text,600)
label(42,697,'竖线为一次回调或更新。上方各行取自不同环节，时间不可相加。进程计数与停顿同期出现，尚不能确定因果。',17,slate)
svg.append('</svg>')
Path('proof/trace.svg').write_text('\n'.join(svg))
