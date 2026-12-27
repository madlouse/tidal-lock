import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const local='http://localhost:3000'
const browserName=process.env.TIDAL_BROWSER||'chromium'
if(!['chromium','firefox','webkit'].includes(browserName))throw Error('Unknown TIDAL_BROWSER')
const baseURL=process.env.GAME_URL || local
// A remote proxy cannot reach the Vite preview on this machine.
const isLocal=['localhost','127.0.0.1','[::1]'].includes(new URL(baseURL).hostname)
const proxy=!isLocal && process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY} : undefined
export default defineConfig({
  testDir:'./tests',testMatch:'**/*.spec.js',workers:1,timeout:65000,
  expect:{timeout:12000},
  outputDir:process.env.EVIDENCE_DIR||'test-results',
  reporter:'list',
  use:{
    browserName,
    baseURL, viewport:{width:1280,height:720},
    screenshot:'only-on-failure', trace:process.env.TRACE?'retain-on-failure':'off',
    launchOptions:browserName==='chromium' ? {
      proxy,executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
      args:['--enable-unsafe-swiftshader']
    } : {proxy,executablePath:process.env.TIDAL_BROWSER_PATH}
  },
  webServer:process.env.GAME_URL?undefined:{command:'npm run dev',url:local,reuseExistingServer:true}
})
