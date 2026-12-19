import { mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const files = await readdir('dist', { recursive: true })
const maps = files.filter(file => file.endsWith('.map'))
if (!maps.length) throw new Error('No source maps found')
for (const file of files.filter(name => name.endsWith('.js'))) {
  if (!maps.includes(file + '.map')) throw new Error('Missing source map for ' + file)
}
await rm('sourcemaps', { recursive: true, force: true })
for (const file of maps) {
  const source = join('dist', file)
  const target = join('sourcemaps', file)
  const map = JSON.parse(await readFile(source, 'utf8'))
  if (map.sourcesContent?.some(text => text != null)) throw new Error('Unexpected embedded source code')
  if (!(await stat(source.slice(0, -4))).isFile()) throw new Error('Missing bundle for ' + file)
  await mkdir(dirname(target), { recursive: true })
  await rename(source, target)
}
console.log('Separated', maps.length, 'source map(s)')
