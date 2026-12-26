import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const local='http://localhost:3000'
export default defineConfig({
  testDir:'./tests',testMatch:'**/*.spec.js',workers:1,timeout:65000,
  expect:{timeout:12000},
  outputDir:process.env.EVIDENCE_DIR||'test-results',
  reporter:'list',
  use:{
    baseURL:process.env.GAME_URL || local, viewport:{width:1280,height:720},
    screenshot:'only-on-failure', trace:process.env.TRACE?'retain-on-failure':'off',
    launchOptions:{proxy:process.env.GAME_URL && process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY} : undefined,executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--enable-unsafe-swiftshader']}
  },
  webServer:process.env.GAME_URL?undefined:{command:'npm run dev',url:local,reuseExistingServer:true}
})
