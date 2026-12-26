import { createServer } from 'node:http'
import { attachRooms } from '../server/rooms.js'
const server = createServer((_, res) => {
  res.writeHead(426, { 'Content-Type':'text/plain' })
  res.end('WebSocket required')
})
attachRooms(server)
export default server
