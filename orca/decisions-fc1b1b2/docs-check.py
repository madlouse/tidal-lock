from pathlib import Path
import subprocess as sp, re, json, urllib.parse as up
root=Path.cwd()
base='5a001e9558325f91237f9537ce74bec7a8d70a05'
titles={x['number']:x['title'] for x in json.load(open('inputs/titles.json'))}
table=['核心主线','角色与装备','动作与接触','枪械与视角','守卫与协同','预警与声音','关卡与遭遇','搜刮与撤离','输入与恢复','联机与权威','场景与材质','验收与交付']
expected={1:[0],2:[6,10],3:[7],4:[3,4],5:[3,1],6:[7],7:[8],8:[9],9:[11],10:[11],11:[5],12:[11],13:[6],14:[8],19:[8],20:[6],21:[4,6],22:[4],23:[7],30:[1,4],31:[6]}
pr={15:11,16:14,17:13,18:12,32:31,33:30}
queries={'角色装备和动作系统':[1,2],'Guard role gear animation':[1,2],'狙击与呼援并发':[5,4],'守卫呼援和狙击提示同时出现':[5],'':[],'crayon pinecone unrelated':[]}
out={}
def check_links(tree,files):
 nlinks=nanchors=0
 problems=[]
 for path in files:
  f=tree/path
  if not f.is_file() or not path.endswith('.md'):continue
  for m in re.finditer(r'\]\(([^)\s]+)',f.read_text()):
   url=m.group(1)
   if up.urlsplit(url).scheme or url.startswith('//'):continue
   item,_,fragment=up.unquote(url).partition('#')
   ref=(f.parent/item).resolve() if item else f
   nlinks+=1
   if not ref.exists():problems.append([path,url,'target']);continue
   if fragment and ref.suffix=='.md':
    nanchors+=1
    anchors=[re.sub(r'[^\w\- ]','',t.lower()).strip().replace(' ','-') for t in re.findall('^#{1,6} (.+)$',ref.read_text(),re.M)]
    if fragment not in anchors and 'id="'+fragment+'"' not in ref.read_text():problems.append([path,url,'anchor'])
 return {'links':nlinks,'anchors':nanchors,'review':problems}
for branch in ('pr34','integrated'):
 tree=root/branch
 files=sp.check_output(['git','diff','--name-only',base,'HEAD'],cwd=tree,text=True).splitlines()
 res=out[branch]={'markdown':check_links(tree,files)}
 def find(q):
  s=sp.check_output(['node',str(tree/'scripts/find-decisions.mjs'),q],cwd='/tmp',text=True,timeout=5)
  assert s.splitlines()[0]=='本分支 · 180 秒 · 96 × 96 m · 12 箱含 2 密件 · 单人默认巡逻 6 名守卫 · 双人 8 名守卫'
  assert 'docs/13-decisions.md#核心主线' in s
  choices=re.findall(r'^(.+) · 命中 ',s,re.M)
  assert len(choices)<=2
  if q and not choices:assert '没有匹配' in s
  if not q:assert '没有匹配' not in s and all(x in s for x in table[1:])
  return choices
 for q,c in queries.items():
  reply=find(q)
  assert reply[:len(c)]==[table[k] for k in c] and (c or not reply),(q,reply)
  res.setdefault('queries',{})[q]=reply
 for i,c in enumerate(table[1:],1):
  result=find(c);res.setdefault('by_name',{})[c]=result
  assert c in result
 for kind,groups in [('issues',expected),('pulls',{j:expected[k] for j,k in pr.items()})]:
  rows=[]
  for n,labels in groups.items():
   names=[table[i] for i in labels]; chosen=find(titles[n])
   rows.append({'number':n,'expected':names,'first_two':chosen,'match':names==chosen[:len(names)]})
  res[kind]=rows
  print(branch,kind,sum(r['match'] for r in rows),'/',len(rows),[r for r in rows if not r['match']])
 print(branch,res['markdown'])
json.dump(out,open('log/doc-results.json','w'),ensure_ascii=False,indent=2)
assert not any(x['markdown']['review'] for x in out.values())
