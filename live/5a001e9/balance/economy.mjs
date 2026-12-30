import {createGame,step} from './src/sim.js'
console.log('seed,value')
for(let n=1;n<=100;n++){
 const g=createGame(1,23281*n,{difficulty:'standard',weapon:'ar',patrol:true})
 for(let i=0;i<68;i++)step(g,[{search:true}])
 console.log(23281*n+','+g.players[0].value)
}
