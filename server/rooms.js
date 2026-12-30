import { randomInt } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { createGame, step, abandon } from '../src/sim.js'
import { validWeapon, weapon } from '../src/weapons.js'
import { roomInput, tickCount } from './input.js'
import { stages } from '../src/loading.js'
import { WAIT_MS } from '../src/invite.js'

// The host function has a 300 s lifetime. Count the time already spent
// waiting for a guest, and reserve 180 s for the raid plus closing time.
// Only a new milestone from this browser extends its own initial grace.
export function loadWindow(created,joined){
  const limit=Math.min(created+110000,joined+60000)
  let until=Math.min(limit,joined+20000),step=-1
  return {
    advance(stage,now){
      const next=stages.indexOf(stage)
      if(next<=step || now>=until)return
      step=next
      until=Math.min(limit,now+20000)
    },
    expired:now=>now>=until
  }
}

function input(msg) {
  const limit = (key, max) => Number.isFinite(msg[key]) ? Math.max(-max, Math.min(max, msg[key])) : 0
  const state = {forward:limit('forward',1),right:limit('right',1),yaw:limit('yaw',Math.PI),pitch:limit('pitch',1.4)}
  for (const key of ['sprint','ads','fire','search','reload','heal']) state[key] = msg[key] === true
  if(validWeapon(msg.weapon))state.weapon=msg.weapon
  if(Number.isInteger(msg.offer?.slot) && Number.isInteger(msg.offer.version))
    state.offer={slot:msg.offer.slot,version:msg.offer.version}
  return state
}

const strip = (k,v) => k.startsWith('_') ? undefined : typeof v==='number' ? Math.round(v*10000)/10000 : v
const send = (socket,data) => {
  if(socket.readyState===1) socket.send(JSON.stringify(data,strip))
}
export function attachRooms(server) {
  const wss = new WebSocketServer({ noServer:true, maxPayload:1024 })
  server.on('upgrade',(req,socket,head)=>{
    if(req.url.split('?')[0] !== '/api/ws') return
    if(req.headers.origin && (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)) {
      socket.destroy()
      return
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws))
  })
  const waiting = new Map()
  function start(room) {
    waiting.delete(room.code)
    clearTimeout(room.wait)
    const game = room.game = createGame(2,randomInt(1,2147483647),{loadout:room.loadout,patrol:true})
    const {clients} = room
    const inputs=room.inputs=clients.map(roomInput)
    clients.forEach((s,i)=>send(s,{type:'start',index:i,game}))
    // Start the clock only once both browsers have drawn their first frame.
    // A stalled loader cannot hold its opponent indefinitely.
    const joined = performance.now()
    room.loading=clients.map(()=>loadWindow(room.created,joined))
    let epoch,nextSignal=joined
    let ticks = 0
    room.timer = setInterval(()=>{
      const now = performance.now()
      if(epoch==null){
        let loading=false
        clients.forEach((s,i)=>{
          if(room.seen[i] || s.readyState!==1)return
          if(room.loading[i].expired(now))s.terminate()
          else loading=true
        })
        if(loading){
          // The state is frozen. Keep the connection alive without
          // retransmitting the same complete snapshot on every tick.
          if(now>=nextSignal){
            clients.forEach(s=>send(s,{type:'state',game}))
            nextSignal=now+500
          }
          return
        }
        epoch=now
        for(const channel of inputs)channel.begin(epoch)
      }
      for(let i=0;i<2;i++) {
        if (now-room.seen[i]>12000 && clients[i].readyState===1) clients[i].terminate()
      }
      const count = Math.min(ticks+15, tickCount(now-epoch))
      while(ticks<count) {
        const samples=inputs.map((channel,i)=>channel.take(ticks+1,game.players[i]))
        step(game,samples,1/30)
        ticks++
      }
      clients.forEach((s,i)=>{
        if(s.readyState!==1) return
        const over=game.players[i].status!=='alive'
        if(over || s.bufferedAmount<65536) send(s,{type:'state',game})
        if(over) s.close(1000)
      })
      if(game.players.every(p=>p.status!=='alive')) clearInterval(room.timer)
    }, 50)
  }
  wss.on('connection', ws=>{
    let room, index
    const deadline=setTimeout(()=>ws.close(1008),8000)
    const error=reason=>{send(ws,{type:'error',reason}); ws.close(1000)}
    ws.on('error',()=>ws.terminate())
    ws.on('message', data=>{
      let msg
      try {msg=JSON.parse(data)} catch {return error('invalid')}
      if (!msg || typeof msg!=='object') return error('invalid')
      if (room) {
        if(msg.type==='loading' && room.game && !room.seen[index]){
          room.loading[index].advance(msg.stage,performance.now())
          return
        }
        if(msg.type==='input' && room.game) {
          const now=room.seen[index]=performance.now()
          room.inputs[index].receive(now,input(msg),msg.trigger)
        } else if(msg.type==='leave') ws.close(1000)
        return
      }
      clearTimeout(deadline)
      if(msg.type==='create') {
        if(waiting.size>=256) return error('busy')
        let code
        do { code = String(randomInt(100000,1000000)) } while(waiting.has(code))
        index=0
        room={code,created:performance.now(),clients:[ws],loadout:[weapon(msg.weapon).id],seen:[]}
        waiting.set(code,room)
        room.wait=setTimeout(()=>{waiting.delete(code);error('expired')},WAIT_MS)
        send(ws,{type:'waiting',code})
      } else if(msg.type==='join') {
        const found=waiting.get(msg.code)
        if(!found || found.clients[0].readyState!==1) return error('missing')
        room=found
        index=1
        room.clients.push(ws)
        room.loadout.push(weapon(msg.weapon).id)
        room.seen=[0,0]
        start(room)
      } else error('invalid')
    })
    ws.on('close',()=>{
      clearTimeout(deadline)
      if(!room) return
      if(!room.game) {
        clearTimeout(room.wait)
        if(waiting.get(room.code)===room) waiting.delete(room.code)
      } else {
        if(room.game.players[index].status==='alive') abandon(room.game,index)
        if(room.clients.every(s=>s.readyState!==1)) clearInterval(room.timer)
      }
    })
  })
  return wss
}
