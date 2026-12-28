import { defineConfig } from 'vite'
import { readFile } from 'node:fs/promises'
import { attachRooms } from './server/rooms.js'
import { testPage } from './scripts/test-page.mjs'
function attach(server) { attachRooms(server.httpServer) }
const reader=()=>readFile(new URL('./scripts/device-comparison.html',import.meta.url),'utf8')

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
    this.emitFile({type:'asset',fileName:'check.html',source:await testPage(html.source)})
    this.emitFile({type:'asset',fileName:'devices.html',source:await reader()})
  }
}
export default defineConfig({
  plugins: [{ name:'raid-server', configureServer:attach, configurePreviewServer:attach },fieldTest],
  build: { chunkSizeWarningLimit:700 }
})
