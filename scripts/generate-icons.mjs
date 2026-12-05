import sharp from 'sharp'

const source = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="#17221b"/><path d="M144 192L256 132L368 192L256 252Z" fill="#c3f7d4"/><path d="M144 244L256 304L368 244" fill="none" stroke="#a4cbeb" stroke-width="26" stroke-linejoin="round"/><path d="M144 300L256 360L368 300" fill="none" stroke="#c3f7d4" stroke-width="26" stroke-linejoin="round"/></svg>',
)
for (const [size, name] of [
  [192, 'icon-192.png'],
  [512, 'icon-512.png'],
  [180, 'apple-touch-icon.png'],
]) {
  await sharp(source)
    .resize(size, size)
    .png()
    .toFile(new URL(`../public/${name}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))
  console.log(`Generated ${name} (${size}x${size})`)
}
