// Generates every visual asset for the profile card from live GitHub data.
// Zero dependencies. Requires Node 18+ (global fetch). Run by .github/workflows/update-card.yml
//
//   GH_TOKEN=... GH_USER=Shuhaiiiiib node scripts/generate.mjs
//
// For offline layout testing: GENERATE_FIXTURE=path/to/fixture.json node scripts/generate.mjs

import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'assets');

/* ───────────────────────── CONFIG (edit freely) ───────────────────────── */
const USER = process.env.GH_USER || process.env.GITHUB_REPOSITORY_OWNER || 'Shuhaiiiiib';

const CFG = {
  name: 'SHUHAIB AP',
  titleLine: 'FULL STACK DEVELOPER  ·  DIGITAL CREATOR',
  intro:
    'I’m Shuhaib AP, a developer and digital creator passionate about technology, automation, and innovation.',
  tagline: 'Development × Marketing × Creativity × Technology × Business',
  typing: [
    'Building modern web applications',
    'Developing WhatsApp bots & automation',
    'Exploring AI integrations',
    'Turning ideas into digital products',
  ],
  interests: [
    'Full Stack Development',
    'WhatsApp Bot Development',
    'Automation Systems',
    'AI Integrations',
    'Digital Marketing',
    'Branding & Creative Technology',
  ],
  // Mirrors the achievements shown on the public GitHub profile. GitHub has no API for these,
  // so this list is maintained by hand.
  achievements: [
    { mark: 'S', name: 'Starstruck', desc: 'Created a repository that has 16 stars.' },
    { mark: 'Q', name: 'Quickdraw', desc: 'Closed an issue or pull request within 5 minutes of opening.' },
    { mark: 'Y', name: 'YOLO', desc: 'Merged a pull request without a code review.' },
    { mark: 'D', name: 'Developer Program', desc: 'Member of the GitHub Developer Program.' },
  ],
  maxProjects: 4,
  year: new Date().getUTCFullYear(),
};

// MOTION=minimal (default): calm card, only the typing line + status dot move.
// MOTION=full: adds scanline, border chase, rotating rings, shimmer, waves.
const FULL = (process.env.MOTION || 'minimal') === 'full';
const mo = (svg) => (FULL ? svg : '');

const C = {
  bg: '#020806',
  primary: '#00FF99',
  secondary: '#006B46',
  text: '#D7F5E8',
  soft: '#9FCDB9',
  muted: '#6FA58C',
  deep: '#0A1F17',
};
const SANS = "'Segoe UI','Helvetica Neue',Arial,sans-serif";
const MONO = "'JetBrains Mono','SF Mono','Cascadia Code',Consolas,'Courier New',monospace";

/* ───────────────────────── helpers ───────────────────────── */
const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function wrap(text, max, maxLines = 99) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = trunc(kept[maxLines - 1] + ' …', max);
    return kept;
  }
  return lines;
}

// SMIL keyframe helper: list of [t, value] → <animate>
const anim = (attr, list, dur, extra = '') =>
  `<animate attributeName="${attr}" values="${list.map((p) => p[1]).join(';')}" keyTimes="${list
    .map((p) => p[0].toFixed(4))
    .join(';')}" dur="${dur}s" repeatCount="indefinite" ${extra}/>`;

const hex = (cx, cy, r) =>
  Array.from({ length: 6 }, (_, k) => {
    const a = ((-90 + 60 * k) * Math.PI) / 180;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

const star = (cx, cy, r) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (-90 + i * 36) * (Math.PI / 180);
    const rr = i % 2 ? r * 0.42 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${C.primary}"/>`;
};

const forkIcon = (x, y) =>
  `<g transform="translate(${x} ${y})" fill="none" stroke="${C.primary}" stroke-width="1.5" stroke-linecap="round">
    <circle cx="0" cy="0" r="2.4"/><circle cx="10" cy="0" r="2.4"/><circle cx="5" cy="12" r="2.4"/>
    <path d="M0 2.4V5q0 3 5 5M10 2.4V5q0 3-5 5"/></g>`;

/* ───────────────────────── shared card chrome ───────────────────────── */
function chrome(W, H, { r = 22, chase = 12, blobs = true } = {}) {
  const defs = `
  <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${C.primary}"/><stop offset=".5" stop-color="${C.secondary}"/><stop offset="1" stop-color="${C.primary}"/>
  </linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity=".075"/><stop offset=".45" stop-color="#FFFFFF" stop-opacity=".015"/>
    <stop offset="1" stop-color="${C.primary}" stop-opacity=".035"/>
  </linearGradient>
  <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="${C.secondary}"/><stop offset="1" stop-color="${C.primary}"/>
  </linearGradient>
  <linearGradient id="scan" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.primary}" stop-opacity="0"/><stop offset="1" stop-color="${C.primary}" stop-opacity=".07"/>
  </linearGradient>
  <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
    <path d="M30 0H0V30" fill="none" stroke="${C.primary}" stroke-opacity=".045" stroke-width="1"/>
  </pattern>
  <clipPath id="clip"><rect width="${W}" height="${H}" rx="${r}"/></clipPath>
  <filter id="blur" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="42"/></filter>
  <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>`;
  const body = `
  <rect width="${W}" height="${H}" rx="${r}" fill="${C.bg}"/>
  <g clip-path="url(#clip)">
    <rect width="${W}" height="${H}" fill="url(#grid)"/>
    ${
      blobs
        ? `<circle cx="${W * 0.14}" cy="${H * 0.2}" r="${Math.min(W, H) * 0.32}" fill="${C.primary}" opacity=".13" filter="url(#blur)">
             ${mo('<animate attributeName="opacity" values=".08;.18;.08" dur="7s" repeatCount="indefinite"/>')}</circle>
           <circle cx="${W * 0.9}" cy="${H * 0.92}" r="${Math.min(W, H) * 0.36}" fill="${C.secondary}" opacity=".32" filter="url(#blur)">
             ${mo('<animate attributeName="opacity" values=".22;.4;.22" dur="9s" repeatCount="indefinite"/>')}</circle>`
        : ''
    }
    ${mo(`<rect x="0" y="-90" width="${W}" height="90" fill="url(#scan)">
      <animate attributeName="y" values="-90;${H}" dur="${chase * 0.6}s" repeatCount="indefinite"/></rect>`)}
  </g>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="${r}" fill="url(#glass)"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="${r}" fill="none" stroke="url(#edge)" stroke-opacity=".5" stroke-width="1.2"/>
  ${mo(`<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="${r}" fill="none" stroke="${C.primary}" stroke-width="2.2"
        pathLength="1000" stroke-dasharray="70 930" stroke-linecap="round" filter="url(#glow)">
    <animate attributeName="stroke-dashoffset" from="0" to="-1000" dur="${chase}s" repeatCount="indefinite"/></rect>`)}`;
  return { defs, body };
}

const svgWrap = (W, H, label, defs, body) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<defs>${defs}</defs>
${body}
</svg>
`;

const panel = (x, y, w, h, r = 14) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${C.primary}" fill-opacity=".05" stroke="${C.primary}" stroke-opacity=".22"/>`;

/* ───────────────────────── 1. hero identity card ───────────────────────── */
function heroCard(d) {
  const W = 900;
  const H = 650;
  const { defs, body } = chrome(W, H, { r: 28, chase: 14 });
  const cx = 150;
  const cy = 168;

  const avatar = d.avatar
    ? `<image href="${d.avatar}" x="${cx - 62}" y="${cy - 62}" width="124" height="124" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="${cx}" cy="${cy}" r="62" fill="${C.deep}"/>
       <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="${SANS}" font-size="40" font-weight="800" fill="${C.primary}">SA</text>`;

  // typing animation
  const N = CFG.typing.length;
  const slot = 3.8;
  const dur = N * slot;
  const cw = 10.8; // monospace 18px char width (enforced with textLength)
  const tx = 310;
  let typing = '';
  CFG.typing.forEach((phrase, i) => {
    const s = i / N;
    const e = (i + 1) / N;
    const u = 1 / N;
    const w = +(phrase.length * cw).toFixed(1);
    const widthKF = [[0, 0]];
    if (s > 0) widthKF.push([s, 0]);
    widthKF.push([s + 0.4 * u, w], [s + 0.82 * u, w], [e, 0]);
    if (e < 1) widthKF.push([1, 0]);
    const opKF = [[0, i === 0 ? 1 : 0]];
    if (i > 0) opKF.push([s, 1]);
    opKF.push([e, 0]);
    if (e < 1) opKF.push([1, 0]);
    typing += `
    <clipPath id="t${i}"><rect x="${tx}" y="206" width="0" height="46">${anim('width', widthKF, dur)}</rect></clipPath>
    <g>
      ${anim('opacity', opKF, dur, 'calcMode="discrete"')}
      <text x="${tx}" y="236" font-family="${MONO}" font-size="18" fill="${C.text}" clip-path="url(#t${i})" textLength="${w}" lengthAdjust="spacing">${esc(phrase)}</text>
      <rect x="${tx}" y="218" width="9" height="22" fill="${C.primary}">${anim('x', widthKF.map(([t, v]) => [t, tx + v]), dur)}</rect>
    </g>`;
  });

  // chips
  const chipW = (t) => Math.round(t.length * 7.3 + 44);
  const rows = [CFG.interests.slice(0, 3), CFG.interests.slice(3)];
  let chips = '';
  rows.forEach((row, ri) => {
    let x = 48;
    const y = 416 + ri * 44;
    row.forEach((t) => {
      const w = chipW(t);
      chips += `<rect x="${x}" y="${y}" width="${w}" height="34" rx="17" fill="${C.primary}" fill-opacity=".06" stroke="${C.primary}" stroke-opacity=".3"/>
      <circle cx="${x + 18}" cy="${y + 17}" r="3" fill="${C.primary}"/>
      <text x="${x + 30}" y="${y + 22}" font-family="${SANS}" font-size="13.5" fill="#E2FBEF">${esc(t)}</text>`;
      x += w + 12;
    });
  });

  // stat tiles
  const tiles = [
    ['PUBLIC REPOS', fmt(d.repoCount)],
    ['STARS EARNED', fmt(d.stars)],
    ['FOLLOWERS', fmt(d.followers)],
    ['CONTRIBUTIONS / YR', fmt(d.contribs)],
  ];
  const tw = (804 - 48) / 4;
  const tileSvg = tiles
    .map(([l, v], i) => {
      const x = 48 + i * (tw + 16);
      return `${panel(x, 514, tw, 70)}
      <text x="${x + 18}" y="539" font-family="${MONO}" font-size="10" letter-spacing="2" fill="${C.muted}">${l}</text>
      <text x="${x + 18}" y="568" font-family="${SANS}" font-size="26" font-weight="700" fill="${C.primary}">${v}</text>`;
    })
    .join('');

  const introLines = wrap(CFG.intro, 66, 2);

  const extraDefs = `
  <clipPath id="av"><circle cx="${cx}" cy="${cy}" r="62"/></clipPath>
  <linearGradient id="nameGrad" gradientUnits="userSpaceOnUse" x1="270" y1="0" x2="570" y2="0" spreadMethod="reflect">
    <stop offset="0" stop-color="#EFFFF8"/><stop offset=".5" stop-color="${C.primary}"/><stop offset="1" stop-color="#7DFFC9"/>
    ${mo('<animate attributeName="x1" values="270;570;270" dur="8s" repeatCount="indefinite"/><animate attributeName="x2" values="570;870;570" dur="8s" repeatCount="indefinite"/>')}
  </linearGradient>
  <linearGradient id="tagGrad" gradientUnits="userSpaceOnUse" x1="120" y1="0" x2="460" y2="0" spreadMethod="reflect">
    <stop offset="0" stop-color="${C.muted}"/><stop offset=".5" stop-color="${C.primary}"/><stop offset="1" stop-color="${C.muted}"/>
    ${mo('<animate attributeName="x1" values="120;460;120" dur="9s" repeatCount="indefinite"/><animate attributeName="x2" values="460;800;460" dur="9s" repeatCount="indefinite"/>')}
  </linearGradient>`;

  const content = `
  <!-- top bar -->
  <circle cx="44" cy="36" r="4.5" fill="${C.primary}"/><circle cx="60" cy="36" r="4.5" fill="${C.secondary}"/>
  <circle cx="76" cy="36" r="4.5" fill="${C.deep}" stroke="${C.secondary}"/>
  <text x="100" y="40" font-family="${MONO}" font-size="11" letter-spacing="2.5" fill="${C.muted}">@${esc(d.login.toUpperCase())} // DEVELOPER ID</text>
  <circle cx="722" cy="36" r="4" fill="${C.primary}" filter="url(#glow)"><animate attributeName="opacity" values="1;.2;1" dur="2s" repeatCount="indefinite"/></circle>
  <text x="858" y="40" text-anchor="end" font-family="${MONO}" font-size="11" letter-spacing="2.5" fill="${C.soft}">STATUS: ONLINE</text>
  <line x1="40" y1="62" x2="860" y2="62" stroke="${C.primary}" stroke-opacity=".14"/>

  <!-- avatar -->
  <circle cx="${cx}" cy="${cy}" r="90" fill="none" stroke="${C.secondary}" stroke-opacity=".6" stroke-dasharray="3 9">
    ${mo(`<animateTransform attributeName="transform" type="rotate" from="360 ${cx} ${cy}" to="0 ${cx} ${cy}" dur="30s" repeatCount="indefinite"/>`)}</circle>
  <circle cx="${cx}" cy="${cy}" r="79" fill="none" stroke="${C.primary}" stroke-width="2" stroke-dasharray="46 24" stroke-linecap="round" filter="url(#glow)">
    ${mo(`<animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="18s" repeatCount="indefinite"/>`)}</circle>
  <circle cx="${cx}" cy="${cy}" r="68" fill="none" stroke="${C.primary}" stroke-opacity=".55" stroke-width="2"/>
  ${avatar}
  <text x="${cx}" y="284" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${C.primary}">@${esc(d.login)}</text>

  <!-- identity -->
  <text x="270" y="148" font-family="${SANS}" font-size="60" font-weight="800" fill="url(#nameGrad)" textLength="500" lengthAdjust="spacing" filter="url(#glow)">${esc(CFG.name)}</text>
  <text x="272" y="184" font-family="${SANS}" font-size="14" font-weight="600" fill="${C.primary}" fill-opacity=".9" textLength="440" lengthAdjust="spacing">${esc(CFG.titleLine)}</text>
  <rect x="270" y="206" width="590" height="46" rx="11" fill="${C.primary}" fill-opacity=".05" stroke="${C.primary}" stroke-opacity=".2"/>
  <text x="288" y="236" font-family="${MONO}" font-size="18" font-weight="700" fill="${C.primary}">$</text>
  ${typing}
  <line x1="40" y1="312" x2="860" y2="312" stroke="${C.primary}" stroke-opacity=".14"/>

  <!-- intro -->
  <text font-family="${SANS}" font-size="16.5" fill="${C.text}">
    ${introLines.map((l, i) => `<tspan x="48" y="${346 + i * 25}">${esc(l)}</tspan>`).join('')}
  </text>

  <!-- focus -->
  <text x="48" y="404" font-family="${MONO}" font-size="11" letter-spacing="3" fill="${C.primary}" fill-opacity=".85">FOCUS AREAS</text>
  <line x1="170" y1="400" x2="860" y2="400" stroke="${C.primary}" stroke-opacity=".12"/>
  ${chips}

  ${tileSvg}

  <text x="450" y="624" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="600" fill="url(#tagGrad)" textLength="640" lengthAdjust="spacing">${esc(CFG.tagline)}</text>`;

  return svgWrap(W, H, `${CFG.name} — developer identity card`, defs + extraDefs, body + content);
}

/* ───────────────────────── 2. section banner ───────────────────────── */
function banner(n, label) {
  const W = 900;
  const H = 46;
  const lw = label.length * 14;
  const x0 = 88 + lw + 18;
  const defs = `<linearGradient id="ln" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.primary}" stop-opacity=".7"/><stop offset="1" stop-color="${C.primary}" stop-opacity="0"/></linearGradient>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  const body = `
  <text x="6" y="30" font-family="${MONO}" font-size="13" font-weight="700" fill="${C.secondary}">0${n}</text>
  <rect x="38" y="14" width="3" height="20" rx="1.5" fill="${C.primary}" filter="url(#glow)"/>
  <text x="54" y="30" font-family="${SANS}" font-size="17" font-weight="700" fill="${C.text}" textLength="${lw}" lengthAdjust="spacing">${esc(label)}</text>
  <rect x="${x0}" y="23" width="${W - x0 - 4}" height="1.4" fill="url(#ln)"/>
  ${mo(`<circle cy="23.7" r="3" fill="${C.primary}" filter="url(#glow)">
    <animate attributeName="cx" values="${x0};${W - 6}" dur="5s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.1;.8;1" dur="5s" repeatCount="indefinite"/></circle>`)}`;
  return svgWrap(W, H, label, defs, body);
}

/* ───────────────────────── 3. project cards ───────────────────────── */
function projectCard(p, i) {
  const W = 440;
  const H = 216;
  const { defs, body } = chrome(W, H, { r: 20, chase: 11 + i * 2, blobs: true });
  const desc = p.description && p.description.trim() ? p.description.trim() : `${p.language || 'Open-source'} project`;
  const lines = wrap(desc, 48, 3);
  const lang = p.language ? esc(p.language.toUpperCase()) : '';
  const lw = p.language ? p.language.length * 7.4 + 28 : 0;
  const content = `
  <text x="28" y="40" font-family="${MONO}" font-size="10.5" letter-spacing="3" fill="${C.muted}">FEATURED // ${String(i + 1).padStart(2, '0')}</text>
  ${
    p.language
      ? `<rect x="${W - 28 - lw}" y="24" width="${lw}" height="22" rx="11" fill="${C.primary}" fill-opacity=".08" stroke="${C.primary}" stroke-opacity=".3"/>
         <text x="${W - 28 - lw / 2}" y="39" text-anchor="middle" font-family="${MONO}" font-size="10" letter-spacing="1.5" fill="${C.primary}">${lang}</text>`
      : ''
  }
  <text x="28" y="82" font-family="${SANS}" font-size="26" font-weight="800" fill="${C.primary}" filter="url(#glow)">${esc(trunc(p.name, 24))}</text>
  <text font-family="${SANS}" font-size="14" fill="${C.soft}">
    ${lines.map((l, k) => `<tspan x="28" y="${112 + k * 21}">${esc(l)}</tspan>`).join('')}
  </text>
  <line x1="28" y1="172" x2="${W - 28}" y2="172" stroke="${C.primary}" stroke-opacity=".14"/>
  ${star(36, 192, 7.5)}
  <text x="50" y="197" font-family="${MONO}" font-size="13" fill="${C.text}">${fmt(p.stars)}</text>
  ${forkIcon(106, 186)}
  <text x="124" y="197" font-family="${MONO}" font-size="13" fill="${C.text}">${fmt(p.forks)}</text>
  <text x="${W - 28}" y="197" text-anchor="end" font-family="${MONO}" font-size="11" letter-spacing="2" fill="${C.primary}">VIEW REPO  ›</text>`;
  return svgWrap(W, H, `${p.name} repository card`, defs, body + content);
}

/* ───────────────────────── 4. achievements & trophies ───────────────────────── */
function achievementsCard(d) {
  const W = 900;
  const H = 360;
  const { defs, body } = chrome(W, H, { r: 24, chase: 15 });
  const colW = (W - 96) / 4;
  let out = `<text x="48" y="46" font-family="${MONO}" font-size="11" letter-spacing="3" fill="${C.primary}" fill-opacity=".85">EARNED ON GITHUB</text>
  <line x1="196" y1="42" x2="852" y2="42" stroke="${C.primary}" stroke-opacity=".12"/>`;
  CFG.achievements.forEach((a, i) => {
    const cx = 48 + colW * (i + 0.5);
    const lines = wrap(a.desc, 28, 3);
    out += `
    <polygon points="${hex(cx, 112, 40)}" fill="${C.primary}" fill-opacity=".06" stroke="${C.primary}" stroke-opacity=".35" stroke-width="1.5">
      ${mo(`<animate attributeName="stroke-opacity" values=".25;.8;.25" dur="${4 + i}s" repeatCount="indefinite"/>`)}</polygon>
    <polygon points="${hex(cx, 112, 30)}" fill="none" stroke="${C.secondary}" stroke-width="1.2"/>
    <text x="${cx}" y="123" text-anchor="middle" font-family="${SANS}" font-size="30" font-weight="800" fill="${C.primary}" filter="url(#glow)">${a.mark}</text>
    <text x="${cx}" y="180" text-anchor="middle" font-family="${SANS}" font-size="15.5" font-weight="700" fill="${C.text}">${esc(a.name)}</text>
    <text text-anchor="middle" font-family="${SANS}" font-size="11.5" fill="${C.muted}">
      ${lines.map((l, k) => `<tspan x="${cx}" y="${200 + k * 15}">${esc(l)}</tspan>`).join('')}</text>`;
  });

  out += `<text x="48" y="266" font-family="${MONO}" font-size="11" letter-spacing="3" fill="${C.primary}" fill-opacity=".85">TROPHY CASE</text>
  <line x1="152" y1="262" x2="852" y2="262" stroke="${C.primary}" stroke-opacity=".12"/>`;
  const top = d.topRepo;
  const trophies = [
    ['MOST STARRED', top ? `${trunc(top.name, 13)} · ${fmt(top.stars)}` : '—'],
    ['TOTAL FORKS', fmt(d.forks)],
    ['TOP LANGUAGE', d.langs[0] ? d.langs[0].name : '—'],
    ['RECENTLY ACTIVE', d.recent ? trunc(d.recent.name, 15) : '—'],
  ];
  const tw = (W - 96 - 48) / 4;
  trophies.forEach(([l, v], i) => {
    const x = 48 + i * (tw + 16);
    out += `${panel(x, 280, tw, 62)}
    <text x="${x + 16}" y="302" font-family="${MONO}" font-size="10" letter-spacing="2" fill="${C.muted}">${l}</text>
    <text x="${x + 16}" y="328" font-family="${SANS}" font-size="18" font-weight="700" fill="${C.primary}">${esc(v)}</text>`;
  });
  return svgWrap(W, H, 'GitHub achievements and trophies', defs, body + out);
}

/* ───────────────────────── 5. stats + streak + languages ───────────────────────── */
function statsCard(d) {
  const W = 900;
  const H = 310;
  const { defs, body } = chrome(W, H, { r: 24, chase: 16 });
  const r = 62;
  const circ = 2 * Math.PI * r;
  const p = d.longest > 0 ? Math.min(d.current / d.longest, 1) : 0;
  const ringCX = 140;
  const ringCY = 172;

  const metric = (label, value, y) =>
    `<text x="262" y="${y}" font-family="${MONO}" font-size="10" letter-spacing="2" fill="${C.muted}">${label}</text>
     <text x="262" y="${y + 30}" font-family="${SANS}" font-size="28" font-weight="700" fill="${C.text}">${value}</text>`;

  let langs = '';
  if (d.langs.length) {
    d.langs.slice(0, 5).forEach((l, i) => {
      const y = 98 + i * 41;
      const bw = 200;
      const w = Math.max(4, (bw * l.pct) / 100);
      langs += `<text x="488" y="${y}" font-family="${MONO}" font-size="12.5" fill="${C.text}">${esc(trunc(l.name, 12))}</text>
      <rect x="612" y="${y - 9}" width="${bw}" height="9" rx="4.5" fill="${C.deep}"/>
      <rect x="612" y="${y - 9}" width="${w.toFixed(1)}" height="9" rx="4.5" fill="url(#bar)" opacity="${(1 - i * 0.12).toFixed(2)}">
        <animate attributeName="width" from="0" to="${w.toFixed(1)}" dur="1.4s" begin="0s"/></rect>
      <text x="860" y="${y}" text-anchor="end" font-family="${MONO}" font-size="12.5" fill="${C.primary}">${l.pct.toFixed(1)}%</text>`;
    });
  } else {
    langs = `<text x="488" y="110" font-family="${SANS}" font-size="14" fill="${C.muted}">No language data yet.</text>`;
  }

  const content = `
  <text x="48" y="46" font-family="${MONO}" font-size="11" letter-spacing="3" fill="${C.primary}" fill-opacity=".85">STREAK</text>
  <circle cx="${ringCX}" cy="${ringCY}" r="${r}" fill="none" stroke="${C.deep}" stroke-width="10"/>
  <circle cx="${ringCX}" cy="${ringCY}" r="${r}" fill="none" stroke="${C.primary}" stroke-width="10" stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - p)).toFixed(1)}" transform="rotate(-90 ${ringCX} ${ringCY})" filter="url(#glow)">
    <animate attributeName="stroke-dashoffset" from="${circ.toFixed(1)}" to="${(circ * (1 - p)).toFixed(1)}" dur="1.8s" begin="0s"/></circle>
  <text x="${ringCX}" y="${ringCY + 8}" text-anchor="middle" font-family="${SANS}" font-size="38" font-weight="800" fill="${C.primary}">${d.current}</text>
  <text x="${ringCX}" y="${ringCY + 28}" text-anchor="middle" font-family="${MONO}" font-size="10" letter-spacing="2" fill="${C.muted}">DAYS</text>
  <text x="${ringCX}" y="270" text-anchor="middle" font-family="${MONO}" font-size="10" letter-spacing="2" fill="${C.soft}">CURRENT STREAK</text>
  ${metric('LONGEST STREAK · 12 MO', `${d.longest} days`, 96)}
  ${metric('CONTRIBUTIONS · 12 MO', fmt(d.contribs), 160)}
  ${metric('ACTIVE DAYS · 12 MO', fmt(d.activeDays), 224)}
  <line x1="452" y1="36" x2="452" y2="274" stroke="${C.primary}" stroke-opacity=".14"/>
  <text x="488" y="46" font-family="${MONO}" font-size="11" letter-spacing="3" fill="${C.primary}" fill-opacity=".85">TOP LANGUAGES · BY CODE SIZE</text>
  ${langs}`;
  return svgWrap(W, H, 'GitHub statistics and contribution streak', defs, body + content);
}

/* ───────────────────────── 6. buttons ───────────────────────── */
function button(label, primary) {
  const W = Math.round(label.length * 11 + 56);
  const H = 46;
  const defs = `<linearGradient id="fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.primary}"/><stop offset="1" stop-color="#00C878"/></linearGradient>
  <filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  const body = primary
    ? `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="21" fill="url(#fill)" filter="url(#glow)"/>
       <text x="${W / 2}" y="28" text-anchor="middle" font-family="${MONO}" font-size="12.5" font-weight="800" letter-spacing="2.5" fill="${C.bg}">${esc(label)}</text>`
    : `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="21" fill="${C.primary}" fill-opacity=".06" stroke="${C.primary}" stroke-opacity=".4" stroke-width="1.4"/>
       <text x="${W / 2}" y="28" text-anchor="middle" font-family="${MONO}" font-size="12.5" font-weight="700" letter-spacing="2.5" fill="${C.primary}">${esc(label)}</text>`;
  return svgWrap(W, H, label, defs, body);
}

/* ───────────────────────── 7. footer ───────────────────────── */
function footer(d) {
  const W = 900;
  const H = 150;
  const { defs, body } = chrome(W, H, { r: 24, chase: 18, blobs: false });
  const wave = (y, amp, dur, op, dir) => {
    const seg = `t150 0 `.repeat(10);
    return `<path d="M-300 ${y} q75 ${-amp} 150 0 ${seg}" fill="none" stroke="${C.primary}" stroke-opacity="${op}" stroke-width="1.5">
      ${mo(`<animateTransform attributeName="transform" type="translate" from="${dir > 0 ? 0 : -300} 0" to="${dir > 0 ? -300 : 0} 0" dur="${dur}s" repeatCount="indefinite"/>`)}</path>`;
  };
  const content = `
  <g clip-path="url(#clip)">${wave(132, 18, 9, 0.35, 1)}${wave(136, 12, 13, 0.2, -1)}</g>
  <text x="450" y="42" text-anchor="middle" font-family="${MONO}" font-size="11" letter-spacing="6" fill="${C.muted}">THANKS FOR VISITING</text>
  <text x="450" y="84" text-anchor="middle" font-family="${SANS}" font-size="30" font-weight="800" fill="${C.primary}" textLength="250" lengthAdjust="spacing" filter="url(#glow)">${esc(CFG.name)}</text>
  <text x="450" y="110" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${C.soft}">shuhaibap.com  ·  @${esc(d.login)}  ·  © ${CFG.year}</text>`;
  return svgWrap(W, H, 'Shuhaib AP footer', defs, body + content);
}

/* ───────────────────────── render tile (skillicons.dev has no Render icon) ───────────────────────── */
function renderTile() {
  return svgWrap(
    48,
    48,
    'Render',
    '',
    `<rect x="1" y="1" width="46" height="46" rx="10" fill="#0B1410" stroke="${C.primary}" stroke-opacity=".5"/>
     <text x="24" y="28" text-anchor="middle" font-family="${SANS}" font-size="9.5" font-weight="800" letter-spacing=".5" fill="${C.primary}">RENDER</text>`
  );
}

/* ───────────────────────── snake post-processing ───────────────────────── */
async function frameSnake() {
  const src = path.join(ROOT, 'dist', 'snake.svg');
  if (!existsSync(src)) {
    console.warn('snake: dist/snake.svg not found — skipping (run the Platane/snk step first).');
    return;
  }
  let s = await readFile(src, 'utf8');
  const open = s.match(/<svg\b[^>]*>/);
  const vb = open && open[0].match(/viewBox="\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/);
  if (!vb) {
    console.warn('snake: unexpected SVG format — copied without framing.');
    await writeFile(path.join(ASSETS, 'snake.svg'), s);
    return;
  }
  const [x, y, w, h] = vb.slice(1).map(Number);
  const pad = 26;
  const [nx, ny, nw, nh] = [x - pad, y - pad, w + pad * 2, h + pad * 2];
  const tag = open[0]
    .replace(vb[0], `viewBox="${nx} ${ny} ${nw} ${nh}"`)
    .replace(/\swidth="[^"]*"/, ` width="${nw}"`)
    .replace(/\sheight="[^"]*"/, ` height="${nh}"`);
  const bg = `<defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.primary}"/><stop offset=".5" stop-color="${C.secondary}"/><stop offset="1" stop-color="${C.primary}"/></linearGradient></defs>
<rect x="${nx}" y="${ny}" width="${nw}" height="${nh}" rx="24" fill="${C.bg}"/>
<rect x="${nx + 1}" y="${ny + 1}" width="${nw - 2}" height="${nh - 2}" rx="23" fill="${C.primary}" fill-opacity=".03" stroke="url(#sg)" stroke-opacity=".5" stroke-width="1.2"/>`;
  s = s.replace(open[0], tag + bg);
  await writeFile(path.join(ASSETS, 'snake.svg'), s);
}

/* ───────────────────────── data ───────────────────────── */
const QUERY = `query($login:String!){
  user(login:$login){
    login name avatarUrl
    followers{ totalCount }
    repositories(ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC, first:100, orderBy:{field:STARGAZERS, direction:DESC}){
      totalCount
      nodes{
        name description url stargazerCount forkCount isArchived pushedAt
        primaryLanguage{ name }
        languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name } } }
      }
    }
    pinnedItems(first:6, types:REPOSITORY){ nodes{ ... on Repository{ name } } }
    contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
  }
}`;

async function loadUser() {
  if (process.env.GENERATE_FIXTURE) {
    const f = JSON.parse(await readFile(process.env.GENERATE_FIXTURE, 'utf8'));
    return { user: f.user, avatar: f.avatarDataUri || null };
  }
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GH_TOKEN (or GITHUB_TOKEN) is required.');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-card-generator' },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors || !json.data?.user) throw new Error('GitHub GraphQL error: ' + JSON.stringify(json.errors || json));
  const user = json.data.user;

  let avatar = null;
  try {
    const url = user.avatarUrl + (user.avatarUrl.includes('?') ? '&' : '?') + 's=256';
    const a = await fetch(url);
    if (a.ok) {
      const type = a.headers.get('content-type') || 'image/png';
      avatar = `data:${type};base64,${Buffer.from(await a.arrayBuffer()).toString('base64')}`;
    }
  } catch (e) {
    console.warn('avatar fetch failed:', e.message);
  }
  return { user, avatar };
}

function streaks(days) {
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--; // today may not have activity yet
  let current = 0;
  while (i >= 0 && days[i].count > 0) {
    current++;
    i--;
  }
  return { current, longest };
}

function shape({ user, avatar }) {
  const repos = user.repositories.nodes.map((r) => ({
    name: r.name,
    description: r.description,
    url: r.url,
    stars: r.stargazerCount,
    forks: r.forkCount,
    archived: r.isArchived,
    pushedAt: r.pushedAt,
    language: r.primaryLanguage?.name || null,
    langEdges: r.languages?.edges || [],
  }));
  const isProfileRepo = (r) => r.name.toLowerCase() === user.login.toLowerCase();
  const usable = repos.filter((r) => !isProfileRepo(r) && !r.archived);

  const pinnedNames = (user.pinnedItems?.nodes || []).map((n) => n.name).filter(Boolean);
  const featured = [];
  for (const n of pinnedNames) {
    const r = usable.find((x) => x.name === n);
    if (r && !featured.includes(r)) featured.push(r);
  }
  for (const r of [...usable].sort((a, b) => b.stars - a.stars || new Date(b.pushedAt) - new Date(a.pushedAt))) {
    if (featured.length >= CFG.maxProjects) break;
    if (!featured.includes(r)) featured.push(r);
  }

  const bytes = new Map();
  for (const r of repos) for (const e of r.langEdges) bytes.set(e.node.name, (bytes.get(e.node.name) || 0) + e.size);
  const totalBytes = [...bytes.values()].reduce((a, b) => a + b, 0);
  const langs = [...bytes.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, b]) => ({ name, pct: (b / totalBytes) * 100 }));

  const days = user.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const { current, longest } = streaks(days);

  const recent = [...usable].sort((a, b) => new Date(b.pushedAt) - new Date(a.pushedAt))[0] || null;

  return {
    login: user.login,
    avatar,
    repoCount: user.repositories.totalCount,
    followers: user.followers.totalCount,
    stars: repos.reduce((a, r) => a + r.stars, 0),
    forks: repos.reduce((a, r) => a + r.forks, 0),
    contribs: user.contributionsCollection.contributionCalendar.totalContributions,
    activeDays: days.filter((d) => d.count > 0).length,
    current,
    longest,
    langs,
    featured: featured.slice(0, CFG.maxProjects),
    topRepo: [...usable].sort((a, b) => b.stars - a.stars)[0] || null,
    recent,
  };
}

/* ───────────────────────── main ───────────────────────── */
async function main() {
  const d = shape(await loadUser());
  await mkdir(ASSETS, { recursive: true });

  for (const f of await readdir(ASSETS)) if (/^project-\d+\.svg$/.test(f)) await rm(path.join(ASSETS, f));

  const out = {
    'card.svg': heroCard(d),
    'title-stack.svg': banner(1, 'TECH STACK'),
    'title-projects.svg': banner(2, 'FEATURED PROJECTS'),
    'title-achievements.svg': banner(3, 'ACHIEVEMENTS & TROPHIES'),
    'title-stats.svg': banner(4, 'STATS & STREAK'),
    'title-snake.svg': banner(5, 'CONTRIBUTION SNAKE'),
    'title-connect.svg': banner(6, 'CONNECT'),
    'achievements.svg': achievementsCard(d),
    'stats.svg': statsCard(d),
    'footer.svg': footer(d),
    'badge-render.svg': renderTile(),
    'btn-portfolio.svg': button('PORTFOLIO', true),
    'btn-github.svg': button('GITHUB', false),
    'btn-linkedin.svg': button('LINKEDIN', false),
    'btn-instagram.svg': button('INSTAGRAM', false),
    'btn-x.svg': button('X / TWITTER', false),
  };
  d.featured.forEach((p, i) => (out[`project-${i + 1}.svg`] = projectCard(p, i)));
  for (const [name, svg] of Object.entries(out)) await writeFile(path.join(ASSETS, name), svg);

  await frameSnake();

  // refresh the featured-projects block in README.md
  const readmePath = path.join(ROOT, 'README.md');
  if (existsSync(readmePath) && d.featured.length) {
    const items = d.featured
      .map(
        (p, i) =>
          `  <a href="${esc(p.url)}"><img src="assets/project-${i + 1}.svg" width="49%" alt="${esc(p.name)} — repository card"/></a>`
      )
      .join('\n');
    const block = `<!--PROJECTS:START-->\n<p align="center">\n${items}\n</p>\n<!--PROJECTS:END-->`;
    const md = await readFile(readmePath, 'utf8');
    const next = md.replace(/<!--PROJECTS:START-->[\s\S]*?<!--PROJECTS:END-->/, block);
    if (next !== md) await writeFile(readmePath, next);
  }

  console.log(
    `Generated ${Object.keys(out).length} assets for @${d.login}: ${d.repoCount} repos, ${d.stars} stars, ` +
      `streak ${d.current}/${d.longest}, featured: ${d.featured.map((p) => p.name).join(', ') || '(none)'}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
