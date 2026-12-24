import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const asset = (name) => new URL(`../public/${name}`, import.meta.url)
const master = await readFile(asset('brand/stack.svg'), 'utf8')
const mark = master.match(/<g id="mark">[\s\S]*?<\/g>/)?.[0]
if (!mark) throw new Error('The Stack master SVG needs a standalone group named mark.')

const inverse = (svg) => svg
  .replaceAll('#129268', '#A0EBC9')
  .replaceAll('#07664E', '#57D7A9')
  .replaceAll('#103F39', '#20A77A')
  .replaceAll('#152E2A', '#F0F5F0')
const mono = (svg, ink) => svg.replace(/fill="#[0-9A-F]{6}"/gi, `fill="${ink}"`)

// The mark occupies the first 100 units of the master. Scale about the optical centre, not the top-left.
function square(art, size, tile) {
  const background = tile ? `<rect width="100" height="100" rx="${tile.radius || 0}" fill="#0D2421"/>` : ''
  const content = tile ? `<g transform="translate(50 50) scale(${tile.scale}) translate(-50 -50)">${art}</g>` : art
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <title>Stack</title>
  ${background}${content}
</svg>\n`
}

const bright = inverse(mark)
const favicon = (size) => square(bright, size, { scale: 0.9, radius: 20 })
const appIcon = (size) => square(bright, size, { scale: 0.79 })
const vectors = {
  'brand/stack-dark.svg': inverse(master),
  'brand/stack-mono.svg': mono(master, '#101A19'),
  'brand/mark.svg': square(mark, 192),
  'brand/mark-dark.svg': square(bright, 192),
  'brand/mark-mono.svg': square(mono(mark, '#101A19'), 192),
  'favicon.svg': favicon(48),
}
for (const [name, svg] of Object.entries(vectors)) await writeFile(asset(name), svg)

async function png(name, svg) {
  const { width, height } = await sharp(Buffer.from(svg)).png().toFile(fileURLToPath(asset(name)))
  console.log(`Generated ${name} (${width}x${height})`)
}

for (const size of [16, 32, 48]) await png(`favicon-${size}.png`, favicon(size))
for (const size of [192, 512, 1024]) await png(`icon-${size}.png`, appIcon(size))
await png('apple-touch-icon.png', appIcon(180))
await png('icon-maskable-512.png', square(bright, 512, { scale: 0.74 }))
await png('badge-96.png', square(mono(mark, '#FFFFFF'), 96))
