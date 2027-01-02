import { defineConfig } from 'vite'
import { readFile } from 'node:fs/promises'
import { attachRooms } from './server/rooms.js'
import { testPage } from './scripts/test-page.mjs'
function attach(server) { attachRooms(server.httpServer) }
const reader=()=>readFile(new URL('./scripts/device-comparison.html',import.meta.url),'utf8')

// Each dynamic entry needs only its static imports. Never include the
// lobby (profile, storage and UI listeners) or pull the next stage forward.
export function entryPlans(bundle){
  const plans={},chunks=Object.values(bundle).filter(item=>item.type==='chunk')
  for(const backup of chunks){
    if(!backup.facadeModuleId?.endsWith('?retry'))continue
    const id=backup.facadeModuleId.slice(0,-6)
    const entry=chunks.find(item=>item.facadeModuleId===id)
    if(!entry)throw Error('Missing primary entry: '+id)
    const graph={}
    function visit(chunk){
      const url='/'+chunk.fileName
      if(graph[url])return
      const deps=graph[url]=[]
      for(const name of chunk.imports){
        const dep=bundle[name]
        if(dep?.type!=='chunk'||dep.isEntry)continue
        deps.push('/'+name)
        visit(dep)
      }
    }
    visit(entry)
    plans[id.split('/').pop().replace(/\.js$/,'')]={primary:'/'+entry.fileName,retry:'/'+backup.fileName,graph}
  }
  return plans
}

// Publish a second entry that uses the same hashed modules, models and
// workers. The sampling controls never load in the regular lobby.
const fieldTest={
  name:'field-test',enforce:'post',
  configureServer(server){
    server.middlewares.use('/devices.html',async (req,res,next)=>{
      try{
        const html=await reader()
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.end(html)
      }catch(error){next(error)}
    })
    server.middlewares.use('/check.html',async (req,res,next)=>{
      try{
        const html=await server.transformIndexHtml('/index.html',await readFile('index.html','utf8'))
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.end(await testPage(html))
      }catch(error){next(error)}
    })
  },
  async generateBundle(_,bundle){
    const html=bundle['index.html']
    if(html?.type!=='asset')throw Error('Missing built game page')
    const plans=JSON.stringify(entryPlans(bundle)).replaceAll('<','\\u003c')
    html.source=html.source.replace('</title>',()=>'</title>\n<script type="application/json" id="entryPlans">'+plans+'</script>')
    this.emitFile({type:'asset',fileName:'check.html',source:await testPage(html.source)})
    this.emitFile({type:'asset',fileName:'devices.html',source:await reader()})
  }
}
export default defineConfig({
  plugins: [{ name:'raid-server', configureServer:attach, configurePreviewServer:attach },fieldTest],
  build: { chunkSizeWarningLimit:700 }
})
