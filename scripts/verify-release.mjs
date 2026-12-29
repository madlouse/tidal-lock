// Compare a built client to the service and then use the public room
// protocol. No app hooks, seeded loot or supplied server state are needed.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readdir,readFile} from 'node:fs/promises'
import {relative,join,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from '@playwright/test'
import config from '../playwright.config.js'
import { JOIN_DELAYS,DIAL_MS } from '../src/invite.js'

assert.ok(process.env.GAME_URL,'Set GAME_URL to the authorized deployment or a local preview')
const base=new URL(process.env.GAME_URL)
const dist=fileURLToPath(new URL('../dist/',import.meta.url))
const files=(await readdir(dist,{recursive:true,withFileTypes:true})).filter(f=>f.isFile())
assert.ok(files.some(f=>f.name==='index.html'),'Build the same revision first')
const browser=await chromium.launch(config.use.launchOptions)
try{
  const page=await browser.newPage()
  await page.goto(base.href,{waitUntil:'domcontentloaded'})
  assert.equal(new URL(page.url()).origin,base.origin)
  for(const entry of files){
    const path=join(entry.parentPath,entry.name)
    const name=relative(dist,path).split(sep).join('/')
    const data=await readFile(path)
    const received=await page.evaluate(async url=>{
      const res=await fetch(url,{cache:'no-store',redirect:'error'})
      const bytes=await res.arrayBuffer()
      const hash=await crypto.subtle.digest('SHA-256',bytes)
      return {status:res.status,size:bytes.byteLength,sha:Array.from(new Uint8Array(hash),
        n=>n.toString(16).padStart(2,'0')).join('')}
    },name==='index.html'?'/':'/'+name)
    assert.equal(received.status,200,name)
    assert.equal(received.size,data.length,name)
    assert.equal(received.sha,createHash('sha256').update(data).digest('hex'),name)
    console.log('MATCH',received.sha,received.size,name)
  }
  console.log('PASS',files.length,'files at',base.origin)
  const result=await page.evaluate(async({delays,dial})=>{
    const sockets=[],states=[],timers=[]
    const endpoint=new URL('/api/ws',location.href)
    endpoint.protocol=location.protocol==='https:'?'wss:':'ws:'
    const record={joined:[],opened:[],dropped:false,joinMisses:0}
    let closing=false
    try{
      return await new Promise((resolve,reject)=>{
        timers.push(setTimeout(()=>reject(Error('Room failed to settle')),45000))
        function connect(i,code,deadline=Date.now()+dial) {
          const ws=sockets[i]=new WebSocket(endpoint)
          const send=data=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data))}
          ws.onopen=()=>send(code?{type:'join',code}:{type:'create'})
          ws.onerror=()=>reject(Error('WebSocket failed for player '+i))
          ws.onmessage=event=>{
            try{
              const msg=JSON.parse(event.data)
              if(msg.type==='error'){
                if(i===1 && !states[i] && msg.reason==='missing'){
                  const delay=delays[record.joinMisses++]
                  if(delay!=null && Date.now()+delay<deadline){
                    ws.close()
                    timers.push(setTimeout(()=>connect(i,code,deadline),delay))
                    return
                  }
                }
                throw Error(msg.reason+' after '+record.joinMisses+' join misses')
              }
              if(msg.type==='waiting'){connect(1,msg.code);return}
              if(!msg.game)return
              const game=states[i]=msg.game
              if(msg.type==='start'){
                record.joined[i]=msg.index
                timers.push(setInterval(()=>{
                  const p=states[i].players[i]
                  send({type:'input',yaw:i?Math.PI:0,search:!p.value,
                    fire:i===1 && p.value>0 && p.kills<2,sprint:true,
                    forward:i===1 && p.kills>=2 && p.z<34?1:0})
                },70))
              }
              if(!closing && states[0]?.opened.length===2 && states[1]?.opened.length===2){
                const bags=states.map(s=>JSON.stringify(s.players.map(p=>p.bag)))
                if(bags[0]!==bags[1])throw Error('Shared loot mismatch')
                record.opened=game.players.map(p=>p.value)
                closing=true
                sockets[0].close()
              }
              if(i===1 && game.players[0].status==='abandoned')record.dropped=true
              if(i===1 && game.players[1].status!=='alive'){
                const {status,kills,hp,value}=game.players[1]
                resolve({...record,status,kills,hp,value,seconds:game.time})
              }
            }catch(error){reject(error)}
          }
        }
        connect(0)
      })
    }finally{
      timers.forEach(id=>clearTimeout(id))
      sockets.forEach(ws=>ws.close())
    }
  },{delays:JOIN_DELAYS,dial:DIAL_MS})
  console.log('Room',JSON.stringify(result))
  assert.deepEqual(result.joined,[0,1])
  assert.ok(result.dropped && result.opened.length===2 && result.opened.every(n=>n>0))
  assert.ok(result.status==='escaped' && result.hp>0 && result.kills===2)
  assert.equal(result.value,result.opened[1])
  console.log('PASS shared loot, host disconnect and guest extraction')
}finally{
  await browser.close()
}
