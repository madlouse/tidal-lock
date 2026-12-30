import { ROLE_LABEL, weapon } from '../weapons.js'

// Slot numbers are also used by saved inspection shots. Keep them stable.
// New guards share a material with their base kit unless explicitly set.
export const models=[
  {name:'回收员',yaw:1.005,note:'橙色臂带　/　折叠双目镜　/　琥珀风镜'},
  {role:'sentry',name:'港区守卫',yaw:-.964,note:'红色臂带　/　盔前摄像头　/　冷色风镜'},
  {gun:'ar',note:'自动步枪　/　30 发弹匣　/　反射式瞄具'},
  {role:'raider',yaw:1.09,pitch:-.118,note:'轻型防撞盔　/　近身突入　/　SM-36'},
  {role:'marksman',yaw:-1.118,note:'伪装披肩　/　远距警戒　/　SR-5'},
  {gun:'smg',note:'冲锋枪　/　36 发弹匣　/　快速连射'},
  {gun:'sr',note:'狙击枪　/　5 发弹匣　/　4 倍瞄具'},
  {role:'signal',yaw:.96,pitch:.025,note:'黄盔双天线　/　呼叫增援　/　AR-30'},
].map(m=>({...m,name:m.name??(m.gun?weapon(m.gun).name:ROLE_LABEL[m.role])}))

export const order=[0,1,7,3,4,2,5,6]
