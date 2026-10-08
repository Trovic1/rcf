// Renders every app icon and splash from assets/icon.svg: Android launcher icons (legacy, round,
// adaptive foreground), Android splash screens, and the web favicon / home-screen icons.
// Run after changing the art: node scripts/make-icons.mjs
import sharp from 'sharp'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync, readdirSync } from 'node:fs'

const NAVY = '#171032'
const RES = 'android/app/src/main/res'
const svg = await readFile('assets/icon.svg')
const art = Buffer.from(svg.toString().replace(/<rect data-bg[^>]*\/>/, '')) // the art without its background
const full = await sharp(svg).resize(1024, 1024).png().toBuffer()
// legacy icons have no launcher padding of their own, so use a tighter crop of the art
const tight = await sharp(full).extract({ left: 120, top: 120, width: 784, height: 784 }).png().toBuffer()
const circle = (size) => Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`)

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [density, scale] of Object.entries(DENSITIES)) {
  const dir = `${RES}/mipmap-${density}`
  const icon = Math.round(48 * scale)
  await sharp(tight).resize(icon, icon).png().toFile(`${dir}/ic_launcher.png`)
  await sharp(tight).resize(icon, icon).composite([{ input: circle(icon), blend: 'dest-in' }]).png().toFile(`${dir}/ic_launcher_round.png`)
  const fg = Math.round(108 * scale)
  await sharp(art).resize(fg, fg).png().toFile(`${dir}/ic_launcher_foreground.png`)
}
await writeFile(`${RES}/values/ic_launcher_background.xml`,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${NAVY}</color>\n</resources>\n`)

// splash screens: keep each existing file's size, navy with the coupon in the middle
for (const dir of readdirSync(RES)) {
  const file = `${RES}/${dir}/splash.png`
  if (!existsSync(file)) continue
  const { width, height } = await sharp(file).metadata()
  const mark = await sharp(art).resize(Math.round(Math.min(width, height) * 0.9)).png().toBuffer()
  const out = await sharp({ create: { width, height, channels: 4, background: NAVY } })
    .composite([{ input: mark, gravity: 'center' }]).png().toBuffer()
  await writeFile(file, out)
}

// web
await mkdir('public/icons', { recursive: true })
await copyFile('assets/icon.svg', 'public/favicon.svg')
await sharp(tight).resize(180, 180).png().toFile('public/apple-touch-icon.png')
await sharp(tight).resize(192, 192).png().toFile('public/icons/icon-192.png')
await sharp(tight).resize(512, 512).png().toFile('public/icons/icon-512.png')
await sharp(full).resize(512, 512).png().toFile('public/icons/icon-maskable-512.png')
console.log('icons written')
