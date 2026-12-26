import { defineConfig } from 'vite'
import { attachRooms } from './server/rooms.js'
function attach(server) { attachRooms(server.httpServer) }
export default defineConfig({
  plugins: [{ name:'raid-server', configureServer:attach, configurePreviewServer:attach }],
  build: { chunkSizeWarningLimit:700 }
})
