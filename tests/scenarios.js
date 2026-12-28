// Input performances, never mutations of the actors or an edit to the clock.
// Rendered from a normal, seeded game with the retail high- or low-detail view.
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const move=(t,start,duration=.36)=>ease((t-start)/duration)
const between=(t,a,b)=>t>=a && t<b

export const takes={
  lag:{
    // One trigger pull spanning 28 rounds, at most two new
    // discharges in one rendering interval at eight frames per second.
    seconds:2.4,seed:647,weapon:'smg',difficulty:'scout',
    input(t){return {yaw:0,fire:t>.32 && t<2.15}},
  },
  lookout:{
    seconds:5.87,seed:23281*11,weapon:'sr',difficulty:'lockdown',
    input(t){
      const yaw=Math.atan2(2.65,38)*move(t,.24,.42)*(1-move(t,1.52,.49))-Math.atan2(1.95,47)*move(t,1.52,.49)
      return {yaw,ads:between(t,.38,3.13),fire:between(t,1.07,1.17)||between(t,2.78,2.86),
        reload:between(t,3.18,3.26)}
    },
  },
  interrupt:{
    // Cycle -> stow -> compact burst -> interrupted reload -> long glass.
    seconds:4.5,seed:7,weapon:'sr',difficulty:'scout',
    input(t){
      return {yaw:-.33,fire:between(t,.23,.33)||between(t,1.13,1.32),
        weapon:between(t,.62,.67)?'smg':between(t,2.12,2.17)?'sr':undefined,
        reload:between(t,1.49,1.57),ads:between(t,2.67,3.68)}
    },
  },
  cargo:{
    seconds:4.35,seed:112,weapon:'ar',difficulty:'scout',
    input(t){
      const hinge=move(t,.1,.51)-move(t,2.91,.55)
      return {yaw:-.57*hinge+.29*move(t,2.93,.61),pitch:-.338*move(t,.1,.51)-.204*move(t,2.97,.63),
        fire:between(t,.71,.86)||between(t,2.42,2.61)||between(t,3.61,3.85),
        search:between(t,.99,2.39)}
    },
  },
  deck:{
    seconds:7.5,seed:23281*3,weapon:'ar',difficulty:'standard',
    input(t){
      const wall=move(t,.17,.47)-move(t,1.87,.5)
      const ground=move(t,1.08,.36)-move(t,1.87,.5)
      const track=move(t,5.21,.4)
      return {yaw:-.72*wall-.0447*track,pitch:-.46*ground,ads:between(t,2.33,3.05),
        fire:between(t,.67,.92)||between(t,1.46,1.65)||between(t,2.61,2.83)||between(t,5.73,6.12),
        reload:between(t,3.09,3.19)||between(t,6.14,6.22),weapon:t>=4.79?'smg':undefined,
        forward:between(t,4.99,5.67)?1:0}
    },
  },
  corner:{
    seconds:6.08,seed:6,weapon:'sr',difficulty:'scout',
    input(t){
      return {third:true,side:t<1?-1:1,
        yaw:-.728*move(t,.12,.53)+Math.PI*move(t,3.22,1.41),
        forward:between(t,.69,1.85)?1:between(t,2.51,2.79)?-1:0,
        fire:between(t,2.09,2.23),weapon:t>3.8?'smg':undefined}
    },
  },
  handover:{
    seconds:7.1,seed:15,weapon:'ar',difficulty:'scout',
    input(t){
      return {yaw:-.29,third:t<1.73 || t>2.19,side:t<2.85?1:-1,
        ads:between(t,.55,1.17)||between(t,3.04,3.86)||between(t,5.27,6.29),
        weapon:between(t,2.27,2.41)?'smg':between(t,4.29,4.48)?'sr':undefined,
        fire:between(t,.636,.69)||between(t,1.825,1.87)||between(t,3.13,3.25)||between(t,5.83,5.89)}
    },
  },
  wall:{
    // Enter from the open lane, touch the stack, clear it and reverse.
    // Keep the shoulder requested throughout both automatic retractions.
    seconds:6.3,seed:6,weapon:'ar',difficulty:'scout',
    input(t){
      const yaw=-Math.PI*.5*move(t,1,.41)+Math.PI*move(t,3.37,.68)
      const front=between(t,.01,1)||between(t,1.46,2.35)||between(t,5.37,6.21)
      const retreat=between(t,2.68,3.33)||between(t,4.13,4.86)
      return {third:true,side:t>2.45?-1:1,yaw,sprint:t<1,forward:front?1:retreat?-1:0,
        fire:between(t,2.39,2.44)}
    },
  },
  boarding:{
    seconds:9,seed:1,weapon:'smg',difficulty:'standard',
    input(t){
      return {third:t<4.85,side:t>2.61?-1:1,
        fire:between(t,1.34,1.82)||between(t,7.17,7.6),
        forward:between(t,.01,1.32)?1:0,
        yaw:-1.94*move(t,3.2,1.32)-.14*move(t,4.41,.29)+1.805*move(t,4.68,2.02),reload:between(t,2.41,2.53),ads:between(t,6.39,7.83)}
    },
  },
  pressure:{
    seconds:5.2,seed:23281*11,weapon:'smg',difficulty:'lockdown',
    input(t){
      return {third:true,forward:1,sprint:t<.85,fire:between(t,.94,1.37),side:t<2.15?1:-1}
    },
  },
  salvage:{
    // The first standard 60 Hz sample from check-salvage.mjs, all four
    // pickups and treatment. Pan past both packs and the exit while
    // retaining the recorded movement, search and treatment inputs.
    // At 16.90 s the live round ends. Keep the real receipt on screen.
    seconds:20,seed:23281,weapon:'ar',difficulty:'standard',
    input(t){
      const i=Math.round(t*60)
      const search=i<=64 || i>234 && i<=298 || i>522 && i<=586 || i>720 && i<=784
      const walk=i>112 && i<=840 && !search
      const pitch=-.565*(move(t,3.41,.55)-move(t,4.85,.5))-.513*(move(t,8.14,.494)-move(t,9.694,.468))
      const pan=move(t,1.25,.21)-move(t,1.68,.18)
      const rear=move(t,8.08,.61)-move(t,9.699,.583)
      const aimPack=move(t,3.36,.609)-move(t,4.846,.568)
      const yaw=-.0414*pan-.659*rear+.462*aimPack+.96*(move(t,12)-move(t,12.68))+.58*move(t,14,.28)-.45*move(t,14.49,.82)
      const stride=yaw+(t<5?0:t<9?.024:-.042)
      return {yaw,pitch,third:t>1.92 && t<11.66,side:t>3.23 && t<10.02?-1:1,search,fire:i>64 && i<=76 || i>88 && i<=100,
        // Strafe during the turn so the run stays parallel to the dock.
        forward:walk?Math.cos(stride):0,right:walk?-Math.sin(stride):0,sprint:walk && i<=658,heal:i>840}
    },
  },
}
