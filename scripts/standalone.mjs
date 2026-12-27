// Export a single-file solo edition with the same local rules and art.
// For an online match the room menu opens the canonical HTTPS site.
import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
const directory=resolve(process.argv[2]||'dist-offline')
const {output}=await build({
  configFile:false, publicDir:false,
  build:{
    write:false, assetsInlineLimit:4*1024*1024, cssCodeSplit:false, modulePreload:false, chunkSizeWarningLimit:800,
    rolldownOptions:{input:'src/main.js',output:{codeSplitting:false}}
  },
  plugins:[{
    name:'single-file-online-handoff',
    transform(source,id){
      if(id.endsWith('/src/display.js'))
        return source.replace('./render-worker.js?worker','./render-worker.js?worker&inline')
      if(!id.endsWith('/src/main.js'))return
      return source.replace('function room(){',`function room(){
        {
          show('在线对战','<p>单文件版可离线对战 AI。与好友联机需要先打开在线版。</p><a class="cta" style="display:grid;place-items:center;text-decoration:none" href="https://tidal-lock.vercel.app/" target="_blank" rel="noopener">打开在线版</a>')
          return
        }`)
    }
  }]
})
const chunks=output.filter(a=>a.type==='chunk')
if(chunks.length!==1)throw Error('Expected a single JavaScript bundle')
let html=await readFile('index.html','utf8')
let css=await readFile('src/style.css','utf8')
css+='\n'+output.filter(a=>a.fileName.endsWith('.css')).map(a=>a.source).join('\n')
html=html.replace(' data-hosted','').replace(/<link rel="preload".*?>\n/g,'')
  .replace('<link rel="stylesheet" href="/src/style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="/src/main.js"></script>',()=>'<script type="module">'+chunks[0].code.replaceAll('</script','<\\/script')+'</script>')
for(const [name,mime] of [['mark.svg','image/svg+xml'],['title.ttf','font/ttf'],['port.webp','image/webp'],['mooring.webp','image/webp']]){
  html=html.replaceAll('/'+name,'data:'+mime+';base64,'+(await readFile('public/'+name)).toString('base64'))
}
const notices=await Promise.all(['licenses.txt','Noto-OFL.txt'].map(file=>readFile('public/'+file,'utf8')))
html+='\n<!--\n'+notices.join('\n').replaceAll('-->','-- >')+'\n-->\n'
await mkdir(directory,{recursive:true})
await writeFile(resolve(directory,'Tidal-Lock.html'),html)
