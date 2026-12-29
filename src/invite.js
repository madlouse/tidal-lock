// Only the room number travels. The host, path, loadout and identity
// always come from the receiving game, never from pasted link data.
export const WAIT_MS=90000
export const roomLink=(origin,code)=>origin+'/#room='+code

export function readInvite(text,origin){
  const match=/^#room=([1-9]\d{5})$/.exec(text)
  if(match)return match[1]
  const prefix=origin+'/#room='
  if(!text.startsWith(prefix))return ''
  const code=text.slice(prefix.length)
  return /^[1-9]\d{5}$/.test(code)?code:''
}
