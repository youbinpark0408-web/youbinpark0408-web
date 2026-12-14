import sharp from 'sharp';
const [out, ...pairs] = process.argv.slice(2);
// pairs: label beforePath afterPath ...
const rows = [];
for (let i = 0; i < pairs.length; i += 3) rows.push(pairs.slice(i, i + 3));
const W = 600, H = 300, pad = 16, head = 36;
const comps = [];
let y = 0;
const svgText = (t, w, h, size = 18, color = '#c9d1ff') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><text x="4" y="${h - 10}" font-family="Segoe UI, Arial" font-size="${size}" fill="${color}">${t}</text></svg>`);
for (const [label, b, a] of rows) {
  comps.push({ input: svgText(`${label} — before`, W, head), left: pad, top: y });
  comps.push({ input: svgText(`${label} — after`, W, head, 18, '#8fe3ff'), left: pad * 2 + W, top: y });
  y += head;
  comps.push({ input: await sharp(b).resize(W, H, { fit: 'cover', kernel: 'nearest' }).toBuffer(), left: pad, top: y });
  comps.push({ input: await sharp(a).resize(W, H, { fit: 'cover', kernel: 'nearest' }).toBuffer(), left: pad * 2 + W, top: y });
  y += H + pad;
}
await sharp({ create: { width: W * 2 + pad * 3, height: y, channels: 3, background: '#0d1117' } }).composite(comps).png().toFile(out);
console.log(out);
