import {test,expect} from '@playwright/test'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

// Playwright's polling may miss an entire rendered frame. Record every
// weapon, counter and hint change in the same browser turn, on both tiers.
export async function watchReload(page){
  const timeline=await page.evaluateHandle(()=>{
    const records=[]
    const world=document.querySelector('#world')
    const hint=document.querySelector('#hint')
    const ammo=document.querySelector('#ammo')
    const reserve=document.querySelector('#reserve')
    const start=performance.now()
    let last=''
    function sample(){
      const entry={pose:world.dataset.weapon,hint:hint.textContent,ammo:+ammo.textContent,reserve:+reserve.textContent}
      const key=JSON.stringify(entry)
      if(key!==last)records.push({ms:Math.round(performance.now()-start),...entry})
      last=key
    }
    const observer=new MutationObserver(sample)
    for(const el of [world,hint,ammo,reserve])observer.observe(el,{
      childList:true,subtree:true,attributes:true,attributeFilter:['data-weapon']
    })
    sample()
    return {records,stop:()=>observer.disconnect()}
  })
  const before=await timeline.evaluate(t=>t.records[0])
  expect(before.ammo).toBeLessThan(30)
  expect(before.reserve).toBe(90)
  async function record(){
    const records=await timeline.evaluate(t=>{t.stop();return t.records})
    await timeline.dispose()
    const body=JSON.stringify(records,null,2)
    await test.info().attach('reload-poses',{body,contentType:'application/json'})
    if(process.env.EVIDENCE_DIR){
      const quality=await page.locator('#world').getAttribute('data-quality')
      const name='reload-'+quality+'-'+test.info().repeatEachIndex+'.json'
      await writeFile(join(process.env.EVIDENCE_DIR,name),body)
    }
    return records
  }
  return {
    async withdrawn(){
      try{
        await page.waitForFunction(t=>t.records.some(x=>x.pose==='magazine-out'),timeline,{polling:16,timeout:6000})
      }catch(error){
        await record()
        throw error
      }
    },
    async inserted(){
      await expect(page.locator('#ammo')).toHaveText('30')
      await expect(page.locator('#reserve')).toHaveText(String(90-(30-before.ammo)))
      await expect(page.locator('#world')).toHaveAttribute('data-weapon','ready')
      await expect(page.locator('#hint')).not.toContainText('更换弹匣')
      const records=await record()
      const out=records.filter(x=>x.pose==='magazine-out')
      expect(out.length).toBeGreaterThan(0)
      for(const entry of records.filter(x=>x.pose==='magazine-out'||x.pose==='magazine-moving')){
        expect(entry.ammo).toBe(before.ammo)
        expect(entry.ammo).toBeLessThan(30)
        expect(entry.reserve).toBe(90)
        expect(entry.hint).toContain('更换弹匣')
      }
      expect(records.at(-1).pose).toBe('ready')
      expect(records.at(-1).ammo).toBe(30)
    }
  }
}
