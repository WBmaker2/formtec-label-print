import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const baseUrl = 'https://wbmaker2.github.io/formtec-label-print';
const presets = JSON.parse(await readFile(path.join(root, 'src/data/builtinPresets.json'), 'utf8'));
const today = new Date().toISOString().slice(0, 10);

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

function pageHtml(preset) {
  const count = preset.cols * preset.rows;
  const title = `폼텍 ${preset.code} 라벨 양식 · ${preset.cols}×${preset.rows} ${count}칸 (${preset.labelWidthMm}×${preset.labelHeightMm}mm)`;
  const description = `폼텍 ${preset.code} 라벨지(A4 ${preset.cols}×${preset.rows}, ${count}칸, ${preset.labelWidthMm}×${preset.labelHeightMm}mm)에 맞춰 내용을 입력하고 100% 실제 크기로 인쇄하는 무료 웹 도구입니다. 설치·회원가입 없이 브라우저에서 동작합니다.`;
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} | 3114 라벨프린트</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="theme-color" content="#0d5c4d" />
  <link rel="canonical" href="${baseUrl}/specs/${preset.code}/" />
  <link rel="icon" type="image/svg+xml" href="../../favicon.svg" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="website" />
  <style>
    :root { --bg:#f2efe7; --surface:#fff; --ink:#171b1a; --muted:#5c6764; --line:#dcd6c9; --accent:#0d5c4d; --accent-strong:#094538; --tint:#e3efe9; }
    * { box-sizing: border-box; }
    body { margin:0; background:var(--bg); color:var(--ink); font-family:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Noto Sans KR',sans-serif; line-height:1.6; word-break:keep-all; }
    a { color:inherit; }
    .wrap { max-width:920px; margin:0 auto; padding:0 24px; }
    header { border-bottom:1px solid var(--line); background:rgba(242,239,231,.9); }
    header .wrap { display:flex; align-items:center; justify-content:space-between; gap:16px; min-height:64px; }
    .brand { font-weight:780; text-decoration:none; letter-spacing:-.02em; }
    .brand span { color:var(--accent); }
    header a.back { color:var(--muted); font-size:13px; text-decoration:none; }
    header a.back:hover { color:var(--ink); text-decoration:underline; }
    main { padding:56px 0 64px; }
    .eyebrow { color:var(--accent); font-size:13px; font-weight:750; letter-spacing:.06em; margin:0 0 12px; }
    h1 { font-size:clamp(30px,5vw,48px); line-height:1.16; letter-spacing:-.04em; margin:0; font-weight:820; }
    .lead { margin:18px 0 0; max-width:66ch; color:#343d3a; font-size:16.5px; line-height:1.75; }
    .actions { display:flex; flex-wrap:wrap; gap:10px; margin:28px 0 36px; }
    .btn { display:inline-flex; align-items:center; justify-content:center; min-height:48px; padding:0 22px; border-radius:12px; text-decoration:none; font-weight:700; font-size:15px; }
    .btn-primary { background:var(--accent); color:#fff; }
    .btn-primary:hover { background:var(--accent-strong); }
    .btn-secondary { background:var(--surface); color:var(--ink); border:1px solid #c2bbab; }
    .card { background:var(--surface); border:1px solid var(--line); border-radius:18px; padding:24px; box-shadow:0 2px 8px rgba(23,27,26,.05); }
    h2 { font-size:21px; letter-spacing:-.02em; margin:0 0 14px; }
    table { width:100%; border-collapse:collapse; font-size:14.5px; }
    th, td { padding:11px 8px; border-bottom:1px solid var(--line); text-align:left; vertical-align:top; }
    th { width:38%; color:var(--muted); font-weight:600; }
    tr:last-child th, tr:last-child td { border-bottom:0; }
    .grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; margin-top:16px; }
    .tile { background:#faf8f3; border:1px solid var(--line); border-radius:12px; padding:14px 16px; }
    .tile strong { display:block; font-size:13px; color:var(--accent-strong); margin-bottom:2px; }
    .tile span { font-size:13px; color:var(--muted); line-height:1.55; }
    .note { margin-top:22px; color:var(--muted); font-size:12.5px; line-height:1.7; }
    footer { border-top:1px solid var(--line); padding:22px 0 34px; color:var(--muted); font-size:12.5px; }
    @media (max-width:640px) { .grid { grid-template-columns:1fr; } main { padding:36px 0 44px; } .card { padding:18px; } }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <a class="brand" href="../../">3114 <span>라벨프린트</span></a>
      <a class="back" href="../../specs/">전체 규격 보기</a>
    </div>
  </header>
  <main class="wrap">
    <p class="eyebrow">A4 · ${preset.cols}×${preset.rows} · ${count}칸</p>
    <h1>폼텍 ${escapeHtml(preset.code)} 라벨,<br />입력하고 바로 인쇄하세요.</h1>
    <p class="lead">${escapeHtml(preset.description)}. 이 페이지의 ‘${escapeHtml(preset.code)}로 시작하기’를 누르면 ${escapeHtml(preset.code)} 규격이 선택된 편집기가 열립니다. 설치나 회원가입 없이 브라우저에서만 동작하며, 입력한 내용은 서버로 전송되지 않습니다.</p>
    <div class="actions">
      <a class="btn btn-primary" href="../../?spec=${preset.code}">${escapeHtml(preset.code)}로 시작하기</a>
      <a class="btn btn-secondary" href="../../#templates">다른 규격 보기</a>
    </div>
    <section class="card" aria-labelledby="spec-title">
      <h2 id="spec-title">${escapeHtml(preset.code)} 라벨 규격</h2>
      <table>
        <tbody>
          <tr><th scope="row">품번</th><td>폼텍 ${escapeHtml(preset.code)} (${escapeHtml(preset.name)})</td></tr>
          <tr><th scope="row">용지</th><td>A4 세로, ${preset.pageWidthMm} × ${preset.pageHeightMm} mm</td></tr>
          <tr><th scope="row">배치</th><td>${preset.cols}열 × ${preset.rows}행, 총 ${count}칸</td></tr>
          <tr><th scope="row">라벨 1칸</th><td>${preset.labelWidthMm} × ${preset.labelHeightMm} mm</td></tr>
          <tr><th scope="row">여백</th><td>왼쪽 ${preset.marginLeftMm} mm · 위 ${preset.marginTopMm} mm</td></tr>
          <tr><th scope="row">간격(칸 시작점 기준)</th><td>가로 ${preset.pitchXMm} mm · 세로 ${preset.pitchYMm} mm</td></tr>
          <tr><th scope="row">추천 용도</th><td>${escapeHtml(preset.description)}</td></tr>
        </tbody>
      </table>
    </section>
    <div class="grid">
      <div class="tile"><strong>100% 실제 크기</strong><span>A4·세로·여백 없음·배율 100%로 라벨 위치에 정확히 맞춰 인쇄합니다.</span></div>
      <div class="tile"><strong>정렬 테스트</strong><span>${count}칸 외곽선과 100mm 자로 프린터 오차를 확인하고 X/Y 보정값을 저장합니다.</span></div>
      <div class="tile"><strong>일괄 입력</strong><span>붙여넣기·CSV·XLSX·시퀀스로 여러 라벨을 한 번에 채우고 이미지·2단·표·QR·바코드를 넣습니다.</span></div>
    </div>
    <p class="note">규격 수치는 폼텍 카탈로그와 호환 규격 자료를 바탕으로 한 참고값입니다. 실제 재단 위치는 라벨지 생산 로트와 프린터에 따라 차이가 날 수 있으므로 처음에는 정렬 테스트 페이지로 확인해 주세요. 폼텍(Formtec)은 코스틱폼텍(주)의 상표이며, 이 도구는 제조사 공식 앱이 아닌 규격 호환 도구입니다.</p>
  </main>
  <footer>
    <div class="wrap"><a href="../../">3114 라벨프린트 홈</a> · <a href="../../?spec=${preset.code}">${escapeHtml(preset.code)} 편집기 열기</a></div>
  </footer>
</body>
</html>
`;
}

const indexHtml = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>폼텍 라벨 규격 안내 | 3114 라벨프린트</title>
  <meta name="description" content="폼텍 3114, 3108, 3107, 3112, 3116, 3118, 3120, 3203 라벨 규격을 확인하고 해당 규격으로 바로 인쇄하세요." />
  <link rel="canonical" href="${baseUrl}/specs/" />
  <style>
    body{margin:0;background:#f2efe7;color:#171b1a;font-family:'Pretendard Variable',Pretendard,-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;line-height:1.6}
    .wrap{max-width:920px;margin:0 auto;padding:48px 24px}
    h1{font-size:34px;letter-spacing:-.03em;margin:0 0 10px}
    p{color:#5c6764}
    ul{list-style:none;padding:0;margin:24px 0 0;display:grid;gap:10px}
    a{display:flex;justify-content:space-between;gap:12px;padding:16px 18px;border:1px solid #dcd6c9;border-radius:12px;background:#fff;text-decoration:none;color:inherit}
    a:hover{border-color:#0d5c4d}
    strong{font-size:16px}span{color:#5c6764;font-size:13.5px}
    .back{display:inline-block;margin-top:20px;color:#0d5c4d;font-weight:700}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>폼텍 라벨 규격 안내</h1>
    <p>규격을 고르면 해당 규격이 선택된 편집기가 열립니다. 3114 외 규격도 같은 편집기에서 정렬 테스트·일괄 입력·이미지·표·QR·바코드를 사용할 수 있습니다.</p>
    <ul>
      ${presets
        .map(
          (preset) =>
            `<li><a href="${preset.code}/"><strong>폼텍 ${preset.code} · ${preset.cols}×${preset.rows} ${preset.cols * preset.rows}칸</strong><span>${preset.labelWidthMm}×${preset.labelHeightMm}mm · ${escapeHtml(preset.description)}</span></a></li>`,
        )
        .join('\n      ')}
    </ul>
    <a class="back" href="../">3114 라벨프린트 홈으로</a>
  </div>
</body>
</html>
`;

await mkdir(path.join(publicDir, 'specs'), { recursive: true });
for (const preset of presets) {
  const dir = path.join(publicDir, 'specs', preset.code);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), pageHtml(preset), 'utf8');
}
await writeFile(path.join(publicDir, 'specs', 'index.html'), indexHtml, 'utf8');

const urls = [`${baseUrl}/`, `${baseUrl}/specs/`, ...presets.map((preset) => `${baseUrl}/specs/${preset.code}/`)];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
  .map((url) => `  <url><loc>${url}</loc><lastmod>${today}</lastmod></url>`)
  .join('\n')}\n</urlset>\n`;
await writeFile(path.join(publicDir, 'sitemap.xml'), sitemap, 'utf8');
await writeFile(
  path.join(publicDir, 'robots.txt'),
  `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`,
  'utf8',
);

console.log(`규격 페이지 ${presets.length}개와 sitemap.xml, robots.txt를 생성했습니다.`);
