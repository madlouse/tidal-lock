import test from 'node:test'
import assert from 'node:assert/strict'
import {profile} from '../src/profile.js'
import {unlock, recoverAudio, silence, sound, equipAudio} from '../src/audio.js'

// Model the audio route states exposed by mobile browsers. The actual
// waveforms and stereo cut-off are measured separately in audio.html.
test('TL-07: an interrupted route discards stale cues and respects mute across replacement',async t=>{
  const original=profile.volume
  let now=0
  t.mock.method(performance,'now',()=>now)
  const old=Object.getOwnPropertyDescriptors(globalThis)
  t.after(()=>{
    profile.volume=original
    for(const k of ['AudioContext','window']){
      if(old[k])Object.defineProperty(globalThis,k,old[k])
      else delete globalThis[k]
    }
  })
  const attempts=[],started=[],disconnected=[],attached=[]
  const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}})
  function node(){
    return {
      gain:param(),Q:param(),frequency:param(),
      connect(other){return other},disconnect(){disconnected.push(this)},
      start(){started.push(this)},stop(){}
    }
  }
  let fail=true
  class Device{
    state='suspended'
    currentTime=0
    sampleRate=48000
    resumes=0
    constructor(){attempts.push(this)}
    createWaveShaper(){if(fail)throw Error('audio route unavailable');return node()}
    createBiquadFilter(){return node()}
    createGain(){return node()}
    createOscillator(){return node()}
    createBufferSource(){return node()}
    createBuffer(ch,n){return {getChannelData:()=>new Float32Array(n)}}
    set(state){this.state=state;this.onstatechange?.()}
    async resume(){this.resumes++;if(this.resumes===2)throw Error('call continues')}
    async close(){this.set('closed')}
  }
  globalThis.window={AudioContext:Device}
  globalThis.AudioContext=Device
  profile.volume=false
  unlock()
  assert.equal(attempts.length,0)
  profile.volume=true
  unlock()
  assert.equal(attempts[0].state,'closed')
  fail=false
  unlock()
  const first=attempts[1]
  assert.equal(first.resumes,1)
  sound('select')
  assert.equal(started.length,0)
  now=15
  first.set('running')
  assert.equal(started.length,1)
  sound('select',0,1,'ar',.5)
  assert.equal(started.length,2)
  first.set('interrupted')
  assert.deepEqual(disconnected,started)
  sound('select')
  sound('shot')
  recoverAudio()
  await Promise.resolve()
  assert.equal(first.resumes,2)
  recoverAudio()
  assert.equal(first.resumes,3)
  first.set('running')
  assert.equal(started.length,2)
  first.set('suspended')
  sound('unmute')
  sound('shot')
  now+=500
  first.set('running')
  assert.equal(started.length,2)
  first.set('suspended')
  sound('select')
  profile.volume=false
  silence()
  recoverAudio()
  assert.equal(first.resumes,3)
  first.set('running')
  assert.equal(started.length,2)
  profile.volume=true
  equipAudio({async surf(ctx){attached.push(ctx);return null},intercept(){},report(){},async bake(){}})
  first.set('closed')
  sound('select')
  recoverAudio()
  const next=attempts[2]
  assert.deepEqual(attached,[first,next])
  next.set('running')
  sound('select')
  assert.equal(started.length,3)
  first.set('suspended')
  assert.equal(disconnected.length,2)
  silence()
  assert.deepEqual(disconnected,started)
  silence()
  assert.equal(disconnected.length,3)
})
