// Called only in a dedicated, temporary single-player QA page, after the last counter.
export async function classify(c,save){
 await c.send('DOM.enable')
 try {
  await c.send('DOM.getDocument',{depth:0})
  const {detachedNodes}=await c.send('DOM.getDetachedDomNodes')
  // Store only element type/ID and counts, no text or attribute data.
  const groups={}
  const label=v=>{
   const attrs=v.attributes||[],ix=attrs.findIndex((k,i)=>i%2===0&&k==='id')
   const id=ix<0?'':attrs[ix+1]
   return v.nodeName+(id&&/^[a-zA-Z][a-zA-Z0-9_-]{0,29}$/.test(id)?'#'+id:'')
  }
  for(const {treeNode:t,retainedNodeIds:retained} of detachedNodes){
   const k=label(t)
   const group=groups[k]??={roots:0,retained:0,firstChildren:t.childNodeCount??0}
   group.roots++
   group.retained+=retained.length
  }
  save('detached',{total:detachedNodes.length,groups})
  console.log('types',detachedNodes.length,JSON.stringify(groups).slice(0,278))
 }finally{await c.send('DOM.disable')}
}
