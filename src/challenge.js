// Shorter calls for help and less idle time change the decision window.
// The same damage model, loot, player loadout, cover and objectives apply.
export const LEVELS={
  scout:{label:'侦察',hint:'反应较慢，适合熟悉路线',radio:32,delay:1.35,pause:1.35,accuracy:-.16,lock:1.75},
  standard:{label:'标准',hint:'中路遇反光，向右借矮墙隐蔽',radio:39,delay:1,pause:1,accuracy:0,lock:1.28},
  lockdown:{label:'封锁',hint:'增援更快，先用长镜找远哨',radio:53,delay:.67,pause:.77,accuracy:.15,lock:.94},
}
export const difficulty=value=>typeof value==='string' && Object.hasOwn(LEVELS,value)?value:'standard'
