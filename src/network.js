import { WAIT_MS } from './invite.js'

export function connect(code,callbacks,weapon='ar'){
  const url=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/ws'
  let ws,timer,retries=0,done=false,started=false,heartbeat
  const api={
    preparing(stage){
      if(started && ws?.readyState===1)ws.send(JSON.stringify({type:'loading',stage}))
    },
    send(input){if(ws?.readyState===1 && ws.bufferedAmount<4096)ws.send(JSON.stringify({type:'input',...input}))},
    close(){done=true;clearTimeout(timer);clearTimeout(heartbeat);ws?.close()},
    state:null, lost:false
  }
  function fail(message){
    if(done)return
    api.close()
    if(started)api.lost=true
    else callbacks.failure(message)
  }
  function attempt(){
    const client=ws=new WebSocket(url)
    timer=setTimeout(()=>fail('连接超时，请检查网络后重试。'),9000)
    client.onmessage=e=>{
      if(done || ws!==client)return
      clearTimeout(timer)
      const msg=JSON.parse(e.data)
      if(msg.type==='waiting'){
        timer=setTimeout(()=>fail('等待超时，请重新建房。'),WAIT_MS+5000)
        callbacks.waiting(msg.code)
      }
      if(msg.type==='error'){
        if(msg.reason==='missing' && retries++<2){
          client.onclose=null
          client.close()
          timer=setTimeout(attempt,400)
        } else fail(({missing:'房间不存在、已满或已过期，请核对房间码或重新建房。',expired:'等待已超时，请重新创建房间。',busy:'房间已满，请稍后再试。'})[msg.reason]||'连接异常，请稍后重试。')
      }
      if(msg.type==='start' || msg.type==='state'){
        api.state=msg.game
        clearTimeout(heartbeat)
        // A first draw on the main thread can queue several snapshots.
        // A timeout task may run first when the thread unblocks. While the
        // server clock is at zero, allow its full 20 s load window and a
        // little network slack. The active match still fails fast.
        const silence=msg.game.time===0?21500:10000
        heartbeat=setTimeout(()=>fail('连接超时'),silence)
        if(!started){started=true;callbacks.start(msg.game,msg.index)}
      }
    }
    client.onopen=()=>client.send(JSON.stringify(code?{type:'join',code,weapon}:{type:'create',weapon}))
    client.onclose=()=>{if(ws===client)fail('服务器连接已断开，请检查网络后重试。')}
  }
  attempt()
  return api
}
