import { randomInt } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { createGame, step, abandon } from '../src/sim.js'

function input(msg) {
  const limit = (key, max) => Number.isFinite(msg[key]) ? Math.max(-max, Math.min(max, msg[key])) : 0
  const state = {forward:limit('forward',1),right:limit('right',1),yaw:limit('yaw',Math.PI),pitch:limit('pitch',1.4)}
  for (const key of ['sprint','ads','fire','search','reload','heal']) state[key] = msg[key] === true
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
    const game = room.game = createGame(2,randomInt(1,2147483647))
    const {clients,inputs} = room
    room.pending=[{},{}]
    clients.forEach((s,i)=>send(s,{type:'start',index:i,game}))
    // Start the clock only once both browsers have drawn their first frame.
    // A stalled loader cannot hold its opponent indefinitely.
    const joined = performance.now()
    let epoch
    let ticks = 0
    room.timer = setInterval(()=>{
      const now = performance.now()
      if(!epoch){
        if(room.seen.some((value,i)=>!value && clients[i].readyState===1)){
          if(now-joined < 20000){
            clients.forEach(s=>send(s,{type:'state',game}))
            return
          }
          clients.forEach((s,i)=>{if(!room.seen[i]) s.terminate()})
        }
        epoch=now
      }
      for(let i=0;i<2;i++) {
        if (now-room.seen[i]>600) inputs[i]={yaw:game.players[i].yaw,pitch:game.players[i].pitch}
        if (now-room.seen[i]>12000 && clients[i].readyState===1) clients[i].terminate()
      }
      const count = Math.min(ticks+15, Math.floor((now-epoch)*.03))
      while(ticks<count) {
        const samples=inputs.map((input,i)=>({...input,...room.pending[i]}))
        room.pending=[{},{}]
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
        if(msg.type==='input' && room.game) {
          room.inputs[index]=input(msg)
          for (const key of ['fire','reload','heal']) {
            if(room.inputs[index][key]) room.pending[index][key]=true
          }
          room.seen[index]=performance.now()
        } else if(msg.type==='leave') ws.close(1000)
        return
      }
      clearTimeout(deadline)
      if(msg.type==='create') {
        if(waiting.size>=256) return error('busy')
        let code
        do { code = String(randomInt(100000,1000000)) } while(waiting.has(code))
        index=0
        room={code,clients:[ws],inputs:[{yaw:0},{yaw:Math.PI}],seen:[]}
        waiting.set(code,room)
        room.wait=setTimeout(()=>{waiting.delete(code);error('expired')},90000)
        send(ws,{type:'waiting',code})
      } else if(msg.type==='join') {
        const found=waiting.get(msg.code)
        if(!found || found.clients[0].readyState!==1) return error('missing')
        room=found
        index=1
        room.clients.push(ws)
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
