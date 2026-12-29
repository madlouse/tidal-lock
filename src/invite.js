// Only the room number travels. The host, path, loadout and identity
// always come from the receiving game, never from pasted link data.
export const WAIT_MS=90000
// A guest may land on a different function instance. Only retry an
// explicit pre-game miss, on a fresh socket, with the same room code.
export const JOIN_DELAYS=[250,500,950,1600]
export const DIAL_MS=10000
export const roomLink=(origin,code)=>origin+'/#room='+code

export function readInvite(text,origin){
  const match=/^#room=([1-9]\d{5})$/.exec(text)
  if(match)return match[1]
  const prefix=origin+'/#room='
  if(!text.startsWith(prefix))return ''
  const code=text.slice(prefix.length)
  return /^[1-9]\d{5}$/.test(code)?code:''
}
