"""Generate two static charts from the local controls and the traced release build."""
from pathlib import Path
from xml.sax.saxutils import escape
import csv,json,sys
root=Path(__file__).resolve().parent.parent
dest=Path(sys.argv[1]) if len(sys.argv)>1 else root
def read(name):return json.loads((root/name).read_text())
def rows(name):return list(csv.DictReader((root/name).open(encoding='utf-8-sig')))
ink='#102d38'; muted='#486372';old='#994215';fix='#006d67';blue='#1e518a';grid='#dae5e8';a=[]
def start(height,title):
 a.clear()
 a.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="{height}" viewBox="0 0 1080 {height}" role="img">')
 a.append('<title>'+escape(title)+'</title><rect width="100%" height="100%" fill="#ffffff"/>')
 a.append('<g font-family="Arial, PingFang SC, Microsoft Yahei, Noto Sans CJK SC, sans-serif">')
def save(filename):
 a.append('</g></svg>')
 p=dest/filename
 p.parent.mkdir(exist_ok=True,parents=True)
 p.write_text('\n'.join(a)+'\n')
def line(x,y,x2,y2,c=grid,w=1):
 a.append(f'<path d="M{x:.2f} {y:.2f}L{x2:.2f} {y2:.2f}" fill="none" stroke="{c}" stroke-width="{w}"/>')
def txt(x,y,t,size=18,c=ink,weight=400,align='start'):
 a.append(f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" font-weight="{weight}" text-anchor="{align}" fill="{c}">{escape(str(t))}</text>')
def rect(x,y,w,h,c,rx=2):
 a.append(f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" rx="{rx}" fill="{c}"/>')
def dot(x,y,c):
 a.append(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="5" fill="white" stroke="{c}" stroke-width="3"/>')
def hero(k,title):
 txt(36,36,k,16,fix,700)
 txt(36,78,title,30,ink,700)
 line(36,100,1044,100)
def recovery():
 series=[]
 for tag,label,col in [('oldLong','旧版',old),('fixLong','候选',fix)]:
  r=[z for z in rows('control/checkpoints.csv') if z['group']==tag]
  control=read('control/'+tag+'/counts.json')
  seq=[(n['i'],n['nodes'])for n in control if n['step']=='gc2' and n['i']]
  assert seq==[(int(z['round']),int(z['nodes']))for z in r]
  assert [n[0]for n in seq]==[4,12,24,36,48,60,72]
  assert all(250<=n[1]<=340 for n in seq)
  retained=read('control/'+tag+'/detached.json')['groups'].get('CANVAS#world',{}).get('roots',0)
  series.append((seq,label,col,retained))
 start(474,'相同 72 局封锁进退，两版回收后节点与旧画布数量')
 hero('TIDAL LOCK    /    QA 40     ·     MAC MINI M4','连续退出 72 局，旧版逐局多留一个节点')
 txt(36,135,'两次主动回收后的节点总数',18,ink,600)
 txt(776,135,'末局仍被引用的旧画布',18,ink,600)
 line(738,120,738,392)
 x=lambda r:90+(r-4)*7.8
 y=lambda n:360-(n-250)*2.1
 for n in (260,280,300,320,340):
  line(88,y(n),x(72),y(n))
  txt(72,y(n)+6,n,16,muted,400,'end')
 for n,_ in series[0][0]:txt(x(n),388,n,16,muted,400,'middle')
 txt(702,388,'局',16,muted,400,'end')
 for j,(seq,name,tint,count)in enumerate(series):
  for (r,v),(s,w) in zip(seq,seq[1:]):line(x(r),y(v),x(s),y(w),tint,3)
  for r,v in seq:dot(x(r),y(v),tint)
  txt(x(72)+17,y(seq[-1][1])+6,f'{name} {seq[-1][1]}',18,tint,700)
  top=164+110*j
  rect(771,top,273,96,['#fcf3ec','#eaf6f3'][j],8)
  txt(790,top+53,name,19,tint,600)
  txt(959,top+65,count,46,tint,700,'end')
  txt(975,top+59,'张',17,tint)
 line(36,413,1044,413)
 txt(36,448,'两组均为本地生产构建。每个检查点都有 153 个连接中的页面元素和 43 个 JS 监听器。',17,muted)
 save('control/recovery.svg')
def trace():
 folder='traced/data/baseC/'
 markers=read(folder+'details-3.json')
 ev=read(folder+'times-3.json')
 xkey=next(z['t']for z in markers['actions']if z['key']=='KeyX'and z['action']=='keydown')
 original=read(folder+'auto-3.json')
 s0,s1=9000,9500
 start(534,'旧版自动第三轮，同一时间窗内的场景、页面、合成与缓冲交换调用间隔')
 hero('TIDAL LOCK    /    QA 12     ·     BASE C / 03','同一段停顿，在不同环节出现的时间有偏移')
 x=lambda ms:195+(ms-s0)*1.424
 for time in range(s0,s1+1,100):
  line(x(time),159,x(time),444)
  txt(x(time),142,f'{time/1000:.1f} s',16,muted,400,'middle')
 txt(1025,142,'最长间隔',16,muted,600,'end')
 channels=[]
 channels.append(('场景更新',original['gaps'],old))
 channels.append(('页面动画回调',markers['series']['raf'],blue))
 for key,label in [('drawSwap','合成提交'),('gpuSwap','GPU 缓冲交换'),('macLink','显示链路回调')]:
  stamps=ev['clockTimes'][key]
  channels.append((label,[(t,round(t-p,3))for p,t in zip(stamps,stamps[1:])],fix if key=='macLink'else blue))
 for j,(label,gaps,col)in enumerate(channels):
  row=231+j*48
  txt(36,row+6,label,18,ink,500)
  line(x(s0),row,x(s1),row,grid,2)
  visible=[(t,v)for t,v,*_ in gaps if t>s0 and t-v<s1]
  t,v=max(visible,key=lambda z:z[1])
  if j==0:assert v==124.5
  for end,duration in visible:
   if duration>25:
    left=max(s0,end-duration);right=min(s1,end)
    rect(x(left),row-11,max(1,x(right)-x(left)-2),22,col if end==t else '#a2b7c2',3)
   elif j!=1 and s0<=end<=s1:line(x(end),row-7,x(end),row+7,col,2)
  txt(1036,row+6,f'{v:.1f} ms',18,col,700,'end')
 line(x(xkey),185,x(xkey),443,old,1.6)
 txt(x(xkey)+7,181,f'X 按下  {xkey:.1f} ms',16,old,600)
 line(36,455,1044,455)
 txt(36,485,'色块标出超过 25 ms 的间隔，短竖线表示其它采样终点。页面动画行只采集至少 25 ms 的间隔。',17,muted)
 txt(36,514,'右列取与本窗口重叠的最长完整间隔。各行不可累加，缓冲交换调用间隔不代表 GPU 工作时长。',17,muted)
 save('traced/timing.svg')
recovery()
trace()
