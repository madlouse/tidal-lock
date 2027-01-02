// Fresh isolated game tab only. Reduce the final heap snapshot in memory.
// No raw snapshot, user content or unrelated browser data is persisted.
export async function paths(c,save){
 const chunks=[]
 await c.send('HeapProfiler.enable')
 const chunk=e=>chunks.push(e.chunk)
 c.on('HeapProfiler.addHeapSnapshotChunk',chunk)
 await c.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false,captureNumericValue:false})
 c.off('HeapProfiler.addHeapSnapshotChunk',chunk)
 const h=JSON.parse(chunks.join(''));chunks.length=0
 const m=h.snapshot.meta
 const {nodes,edges,strings}=h
 const nf=m.node_fields,ef=m.edge_fields
 const width=nf.length,step=ef.length
 const cnt=nodes.length/width
 const nt=nf.indexOf('type'),nn=nf.indexOf('name'),ne=nf.indexOf('edge_count'),nd=nf.indexOf('detachedness')
 const et=ef.indexOf('type'),ek=ef.indexOf('name_or_index'),ed=ef.indexOf('to_node')
 const kinds=m.node_types[nt],types=m.edge_types[et]
 const name=i=>strings[nodes[i*width+nn]],kind=i=>kinds[nodes[i*width+nt]],etype=e=>types[edges[e+et]],next=e=>edges[e+ed]/width
 const ntype=i=>/string|number|bigint|symbol/.test(kind(i))?'['+kind(i)+']':name(i).replace(/(https?|file):[^ ]+/g,'(file)').substring(0,78)
 const label=e=>/element|hidden/.test(etype(e))?etype(e)+':'+edges[e+ek]:(strings[edges[e+ek]]||'').replace(/(https?|file):[^ ]+/g,'(file)').substring(0,55)
 const start=new Uint32Array(cnt+1)
 const ids=[],counts={}
 for(let i=0;i<cnt;i++){
  start[i+1]=start[i]+nodes[i*width+ne]*step
  if(!['native','object'].includes(kind(i)))continue
  if(/canvas|WebGL.*Context|WebGLRenderer|OffscreenCanvas|WebGLProgram/i.test(name(i))){
   const tag=kind(i)+' '+ntype(i)
   counts[tag]=(counts[tag]||0)+1
  }
  if(/HTMLCanvasElement|^<canvas|^Detached <canvas/i.test(name(i)))ids.push(i)
 }
 const nodeset=new Set(ids)
 const parents=new Map(ids.map(i=>[i,[]]))
 for(let i=0;i<cnt;i++){
  for(let e=start[i];e<start[i+1];e+=step){
   const dest=next(e)
   if(!nodeset.has(dest)||etype(e)==='weak')continue
   parents.get(dest).push([ntype(i),etype(e),label(e)])
  }
 }
 const result={counts,summaries:[]}
 for(const skip of [false,true]){
  const seen=new Uint8Array(cnt),prev=new Int32Array(cnt).fill(-1),via=new Int32Array(cnt).fill(-1),queue=new Uint32Array(cnt)
  let top=1
  seen[0]=1
  for(let q=0;q<top;q++){
   const i=queue[q]
   for(let e=start[i];e<start[i+1];e+=step){
    const dest=next(e),t=etype(e)
    if(seen[dest]||t==='weak')continue
    if(skip && (/^\((Global handles|Traced handles|Stack roots|Handle scope|Strong roots)\)/i.test(name(dest))||t==='internal'&&/part of key/.test(label(e)))) continue
    if(t==='internal'&&label(e).includes('part of key'))continue
    seen[dest]=1;prev[dest]=i;via[dest]=e
    queue[top++]=dest
   }
  }
  const items=ids.map(i=>{
   let seq=[]
   for(let k=i;prev[k]>=0&&seq.length<48;k=prev[k])seq.unshift([ntype(prev[k]),etype(via[k]),label(via[k])])
   return {name:ntype(i),kind:kind(i),detached:nd>=0?nodes[i*width+nd]:null,reachable:!!seen[i],path:seq,incoming:parents.get(i)}
  })
  result.summaries.push({skip,items})
 }
 save('canvas-paths',result)
 console.log('snapshot',cnt,'canvas',ids.length)
 await c.send('HeapProfiler.disable')
}
