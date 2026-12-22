import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const iconsDir = path.join(publicDir, 'icons');

const cells = [];
const colX = [170, 264];
const rowY = [110, 185, 260, 335];
let cellIndex = 0;
for (const y of rowY) {
  for (const x of colX) {
    cells.push(
      `<rect x="${x}" y="${y}" width="78" height="61" rx="7" fill="${cellIndex === 0 ? '#e3b341' : '#d7e7df'}"/>`,
    );
    cellIndex += 1;
  }
}

function iconSvg({ maskable = false } = {}) {
  const transform = maskable ? 'translate(256 256) scale(0.78) translate(-256 -256)' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#0d5c4d"/>
  <g ${transform ? `transform="${transform}"` : ''}>
    <rect x="146" y="78" width="220" height="356" rx="20" fill="#ffffff"/>
    ${cells.join('\n    ')}
    <path d="M126 116V96h24M386 116V96h-24M126 396v20h24M386 396v20h-24" fill="none" stroke="#e3b341" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="112" fill="#0d5c4d"/>
  <rect x="146" y="78" width="220" height="356" rx="20" fill="#ffffff"/>
  ${cells.join('\n  ')}
  <path d="M126 116V96h24M386 116V96h-24M126 396v20h24M386 396v20h-24" fill="none" stroke="#e3b341" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

await mkdir(iconsDir, { recursive: true });
await writeFile(path.join(publicDir, 'favicon.svg'), favicon, 'utf8');

const pngTargets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: false },
];

for (const target of pngTargets) {
  const svg = Buffer.from(iconSvg({ maskable: target.maskable }));
  await sharp(svg).resize(target.size, target.size).png().toFile(path.join(iconsDir, target.file));
}

console.log('아이콘 생성 완료: public/favicon.svg, public/icons/*.png');
