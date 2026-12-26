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
    screenshot:'only-on-failure', trace:'retain-on-failure',
    launchOptions:{executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--enable-unsafe-swiftshader']}
  },
  webServer:process.env.GAME_URL?undefined:{command:'npm run dev',url:local,reuseExistingServer:true}
})
