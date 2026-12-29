// Join a fixed-clock capture back to its inputs, including the frames
// between shots. Can also be run against an individual low-quality take.
import {strict as assert} from 'node:assert'
import {readFile, readdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {createGame,step} from '../src/sim.js'
import {riseAt} from '../src/footing.js'
import {missedBy} from '../src/sights.js'
import {ROLE_LABEL,weapon} from '../src/weapons.js'
import {takes} from '../tests/scenarios.js'

function checkAngle(actual,expected,message){
  if(expected==null)assert.equal(actual,null,message)
  else assert.ok(actual!=null && Math.abs(expected-actual)<.00006,message)
}

// Browser and Node trigonometric functions can differ in the last bit.
function same(a,b,label){
  if(typeof b==='number' && (!Number.isInteger(b) || !Number.isInteger(a))){
    assert.ok(typeof a==='number' && Math.abs(a-b)<1e-11,label+' '+a+' vs '+b)
  }else if(b && typeof b==='object'){
    assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),label)
    for(const k of Object.keys(b))same(a[k],b[k],label+'.'+k)
  }else assert.equal(a,b,label)
}

// Project independently of the HUD. Clip coordinates are column-major.
function marker(shot,{clip:m,scoped},width,height) {
  const {x,y,z}=shot
  const [u,v,a,w]=[0,1,2,3].map(j=>x*m[j]+y*m[j+4]+z*m[j+8]+m[j+12])
  if(w<=0 || Math.abs(a)>w || Math.abs(u)>=w || Math.abs(v)>=w)return
  if(scoped && Math.hypot(width*u,height*v)>w*.91*height)return
  return [(1+u/w)*width/2,(1-v/w)*height/2]
}

export async function readTake(dir,width){
  const {script:name,fps,capture,report,track}=JSON.parse(await readFile(join(dir,'input.json')))
  width??=capture?.width??1280
  assert.ok(Number.isInteger(width) && width>0)
  const spec=takes[name]
  const game=createGame(1,spec.seed,spec),p=game.players[0]
  const frames=[],shots=[]
  if(capture){
    assert.deepEqual([capture.width,capture.height],[width,width*9/16])
    assert.ok([1,2].includes(capture.dpr??1))
    assert.equal(capture.rendered.length,2)
    assert.ok(capture.rendered.every(v=>v>0))
    assert.ok(!capture.low || !capture.antialias)
  }
  const stats={name,capture,frames:report.length,rounds:0,received:0,misses:0,both:0,markerFrames:0,maxError:0}
  const files=await readdir(dir)
  if(name==='lag')assert.ok([5,8,12,15,20,24,30,60,120].includes(fps),'review frame rate')
  else assert.equal(fps,30)
  assert.equal(report.length,Math.round(spec.seconds*fps))
  const format=files.includes('00000.png')?'png':'jpg'
  const images=files.filter(f=>/^[0-9]{5}\.(?:jpg|png)$/.test(f)).sort()
  assert.deepEqual(images,report.map((_,i)=>String(i).padStart(5,'0')+'.'+format),
    'Missing, duplicate or mixed-format frames in '+name)
  const guards=new Map(game.bots.map(b=>[b.id,ROLE_LABEL[b.role]]))
  let id=0,tick=0,hurt,miss,hit,until,receipt,receiptAt,missed
  for(const [n,r] of report.entries()){
    const at=name+' '+n
    assert.equal(r.n,n,at)
    while(tick<Math.round(n*60/fps))step(game,[spec.input(++tick/60)])
    const events=game.events.filter(e=>e.id>id)
    same(r.events,JSON.parse(JSON.stringify(events)),at+' events')
    for(const k of ['x','z','hp','weapon','mag','cycle','swap','reload'])same(r[k],p[k],at+' '+k)
    assert.ok(r.cam?.clip?.length===16 && r.cam.fov>0,at+' camera')
    const t=game.time
    for(const e of events){
      id=e.id
      if(e.type!=='shot')continue
      if(e.who===0){
        stats.rounds++
        const distance=Math.hypot(e.x-e.fromX,e.z-e.fromZ,e.y-e.fromY)
        shots.push({n,id:e.weapon,mag:r.mag,target:guards.get(e.target),damage:e.damage,head:e.head,kill:e.kill,
          hit:e.hit,m:e.hit==='air'?null:+distance.toFixed(1)})
        if(e.target!=null){
          receipt=hit=e
          receiptAt=t
          missed=false
          // Capture records the short cross. The separate text fades longer.
          until=t+.098
        }else{
          hit=null
          missed=true
        }
      }else{
        const bearing={t,yaw:Math.atan2(e.fromX-p.x,p.z-e.fromZ)}
        if(e.target===0){hurt=bearing;stats.received++}
        else if(missedBy(e,p,riseAt(p,game))<1.6){miss=bearing;stats.misses++}
      }
    }
    const escaped=p.status==='escaped'
    assert.equal(r.finish,escaped?'撤离成功':undefined,at+' debrief')
    const injury=!escaped && hurt && (p.hp===0 || t-hurt.t<.53)?hurt.yaw-p.yaw:null
    const pass=!escaped && p.hp>0 && miss && t-miss.t<=.35?miss.yaw-p.yaw:null
    checkAngle(r.hitAngle,injury,at+' injury')
    checkAngle(r.passAngle,pass,at+' near miss')
    if(injury!=null && pass!=null)stats.both++
    // The end vignette hides all earlier hit markers.
    if(escaped)assert.equal(r.hit,null,at+' reticle on report')
    else if(p.hp>0){
      // A short hit cross and a separate world-space damage label.
      // A later miss shortens the label's fade without flashing a new cross.
      const shown=receipt && t-receiptAt<(missed?.285:.36) && marker(receipt,r.cam,width,width*9/16)
      const amount=shown?(receipt.head?'头部  ':'')+receipt.damage:null
      assert.equal(r.hitText,amount,at+' damage label')
      const projected=hit && t<until && marker(hit,r.cam,width,width*9/16)
      if(projected){
        assert.ok(r.hit,at+' missing hit')
        const error=Math.hypot(projected[0]-r.hit[0],projected[1]-r.hit[1])
        stats.markerFrames++
        stats.maxError=Math.max(stats.maxError,error)
        assert.ok(error<.01,at+' CSS pixel error '+error)
      }else assert.equal(r.hit,null,at+' stale hit')
    }
    const c=r.cam
    frames.push({hp:p.hp,id:p.weapon,mag:p.mag,reserve:p.reserve,angle:+c.fov.toFixed(1),
      pose:escaped?'结算':p.hp===0?'倒地':c.scoped?'4 倍镜':c.external?c.side<0?'左肩':'右肩':r.ads>.94?'举镜':'第一人称',
      verb:escaped?'撤离成功':p.hp===0?'阵亡':p.swap?'换枪':p.reload?'装填':p.weapon==='sr' && p.cycle?'复进':
        shots.at(-1)?.n===n?'开火':p.sprint?'冲刺':p.moving?'移动':'持枪',
      hurt:injury!=null,whiz:pass!=null})
  }
  const reports=track.filter(([,type])=>type==='shot')
  assert.equal(reports.length,stats.rounds)
  if(name==='lag'){
    assert.equal(stats.rounds,28)
    assert.equal(p.mag,8)
    for(const [i,[time]] of reports.entries()){
      const frameTime=Math.round(shots[i].n*60/fps)/60
      assert.ok(time>=frameTime-1e-6 && time<=frameTime+.110001,'burst outside its presentation window')
      if(i)assert.ok(time-reports[i-1][0]>.043,'stacked gunfire')
    }
  }
  assert.equal(track.filter(([,type])=>type==='hit').length,stats.received)
  assert.equal(track.filter(([,type])=>type==='whiz').length,stats.misses)
  for(const s of shots)assert.ok(s.mag>=0 && s.mag<weapon(s.id).mag)
  return {name,seed:spec.seed,level:spec.difficulty,frames,shots,stats,format}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [dir,width]=process.argv.slice(2)
  assert.ok(dir,'Usage: node scripts/audit-combat.mjs <individual-take-dir> [width]')
  console.log((await readTake(dir,width?Number(width):undefined)).stats)
}
