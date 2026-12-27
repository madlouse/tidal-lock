import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

// Both test pages inherit the normal game entry. The marker is present
// before the modules run so the normal stash is never read or modified.
export async function testPage(html) {
  const digest=createHash('sha256').update(html).digest('hex')
  const extra=(await readFile(new URL('./field-probe.html',import.meta.url),'utf8'))
    .replace('SOURCE_DIGEST',digest)
  return html.replace('<html lang="zh-CN"','<html lang="zh-CN" data-local-test')
    .replace('<title>潮汐禁区 · TIDAL LOCK','<title>潮汐禁区 · 本机实战测试')
    .replace('</body>',()=>extra+'\n</body>')
}
