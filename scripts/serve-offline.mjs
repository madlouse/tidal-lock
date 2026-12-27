// Tidal Lock • Offline solo game. Node.js 22+. Serves only the bundled HTML on loopback.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const args=process.argv.slice(2)
const test=args.includes('--test')
const file=test?'Tidal-Lock-test.html':'Tidal-Lock.html'
const game=await readFile(new URL(file,import.meta.url))
const server=createServer((request,response)=>{
  const {port}=server.address()
  if(request.headers.host!=='127.0.0.1:'+port || request.url!=='/' || !['GET','HEAD'].includes(request.method)){
    response.writeHead(404);response.end();return
  }
  response.writeHead(200,{
    'Content-Type':'text/html; charset=utf-8','Content-Length':game.byteLength,
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
  })
  response.end(request.method==='HEAD'?undefined:game)
})
server.on('error',e=>{
  if(e.code==='EADDRINUSE'){
    console.error('端口已占用。请先关闭上一份游戏服务，或运行 node serve-offline.mjs '+(test?'--test ':'')+'0 使用临时端口。')
    process.exitCode=1
  }else throw e
})
const port=args.includes('0')?0:37658
server.listen(port,'127.0.0.1',()=>{
  console.log('在支持 WebGL 2 的浏览器中打开 http://127.0.0.1:'+server.address().port+'/')
  console.log('只提供潮汐禁区'+(test?'本机实战测试版':'单人版')+'。关闭服务请按 Ctrl+C。')
})
