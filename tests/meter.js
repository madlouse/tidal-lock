// Firefox does not support scheduled OfflineAudioContext.suspend().
// Capture the live mix at audio-quantum boundaries. Never send the test
// burst to the user's speakers. The output channels remain zeroed.
class Meter extends AudioWorkletProcessor{
  constructor(){
    super()
    this.audio=null
    this.port.onmessage=({data})=>{
      this.first=data.first
      this.stop=data.stop
      this.audio=[new Float32Array(data.length),new Float32Array(data.length)]
    }
  }
  process([input],outputs){
    if(!this.audio)return true
    const end=currentFrame+outputs[0][0].length
    if(end<this.first)return true
    const from=Math.max(currentFrame,this.first)
    const last=this.first+this.audio[0].length
    for(let i=0;i<2;i++)if(input[i]){
      this.audio[i].set(input[i].subarray(from-currentFrame,Math.min(last,end)-currentFrame),from-this.first)
    }
    if(end>=this.stop && this.stop!==null){
      this.port.postMessage('stop')
      this.stop=null
    }
    if(end>=last){
      this.port.postMessage(this.audio,this.audio.map(data=>data.buffer))
      this.audio=null
      return false
    }
    return true
  }
}
registerProcessor('meter',Meter)
