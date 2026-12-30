import {b,p,goto,shot,wait,$,fixed,args,log} from './common.mjs'
try{
if(!args.length){await goto();await wait(600);await shot('lobby');let t=Date.now();await $('go').click();await $('hp').waitFor();await $('world').waitFor();log('first',Date.now()-t,await p.evaluate(()=>[document.body.innerText,JSON.stringify(world.dataset)]));await wait(700);await shot('spawn')}
await fixed(args.length?args:['auto','auto','auto','high','high','high','low','low','low'])
}catch(e){log(String(e),await p.locator('body').innerText());await shot('failure');process.exitCode=1}finally{await b.close()}
