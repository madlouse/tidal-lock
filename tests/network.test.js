import test from 'node:test'
import assert from 'node:assert/strict'
import { connect } from '../src/network.js'
import { JOIN_DELAYS, DIAL_MS } from '../src/invite.js'

// Exercise the real client with a controlled transport and clock. A closed
// socket may deliver its final event after the next attempt has started.
function lobby(t,code='159753'){
  const sockets=[],feedback=[],errors=[],starts=[]
  const original=globalThis.WebSocket,location=globalThis.location
  t.mock.timers.enable({apis:['setTimeout','Date']})
  t.after(()=>{globalThis.WebSocket=original;globalThis.location=location})
  globalThis.location={protocol:'https:',host:'example.test'}
  globalThis.WebSocket=class{
    constructor(url){this.url=url;this.sent=[];sockets.push(this)}
    open(){this.readyState=1;this.onopen()}
    send(msg){this.sent.push(JSON.parse(msg))}
    deliver(data){this.onmessage({data:JSON.stringify(data)})}
    close(){this.readyState=3;this.onclose?.()}
  }
  const connection=connect(code,{
    failure:message=>errors.push(message),
    retry:(n,total)=>feedback.push([n,total]),
    start:(g,i)=>starts.push(i),
    waiting:()=>{},
  },'sr')
  const tick=time=>t.mock.timers.tick(time)
  const miss=()=>sockets.at(-1).deliver({type:'error',reason:'missing'})
  return {connection,sockets,tick,starts,errors,miss,feedback}
}

test('J17: delayed room discovery joins once with the original code and loadout',t=>{
  const {connection,sockets,tick,starts,errors,miss,feedback}=lobby(t)
  for(const [n,delay] of JOIN_DELAYS.entries()){
    const current=sockets.at(-1)
    current.open()
    assert.equal(current.url,'wss://example.test/api/ws')
    assert.deepEqual(current.sent,[{type:'join',code:'159753',weapon:'sr'}])
    miss()
    assert.deepEqual(feedback[n],[n+1,JOIN_DELAYS.length])
    tick(delay-1)
    assert.equal(sockets.length,n+1)
    tick(1)
    assert.equal(sockets.length,n+2)
    current.close()
    current.deliver({type:'error',reason:'busy'})
  }
  const socket=sockets.at(-1)
  socket.open()
  socket.deliver({type:'start',index:1,game:{time:0}})
  socket.deliver({type:'state',index:1,game:{time:1}})
  assert.deepEqual(starts,[1])
  assert.deepEqual(errors,[])
  socket.close()
  tick(30000)
  assert.equal(connection.lost,true)
  assert.equal(sockets.length,JOIN_DELAYS.length+1)
})

test('J17: closing during backoff cancels the next attempt',t=>{
  const {connection,sockets,tick,errors,miss}=lobby(t)
  sockets[0].open()
  miss()
  connection.close()
  tick(DIAL_MS*2)
  assert.equal(sockets.length,1)
  assert.deepEqual(errors,[])
})

test('J17: an unresponsive retry shares the original deadline and late open is ignored',t=>{
  const {sockets,tick,errors,miss}=lobby(t)
  sockets[0].open()
  tick(1200)
  miss()
  tick(JOIN_DELAYS[0])
  tick(DIAL_MS-1200-JOIN_DELAYS[0])
  assert.equal(errors.length,1)
  assert.match(errors[0],/超时/)
  sockets[1].open()
  assert.deepEqual(sockets[1].sent,[])
})

test('J17: a failed host creation is never replayed as an extra room',t=>{
  const {sockets,tick,errors,miss}=lobby(t,'')
  sockets[0].open()
  miss()
  tick(DIAL_MS)
  assert.equal(sockets.length,1)
  assert.equal(errors.length,1)
})
