import {createGame,step,visible} from '../shore/src/sim.js'
for (const hz of [30,60])for(const side of [-1,1])for(const n of [1,2,9,32]){
 const g=createGame(1,n*23281,{difficulty:'lockdown',patrol:true}),p=g.players[0]
 const guard=g.bots.slice(2,4).find(b=>Math.sign(b.x)===side)
 let contact,attack,max=0,see=false
 for(let t=0;t<hz*15&&p.hp;t++){
  const input=g.time<1.15?{search:true}:p.z<35 && p.x===0?{forward:-1,sprint:true}:Math.abs(p.x)<45&&p.z>34?{right:side,sprint:true}:{forward:1,sprint:true}
  const {x,z}=guard,s=g._seq
  step(g,[input],1/hz)
  if(guard.target===0&&!contact){contact=g.time;see=visible(guard,p)}
  if(g.events.some(e=>e.id>s&&e.type==='shot'&&e.who===guard.id))attack??=g.time
  max=Math.max(max,Math.hypot(guard.x-x,guard.z-z)*hz)
 }
 console.log(hz,side,n,contact?.toFixed(2),see,attack?.toFixed(2),max.toFixed(2))
}
