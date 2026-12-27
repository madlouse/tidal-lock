// Build an optional single-file test with the same runtime and sampling
// path as the hosted check.html. It has an independent local profile.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { testPage } from './test-page.mjs'

const dir=resolve(process.argv[2]||'dist-offline')
const source=await readFile(resolve(dir,'Tidal-Lock.html'),'utf8')
const result=await testPage(source)
await writeFile(resolve(dir,'Tidal-Lock-test.html'),result)
console.log('Local test edition built',result.length)
