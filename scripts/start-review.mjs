// Optional local reader for the unzipped player edition. Requires Node 22.12+.
import {createServer} from 'node:http'
import {open} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'

const pages=['Tidal-Lock','Tidal-Lock-test','Tidal-Lock-devices','Tidal-Lock-performance','Tidal-Lock-review','Tidal-Lock-lite',
  'Tidal-Lock-motion','Tidal-Lock-formation','Tidal-Lock-handling','Tidal-Lock-quality','index']
const files=new Map([
  ...pages.map(name=>['/'+name+'.html','text/html; charset=utf-8']),
  ...['salvage','harbor','crew','live','touch'].map(name=>['/Tidal-Lock-'+name+'.mp4','video/mp4']),
  ['/'+encodeURIComponent('使用说明.txt'),'text/plain; charset=utf-8'],
  ['/Tidal-Lock-radio.wav','audio/wav'],['/Tidal-Lock-radio.mp3','audio/mpeg']
])

// Single byte ranges cover media playback and seeking. Ignore unknown range units.
function portion(header,size){
  const match=/^bytes=(\d*)-(\d*)$/i.exec(header||'')
  if(!match||!(match[1]||match[2]))return
  const [,first,last]=match
  const start=first?Number(first):Math.max(0,size-Number(last))
  const end=first&&last?Math.min(size-1,Number(last)):size-1
  return {start,end}
}
const server=createServer(async(request,response)=>{
  const name=request.url==='/'?'/index.html':request.url
  const type=files.get(name)
  const head=request.method==='HEAD'
  if(!type||request.headers.host!=='127.0.0.1:'+server.address().port||!(head||request.method==='GET')){
    response.writeHead(404).end()
    return
  }
  let file
  try{
    file=await open(new URL(name.slice(1),import.meta.url))
    const {size}=await file.stat()
    const range=head?undefined:portion(request.headers.range,size)
    const headers={
      'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':size,
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
    }
    if(range){
      const {start,end}=range
      if(end<start){
        response.writeHead(416,{'Content-Range':'bytes */'+size}).end()
        return
      }
      headers['Content-Length']=end-start+1
      headers['Content-Range']='bytes '+start+'-'+end+'/'+size
    }
    response.writeHead(range?206:200,headers)
    if(head||!size)response.end()
    else await pipeline(file.createReadStream(range),response)
  }catch(error){
    if(!response.headersSent)response.writeHead(error.code==='ENOENT'?404:500).end()
    else response.destroy()
  }finally{
    await file?.close()
  }
})
server.on('error',error=>{
  if(error.code!=='EADDRINUSE')throw error
  console.error('端口已占用。请关闭上一份手册，或运行 node start-review.mjs 0 使用临时端口。')
  process.exitCode=1
})
server.listen(process.argv.includes('0')?0:37659,'127.0.0.1',()=>{
  console.log('在本机浏览器打开 http://127.0.0.1:'+server.address().port+'/')
  console.log('这里可以玩单人版、逐帧复盘和测试设备。按 Ctrl+C 结束服务。')
})
