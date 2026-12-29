import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

// Both test pages inherit the normal game entry. The marker is present
// before the modules run so the normal stash is never read or modified.
export async function testPage(html) {
  const digest=createHash('sha256').update(html).digest('hex')
  // Embed the same no-network reader in a sandboxed frame, including
  // in the single-file download. No record is put in a URL or storage.
  const reader=await readFile(new URL('./device-comparison.html',import.meta.url),'utf8')
  const probe=await readFile(new URL('./shot-completion.mjs',import.meta.url),'utf8')
  // A measurement applies to one exact game entry only. An offline
  // build, or a later release without fresh samples, stays self-contained.
  const cloud=JSON.parse(await readFile(new URL('./cloud-trials.json',import.meta.url),'utf8'))
    .filter(row=>row.data.base===digest)
  const extra=(await readFile(new URL('./field-probe.html',import.meta.url),'utf8'))
    .replace('SOURCE_DIGEST',digest)
    .replace('CLOUD_TRIALS',()=>JSON.stringify(cloud).replaceAll('<','\\u003c'))
    .replace('/* DRAW_CHECK */',()=>probe)
    .replace('READER_DOCUMENT',()=>JSON.stringify(reader).replaceAll('<','\\u003c'))
  return html.replace('<html lang="zh-CN"','<html lang="zh-CN" data-local-test')
    .replace('<title>潮汐禁区 · TIDAL LOCK','<title>潮汐禁区 · 本机实战测试')
    .replace('</body>',()=>extra+'\n</body>')
}
