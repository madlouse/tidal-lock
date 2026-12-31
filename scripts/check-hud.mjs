// Test the real HUD at the extremes of a phone, a desktop and a tablet.
// Search notices, the range, a timed escape and an active sniper stress different areas.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const sizes=[[320,568],[320,640],[350,580],[360,640],[370,740],[375,812],[375,667],[390,844],[412,615],[412,915],[428,926],[540,720],[540,960],[541,813],[640,768],[720,960],[760,1080],
  [667,287],[558,320],[568,320],[610,344],[640,360],[667,375],[740,360],[844,390],[932,430],[1024,768],
  [720,720],[762,1024],[768,1024],[800,600],[980,720],[1080,768],[960,540],[980,560],[1024,600],[1152,648],[1170,690],
  [1280,720],[1440,900],[2560,1440]]
// CSS pixel insets. Include a one-sided display cutout and a tablet status bar.
const edges=[[844,390,47,0,21],[932,430,59,0,21],[812,375,44,0,21],[780,360,42,0,21],
  [740,360,33,0,16,0],[740,360,0,0,16,33],[390,844,0,47,34],[430,932,0,59,34],
  [375,812,0,44,34],[375,635,0,44,34],[393,650,0,59,34],[390,664,0,0,34],[844,330,47,0,21],
  [736,320,44,0,21],[812,320,44,0,21],[390,600,0,47,34],[393,610,0,59,34],[390,590,0,47,34],[375,585,0,44,34],[360,618,0,34,24],[1024,768,0,24,20],[1180,820,0,24,20],[820,1180,0,24,20]]
const out=process.env.EVIDENCE_DIR
if(out)mkdirSync(out,{recursive:true})
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
  const page=await browser.newPage()
  const failures={},errors=[]
  let total=0,bags=0
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0]+'tests/hud.html')
  await page.waitForFunction(()=>window.layout!=null)
  if(!process.argv.includes('--packs')){
    await page.setViewportSize({width:667,height:287})
    await page.evaluate(async()=>{
      const {debrief}=await import('/src/results.js')
      const {createGame}=await import('/src/sim.js')
      const {hide}=await import('/src/ui.js')
      const g=createGame(2),[other,p]=g.players
      // Only the local player's last attempt belongs on their report.
      Object.assign(other,{status:'dead',extractLeft:.7})
      const hit={role:'raider',weapon:'smg',distance:6,interruptedHeal:true}
      for(const [status,left,expected,saved=true] of [
        ['dead',.9333,'还差约 0.9 秒'],['dead',0,'最后一刻中弹'],
        ['dead',.25,'无法写入本机',false],['timeout',.25,'本段回放不写入',null],
        ['timeout',.0333,'不到 0.1 秒'],['dead',undefined,'本次未能带出物资'],
        ['lost',undefined,'本次未能带出物资'],['escaped',undefined,'已存入本机仓库']
      ]){
        Object.assign(p,{status,extractLeft:left,defeatedBy:status==='dead'?hit:null})
        debrief(g,1,true,saved,hide)
        const note=document.querySelector('.manifest').innerText
        if(!note.includes(expected) || note.includes('0.7 秒') || note.includes('0.0 秒') ||
          note.includes('还差')!==(left>0))
          throw Error('Incorrect extraction debrief: '+note)
        if(status==='dead' && left!=null){
          const hint=document.querySelector('.loss small')
          if(!hint.innerText.includes('进圈前') ||
            hint.getBoundingClientRect().bottom>document.querySelector('.breakdown').getBoundingClientRect().bottom+1)
            throw Error('Missing or clipped gate advice')
        }
        hide()
      }
    })
  }
  const cdp=await page.context().newCDPSession(page)
  for(const [width,height,left=0,top=0,bottom=0,right=left] of [...sizes,...edges]){
    const insets={left,top,right,bottom}
    await page.setViewportSize({width,height})
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets})
    // Hit-test BEFORE a tap. An automation click could scroll a clipped
    // resume control into view and hide an unusable phone layout.
    bags+=await page.evaluate(({top,bottom,left,right})=>{
      const d=document.querySelector('#modal')
      let n=0
      for(const online of [false,true])for(const count of [0,1,6]){
        window.pack(count,online)
        const name=[innerWidth,innerHeight,online,count].join('/')
        const check=(el,what)=>{
          const b=el.getBoundingClientRect()
          if(b.width<1||b.height<1||b.x<left-.5||b.y<top-.5||
             b.right>innerWidth-right+.5||b.bottom>innerHeight-bottom+.5||
             !el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))
            throw Error('clipped '+name+' '+what+' '+JSON.stringify(b))
        }
        if(d.scrollHeight>d.clientHeight+1||d.scrollWidth>d.clientWidth+1)throw Error('scrolling dialog '+name)
        for(const selector of ['#resume','#close','.packStats','.packRule',...(online?['#roomTime','#roomHealth']:[])])
          check(d.querySelector(selector),selector)
        const list=d.querySelector('.packList')
        if(list.scrollWidth>list.clientWidth+1)throw Error('overflowing cargo '+name)
        if(count!==d.querySelectorAll('.entry').length)throw Error('wrong item count')
        for(const el of list.querySelectorAll('.entry,p')){
          el.scrollIntoView({block:'nearest'})
          check(el,el.textContent)
        }
        if(count===6){
          const slots=list.querySelectorAll('[data-offer]')
          if(slots.length!==6)throw Error('missing exchange options')
          slots[5].click()
          if(window.offer?.slot!==5 || window.offer?.version!==0)throw Error('offer not selected')
          slots[0].click()
          if(window.offer.slot!==0 || slots[5].getAttribute('aria-pressed')!=='false')throw Error('wrong offer')
          slots[0].click()
          if(window.offer!==null)throw Error('offer not cancelled')
        }
        check(document.querySelector('#resume'),'after last item')
        document.querySelector('#close').click()
        if(d.open)throw Error('failed to close '+name)
        n++
      }
      return n
    },insets)
    if(process.argv.includes('--packs'))continue
    const {issues,count}=await page.evaluate(insets=>{
      const probe=document.createElement('div')
      probe.style.padding='env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
      document.body.append(probe)
      const css=getComputedStyle(probe)
      for(const [side,value] of Object.entries(insets))
        if(parseFloat(css.getPropertyValue('padding-'+side))!==value)throw Error('Inset override failed for '+side)
      probe.remove()
      const issues=[]
      let count=0
      for(const touch of [true,false]){
        let priorX
        for(const label of ['entry','duel','peer-late','peer-scope','peer-reverse','peer-loot','peer-expired','peer-wait','peer-clear','peer-other','reload','crossfire','double-lock','lost-lock','clear-lock','scope','raider-scope','empty-scope','extract','aid-full','aid-reload','aid-empty','aid-swap','lost-heal','moving-heal','treat','bridge','dressed','range-entry','range-scope','down-left','down-right','down-glass',
          'relay-call','relay-other','relay-stop','relay-sent','relay-lock','relay-seal',
          'relay-lock-zero','relay-lock-stop','relay-lock-sent','relay-lock-resume','relay-lock-other',
          'relay-lock-expired','relay-lock-pair','relay-lock-history','relay-lock-seal',
          'seal','seal-search','seal-held','seal-full','seal-trade','seal-keep','seal-even','seal-open','seal-dual','seal-lost',
          'shore-aid','shore-empty','shore-lock','shore-heal','shore-steps',
          'exit-body','pack','pack-held','pack-search','pack-open','pack-other','pack-both','pack-glint']){
          const sounds=window.layout(label,touch)
          count++
          const title=(touch?'touch':'keys')+'-'+label
          if(label.startsWith('shore-')){
            const heading=document.getElementById('distance').textContent
            const past=document.getElementById('pastContact')
            const live=document.getElementById('liveContact').textContent
            const aid=touch?'已断视线\n点十字治疗会减速':'已断视线\nQ 治疗会减速'
            const expected=label==='shore-aid'?aid:label==='shore-empty'?'已断视线':''
            const distance=label==='shore-lock'?'绕短墙 · 撤离 62 m':'穿箱巷 · 撤离 53 m'
            if(heading!==(innerWidth<350?distance.replace('撤离 ',''):distance) ||
              past.textContent!==expected || (expected && !past.offsetWidth) ||
              (label==='shore-lock' && !live.includes('守卫锁定')) ||
              (label==='shore-steps' && !live.includes('脚步')))
              issues.push({title,problem:'stale shore direction or conflicting contact'})
          }
          if(label==='exit-body'){
            const hint=document.getElementById('hint').textContent
            if(!hint.includes('撤离 3s') || !hint.includes('守卫包会报警'))
              issues.push({title,problem:'unannounced search in exit'})
          }
          if(label.startsWith('seal')){
            const goal=document.querySelector('#distance').textContent
            const hint=document.querySelector('#hint').innerText
            if(label==='seal-dual'){
              if(!document.querySelector('#contact').textContent.includes('东西箱报警') ||
                sounds.filter(s=>s==='seal').length!==1 || !document.getElementById('routeBtn').disabled)
                issues.push({title,problem:'dual pickup warnings not combined'})
            }else if(label==='seal-lost'){
              if(hint || !document.getElementById('actionNote').textContent.includes('另搜物资') ||
                !document.querySelector('#contact').textContent.includes('东箱报警'))
                issues.push({title,problem:'wrong empty bag instruction'})
            }else if(label==='seal-open'){
              if(!goal.includes('撤离点') || !document.querySelector('#contact').textContent.includes('东箱报警') ||
                !sounds.includes('seal') || !document.querySelector('#actionNote').textContent.includes('引航密钥'))
                issues.push({title,problem:'sealed pickup lost its alarm, cargo or exit'})
            }else{
              const pinned=label!=='seal-trade'
              const cargo={'seal-trade':'换出防水胶带，净增 6,420','seal-keep':'保留铱金样本，货值不变',
                'seal-even':'保留潮汐底图，货值不变'}[label]||'东箱 6,800'
              if(!goal.includes(pinned?'东箱':'撤离点') || !hint.includes('会报警') || !hint.includes(cargo) ||
                (label==='seal-held' && !hint.includes('松开')) ||
                (label==='seal-full' && !hint.includes('包满')) ||
                document.getElementById('routeBtn').getAttribute('aria-pressed')!==String(pinned))
                issues.push({title,problem:'missing cost, reward or action before opening'})
            }
          }
          if((label.startsWith('aid-') || label==='treat') && document.querySelector('.vitals.rescue,#useAid.rescue'))
            issues.push({title,problem:'unavailable treatment is pulsing'})
          if(label.startsWith('aid-')){
            const expected={'aid-full':'已满血','aid-empty':'无药包','aid-swap':'换枪中','aid-reload':'换弹中'}[label]
            const hint=document.getElementById('aidHint'),btn=document.getElementById('useAid')
            if(hint.hidden || hint.innerText!==expected || btn.dataset.reason!==expected ||
               btn.getAttribute('aria-description')!==expected || !document.getElementById('capacity').hidden ||
               !document.getElementById('firstAid').hasAttribute('hidden') || !document.querySelector('.vitals.unavailable'))
              issues.push({title,problem:'incorrect unavailable treatment cue'})
          }
          if(label==='crossfire'){
            const box=id=>document.getElementById(id).getBoundingClientRect()
            const life=box('life'),lost=box('wound')
            if(lost.width<=life.width || lost.height>life.height*.4 || Math.abs(lost.bottom-life.bottom)>.1 ||
               Math.abs(life.width/lost.width-.24)>.002 || document.querySelector('.vitals.unavailable'))
              issues.push({title,problem:'incorrect recent damage trace'})
          }
          if(label.startsWith('peer-')){
            const root=document.getElementById('message')
            const line=root.innerText.replace(/\s+/gu,'')
            const expected=label==='peer-loot' ? '对手已撤离' : '对手已离开'
            const peer=!['peer-wait','peer-clear','peer-other'].includes(label)
            const kill=!['peer-wait','peer-clear','peer-expired','peer-loot'].includes(label)
            if(root.hidden!==(label==='peer-clear') || line.includes(expected)!==peer ||
                line.includes('玩家交火保护·1s')!==(label==='peer-wait') ||
                line.includes('击倒守卫×2')!==kill ||
                (label==='peer-loot' && (!line.includes('12,600') || !line.includes('弹药+20'))))
              issues.push({title,problem:'wrong overlap or expiry for raid and room information',line})
          }
          if(label.startsWith('pack') || label==='extract'){
            const pending=['pack','pack-held','pack-search'].includes(label)
            const ordinary=label==='extract'
            const triggered=!ordinary && !pending
            const own=triggered && label!=='pack-other'
            const warning=document.getElementById('contact')
            const hint=document.getElementById('hint')
            if(pending && (hint.parentElement.hidden || !hint.textContent.includes('会报警') ||
                label==='pack-held' && !hint.textContent.includes('松开') ||
                label==='pack-search' && !hint.textContent.includes('正在搜索')))
              issues.push({title,problem:'missing risk before search'})
            if(warning.textContent.includes('背包报警')!==(triggered && label!=='pack-glint') ||
                triggered && warning.hidden || label==='pack-glint' && !warning.textContent.includes('狙击'))
              issues.push({title,problem:'alarm priority'})
            if(label==='pack-open' && innerWidth<=540){
              const line=(el,text)=>{
                const nodes=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
                while(nodes.nextNode()){
                  const node=nodes.currentNode,i=node.data.indexOf(text)
                  if(i<0)continue
                  const range=document.createRange()
                  range.setStart(node,i)
                  range.setEnd(node,i+text.length)
                  return range.getBoundingClientRect().top
                }
                throw Error('Expected '+text+' in '+el.textContent)
              }
              const message=document.getElementById('message')
              if(line(warning,'报警')!==line(warning,'出口') || line(warning,'脚步')<=line(warning,'出口'))
                issues.push({title,problem:'alarm and bearing split'})
              const amount=message.querySelector('.credits')
              const badge=amount && getComputedStyle(amount,'::before')
              if(!amount || amount.textContent!=='12,600' || amount.getClientRects().length!==1 ||
                !parseFloat(badge.width) || badge.clipPath==='none' || line(message,'弹药')!==line(message,'+20'))
                issues.push({title,problem:'orphan pickup amount'})
            }
            for(const [event,expected] of [['seal',triggered],['loot',own],['cache',ordinary]]){
              if(sounds.filter(x=>x===event).length!==Number(expected))
                issues.push({title,problem:'unexpected '+event+' sound count'})
            }
          }
          if(label==='lost-heal' && (!document.getElementById('treatment').hidden ||
            document.getElementById('capacity').hidden || document.getElementById('hp').textContent!=='0' ||
            !document.getElementById('lastHit').textContent.includes('SM-36')))
            issues.push({title,problem:'dressing survived defeat'})
          if(label==='moving-heal'){
            const hint=document.getElementById('hint')
            if(hint.parentElement.hidden || !hint.textContent.includes('可移动') ||
              document.getElementById('firstAid').hasAttribute('hidden') ||
              !document.getElementById('treatment').hidden ||
              Math.abs(parseFloat(document.getElementById('meter').style.width)-35)>.01)
              issues.push({title,problem:'missing move while treating cue'})
          }
          if(label==='treat' || label==='bridge' || label==='dressed'){
            const treating=label!=='dressed'
            const expected=label==='bridge'?'100':'70'
            const treatment=document.getElementById('treatment')
            const progress=document.getElementById('treatmentBar')
            const aid=document.getElementById('firstAid').getBoundingClientRect()
            const timer=document.getElementById('task').getBoundingClientRect()
            if((aid.width>0)!==treating || document.getElementById('crosshair').hidden!==treating ||
              treating && (aid.width<28 || aid.height<28 || aid.width>40 || aid.height>40 ||
              Math.hypot(aid.x+aid.width/2-innerWidth/2,aid.y+aid.height/2-innerHeight/2)<33 ||
              aid.left<0 || aid.top<0 || aid.bottom>innerHeight || aid.right>innerWidth ||
              (aid.right>timer.left && aid.left<timer.right && aid.top<timer.bottom && aid.bottom>timer.top) ||
              Number(document.getElementById('aidArc').getAttribute('stroke-dashoffset'))!==100-Number(expected)))
              issues.push({title,problem:'incorrect healing reticle'})
            if(!document.getElementById('hint').innerText.includes('撤离中') ||
              Math.abs(parseFloat(document.getElementById('meter').style.width)-78)>.01 ||
              treatment.hidden===treating || document.getElementById('capacity').hidden!==treating ||
              treating && (progress.clientWidth<33 || progress.getAttribute('aria-valuenow')!==expected ||
                progress.style.getPropertyValue('--progress')!==expected+'%'))issues.push({title,problem:'missing parallel timers'})
          }
          if(label.startsWith('relay-')){
            const cue=document.getElementById('contact')
            const primary=document.getElementById('liveContact'),extra=document.getElementById('relayContact')
            const resume=label.endsWith('-resume')
            const lock=label.includes('-lock') && !resume
            const seal=label==='relay-seal'
            const sent=label.endsWith('-sent')
            const calling=!sent && !/-(stop|other|expired)$/.test(label)
            const split=(lock || seal) && (calling || sent)
            const progress=resume?'75%':label.endsWith('-zero')?'0%':'45%'
            if(cue.classList.contains('relay')!==calling || cue.classList.contains('sniper')!==lock ||
              cue.style.getPropertyValue('--lock')!==(lock?'83%':calling && !seal?progress:'') ||
              cue.textContent.includes('通信兵呼援')!==calling ||
              cue.textContent.includes('增援已出发')!==sent ||
              primary.textContent.includes('东箱报警')!==seal ||
              primary.textContent.includes('狙击')!==lock || !primary.textContent.includes('右侧脚步') ||
              label==='relay-lock-pair' && !primary.textContent.includes('右侧、前方狙击') ||
              label==='relay-lock-history' && !cue.textContent.includes('瞄准中断 · 前方') ||
              !!extra.offsetHeight!==split || !!extra.offsetWidth!==split ||
              (split && calling)!==getComputedStyle(extra).backgroundImage.includes('linear-gradient') ||
              (lock && split)!==getComputedStyle(primary).backgroundImage.includes('linear-gradient') ||
              extra.style.getPropertyValue('--call')!==(split && calling?progress:'') ||
              split && !extra.innerText.includes(calling?'通信兵呼援 · 进掩体打断':'增援已出发 · 转移位置'))
              issues.push({title,problem:'wrong relay target, meter or warning priority'})
          }
          if(label==='double-lock'){
            const cue=document.getElementById('contact')
            if(!cue.textContent.includes('右侧、前方狙击 · 找掩体') ||
              !cue.textContent.includes('右侧脚步') || cue.style.getPropertyValue('--lock')!=='83%')
              issues.push({title,problem:'missing second sniper or incorrect progress'})
          }
          if(label==='lost-lock'||label==='clear-lock'){
            const cue=document.getElementById('contact')
            const live=label==='lost-lock'
            if(cue.classList.contains('sniper')!==live ||
               cue.style.getPropertyValue('--lock')!==(live?'60%':'') ||
               document.getElementById('pastContact').textContent!==(live?'瞄准中断 · 右侧':'瞄准中断 · 右侧、前方') ||
               !cue.textContent.includes('右侧脚步') || cue.textContent.includes('前方狙击')!==live)
              issues.push({title,problem:'stale sniper meter or lost contact'})
          }
          if(label==='crossfire'){
            const hurt=document.getElementById('damage').style
            const [x,y]=hurt.getPropertyValue('--bearing').split(' ').map(parseFloat)
            const dx=innerWidth*(x-50),dy=innerHeight*(y-50)
            const miss=document.getElementById('whiz')
            if(!(dx>0 && dy<0 && Math.abs(dx+dy)<.02*innerWidth) ||
               miss.hidden || !miss.style.transform.includes('rotate(-') ||
               !document.querySelector('.vitals.critical.rescue') || !document.querySelector('#useAid.rescue') ||
               Math.abs(Number(hurt.opacity)-(touch ? .58 : 1))>.01)
              issues.push({title,problem:'wrong impact bearing, near miss or reduced flash'})
          }
          if(label.endsWith('scope')){
            const x=document.getElementById('rangeValue').getBoundingClientRect().x
            if(priorX!=null && Math.abs(x-priorX)>.25)issues.push({title,problem:'shifting range'})
            priorX=x
          }
          const r=document.getElementById('crosshair').getBoundingClientRect()
          const x=r.width?r.x+r.width/2:innerWidth/2
          const y=r.height?r.y+r.height/2:innerHeight/2
          const half=Math.max(22,r.width/2)
          const rectangles=[{id:'aim',left:x-half,top:y-half,right:x+half,bottom:y+half}]
          for(const node of document.querySelectorAll('.hud aside,#watch,#heading,.hud button,#pad,#identify,#rangeValue,#contact,#message,#task,.keys,.vitals')){
            const {x,y,width:w,height:h}=node.getBoundingClientRect()
            if(w<1||h<1)continue
            const id=node.id||node.dataset.input||node.className||node.localName
            function warn(reason){issues.push({title,problem:id+' '+reason})}
            if(x<-.5||y<-.5||x+w>innerWidth+.5||y+h>innerHeight+.5)warn('offscreen')
            else if(x<insets.left-.5 || y<insets.top-.5 || x+w>innerWidth-insets.right+.5 ||
              y+h>innerHeight-insets.bottom+.5)warn('outside safe area')
            if(node.scrollWidth>node.clientWidth+2)warn('overflow')
            if(touch && node.matches('button,#pad')){
              if(Math.min(w,h)<44)warn('small')
              if(!node.contains(document.elementFromPoint(x+w/2,y+h/2)))warn('blocked')
            }
            for(const other of rectangles){
              if(id==='routeBtn' && other.id==='aside')continue // same map and its hit area
              if(Math.min(x+w,other.right)-Math.max(x,other.left)>1 &&
                Math.min(y+h,other.bottom)-Math.max(y,other.top)>1)warn('covers '+other.id)
            }
            rectangles.push({id,left:x,top:y,right:x+w,bottom:y+h})
          }
        }
      }
      return {issues,count}
    },insets)
    const size=left||right||top||bottom?`${width}x${height}-${left}-${right}`:width
    total+=count
    for(const {problem,title} of issues){
      const record=failures[problem]??={count:0,sizes:new Set(),example:title}
      record.count++
      record.sizes.add(size)
    }
    if(out && [320,568,740,844,1280].includes(width))for(const view of ['entry','scope','peer-late','peer-scope','peer-loot','crossfire','double-lock','extract','aid-full','aid-empty','lost-heal','moving-heal','treat','range-scope','down-left','down-glass','pack','pack-held','pack-open','pack-other']){
      await page.evaluate(label=>window.layout(label,true),view)
      await page.screenshot({path:join(out,(width===320 && height===640?'320x640':size)+'-'+view+'.png')})
    }
  }
  console.log('checked',total,'HUD layouts and',bags,'backpacks')
  for(const [key,v] of Object.entries(failures)){
    console.log(key,v.count,[...v.sizes].join(','),v.example)
  }
  assert.deepEqual(errors,[])
  assert.equal(Object.keys(failures).length,0)
}finally{
  await browser?.close()
  await server.close()
}
