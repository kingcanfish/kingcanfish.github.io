// 如果你看到这段文字了，你懂我什么意思吧。
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = new URL('..', document.currentScript.src); // 站点根目录，/ 和 /zh/ 共用这份脚本
const ZH = document.documentElement.lang === 'zh';
const UI = ZH
  ? { copyFailed: '没能复制，请手动选中', pgp: '已复制指纹', cmd: '已复制命令' }
  : { copyFailed: "Couldn't copy. Select the text instead.", pgp: 'Fingerprint copied', cmd: 'Command copied' };
let tags = [$('#tag').textContent];

let toastTimer;
function toast(msg) {
  let el = $('#toast');
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'toast' });
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 1800);
}

async function copyText(text, done) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text });
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove();
    if (!ok) return toast(UI.copyFailed);
  }
  toast(done);
}
// data-copy="pgp" 复制分组后的指纹，其余复制同名 data-cmd 里的内容
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  const k = b.dataset.copy;
  if (k === 'pgp') copyText($$('#fp span').map((s) => s.textContent).join(' '), UI.pgp);
  else copyText($(`[data-cmd="${k}"]`).textContent, UI.cmd);
});

// 抽标签：先快后慢，停在一个和上次不同的标签上
let rolling = false, lastTag = null;
function roll(el) {
  if (rolling) return;
  const pick = () => { let t; do t = tags[Math.random() * tags.length | 0]; while (t === lastTag); return (lastTag = t); };
  if (calm) { el.textContent = pick(); return; }
  rolling = true;
  let d = 30;
  (function step() {
    el.textContent = pick();
    d *= 1.22;
    if (d < 260) setTimeout(step, d); else rolling = false;
  })();
}

$('#roll').onclick = () => roll($('#tag'));

// ---- 网点引擎：低分辨率亮度场 + 8x8 Bayer 抖动 ----
const B8 = (() => { let m = [[0]]; for (let n = 1; n < 8; n *= 2) { const r = []; for (let y = 0; y < 2 * n; y++) { r[y] = []; for (let x = 0; x < 2 * n; x++) r[y][x] = 4 * m[y % n][x % n] + [[0, 2], [3, 1]][y / n | 0][x / n | 0]; } m = r; } return m.flat().map(v => (v + .5) / 64); })();
const rgb = h => { const n = parseInt(h.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0; };
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
const fbm = x => noise(x) * .55 + noise(x * 2.1 + 9) * .28 + noise(x * 4.7 + 31) * .17;

// 夜间模式跟随系统；每张画的 night 是夜间的 { paper, ink, deep }
const darkMode = matchMedia('(prefers-color-scheme: dark)');
let night = darkMode.matches;

// field 返回亮度；返回负数时按绝对值算，底色换成 deep
function mount(box, { px = 3, paper, ink, night: dim, setup }) {
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  box.append(cv);
  let P, I, D;
  const paint = () => { const c = night ? dim : { paper, ink }; P = rgb(c.paper); I = rgb(c.ink); D = rgb(c.deep || c.paper); };
  let W, H, img, buf, field, visible = false, raf = 0, last = 0;
  const lens = { x: -999, y: -999, r: 0, to: 0 };
  function size() {
    W = Math.ceil(box.clientWidth / px); H = Math.ceil(box.clientHeight / px);
    cv.width = W; cv.height = H; cv.style.width = W * px + 'px'; cv.style.height = H * px + 'px';
    img = cx.createImageData(W, H); buf = new Uint32Array(img.data.buffer); field = setup(W, H);
  }
  function draw(t) {
    lens.r += (lens.to - lens.r) * .16;
    const R2 = lens.r * lens.r;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const dx = x - lens.x, dy = y - lens.y, inside = R2 > 4 && dx * dx + dy * dy < R2;
      const v = field(x, y, i, t), on = Math.abs(v) > B8[(y & 7) * 8 + (x & 7)];
      buf[i] = on !== inside ? I : v < 0 ? D : P;
    }
    cx.putImageData(img, 0, 0);
  }
  function loop(now) { raf = visible ? requestAnimationFrame(loop) : 0; if (now - last > 40) { last = now; draw(now / 1000); } }
  paint(); size(); draw(0);
  darkMode.addEventListener('change', (e) => { night = e.matches; paint(); draw(last / 1000); });
  new ResizeObserver(() => { size(); draw(last / 1000); }).observe(box);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf && !calm) raf = requestAnimationFrame(loop); }).observe(box);
  const host = box.closest('a') || box;
  const at = e => { const r = box.getBoundingClientRect(); lens.x = (e.clientX - r.left) / px; lens.y = (e.clientY - r.top) / px; lens.to = Math.min(W, H) * .36; if (calm) { lens.r = lens.to; draw(0); } };
  host.addEventListener('pointermove', at); host.addEventListener('pointerdown', at);
  host.addEventListener('pointerleave', () => { lens.to = 0; if (calm) { lens.r = 0; draw(0); } });
}

// 主画面：绕极点旋转的星轨，压在三层山上。极点在右上三分点，左侧主峰与它成对角，近处山坡上有一顶亮灯的帐篷
const mountScene = () => mount($('#scene'), { paper: '#d5e0ee', ink: '#1f3f78', night: { paper: '#1b2c4f', ink: '#c6d6f3', deep: '#0f1a31' }, setup(W, H) {
  const px = W * .667, py = H * .36, TAU = 2 * Math.PI, maxR = Math.ceil(Math.hypot(Math.max(px, W - px), Math.max(py, H - py))) + 2;
  // 每一圈 1 到 3 段拖尾，亮度和长短随机；预先画进「半径 × 角度」的表里，转动时只是平移读表
  const N = 4096, trail = new Float32Array(maxR * N);
  for (let r = 2; r < maxR; r++) {
    if (hash(r * 3.3) < .22) continue;
    for (let k = 0, arcs = 1 + Math.floor(hash(r * 7.7) * 3); k < arcs; k++) {
      const at = hash(r * 13 + k * 5.1) * N | 0, len = (.09 + hash(r * 17 + k) * .24) * N | 0, b = .5 + hash(r * 23 + k) * .6;
      for (let j = 0; j < len; j++) { const q = r * N + (at + j) % N; trail[q] = Math.max(trail[q], b * Math.pow(j / len, .7)); }
    }
  }
  const ri = new Uint16Array(W * H), an = new Float32Array(W * H), hill = new Float32Array(W * H).fill(-1), dark = new Float32Array(W * H);
  const fold = (x) => 1 - Math.abs(2 * noise(x) - 1), crest = (x) => fold(x) * .58 + fold(x * 2.3 + 7) * .26 + noise(x * 6.1 + 19) * .16;
  const line = (f) => Float32Array.from({ length: W + 16 }, (_, k) => f((k - 8) / W));
  const lift = (u) => H * (.2 * Math.exp(-(((u - .2) / .15) ** 2)) - .07 * smooth(.42, .7, u)); // 左边隆起，极点下方压低
  const A = line((u) => H * (.95 - .42 * crest(u * 5 + 3.2)) - lift(u)), B = line((u) => H * (1.04 - .36 * crest(u * 6.5 + 40)) - lift(u) * .5), C = line((u) => H * (.985 - .13 * fbm(u * 6 + 77)));
  const pine = (x) => { let h = 0; for (let k = Math.floor(x / 5) - 1; k <= x / 5 + 1; k++) if (hash(k * 1.7) > .38) h = Math.max(h, (3 + hash(k * 4.3) * H * .055) - Math.abs(x - (k * 5 + hash(k * 9.1) * 4)) * 2.6); return h; };
  const tx = Math.round(W * .47), clear = Math.max(16, W * .045);
  const spur = (x, d, n) => fold((x + d * .8) * .05 + n) * fold((x - d * .8) * .05 + n + 9); // 从山脊斜着垂下来的山梁
  for (let x = 0; x < W; x++) {
    const a = A[x + 8], b = B[x + 8], away = Math.abs(x - tx), c = C[x + 8] - (away > clear ? pine(x) * Math.min(1, (away - clear) / 8) : 0);
    for (let y = 0; y < H; y++) {
      const i = y * W + x, dx = x - px, dy = y - py;
      ri[i] = Math.hypot(dx, dy); an[i] = (Math.atan2(dy, dx) / TAU + 1) * N;
      if (y > c) { hill[i] = 1; dark[i] = -.001; continue; }
      const mid = y > b; if (!mid && y <= a) continue;
      // 山脊清楚，山脚隐进雾里：白天的雾是留白，夜里的雾是微光
      const L = mid ? b : a, d = y - L, f = clamp(d / Math.max(6, (mid ? c : Math.min(b, c)) - L)), g = spur(x, d, mid ? 5 : 60) - .3;
      hill[i] = d < 1 ? (mid ? .9 : .7) : Math.max(.03, (mid ? .78 : .5) * (1 - .8 * f * f) + g * (mid ? .5 : .55) * (1 - f));
      dark[i] = -Math.max(.001, (mid ? .4 : .24) * f * f + Math.max(0, g) * (mid ? .22 : .5) * (1 - f));
    }
  }
  // 帐篷和看星星的人
  const base = Math.round(C[tx + 8]), put = (x, y, v, n) => { if (x >= 0 && x < W && y >= 0 && y < H) { hill[y * W + x] = v; dark[y * W + x] = n; } };
  const th = Math.max(5, Math.round(H * .045));
  const mx = tx + th + 6, man = ['.X.', '.X.', 'XXX', 'XXX', '.X.', 'X.X', 'X.X'];
  for (let y = base - th - 4; y <= base; y++) for (let x = tx - th - 4; x < mx + 7; x++) if (((x - tx - 4) / (th + 8)) ** 2 + ((y - base) / (th + 4)) ** 2 < 1) put(x, y, .05, -.001); // 周围留空，好认
  for (let y = 0; y <= th; y++) for (let x = -y; x <= y; x++) { const edge = Math.abs(x) >= y - 1 || y === th; put(tx + x, base - th + y, edge ? 1 : .04, edge ? .5 : 1); }
  man.forEach((l, y) => [...l].forEach((ch, x) => ch === 'X' && put(mx + x, base - 6 + y, 1, 1)));
  for (let x = tx - th - 2; x < mx + 4; x++) for (let y = base + 1; y < H; y++) put(x, y, 1, -.001);
  return (x, y, i, t) => {
    if (hill[i] >= 0) return night ? dark[i] : hill[i];
    return trail[ri[i] * N + ((an[i] - t * 8 + 1e4 * N) | 0) % N]; // 约 8.5 分钟转一圈
  };
} });

// 每个去处各有一张小画
const ART = {
  blog:  { paper: '#dfe4da', ink: '#47593f', night: { paper: '#1c2a20', ink: '#9db892' }, setup: (W, H) => { // 稿纸上正在写的文章，写满一行就往上卷一行
    // 一篇文章逐行的版式：T 标题，p 正文，e 段尾，i 插图，q 引用，r 引用末行，_ 空行
    const DOC = 'T_ppppe_iiiii_qqr_pppe_', N = DOC.length, ROW = 9, IMG = DOC.indexOf('i'), IH = 5 * ROW - 2;
    const secs = [...DOC].map((c) => ({ _: .5, i: .7, T: 1.8 })[c] || 2.4), loop = secs.reduce((a, b) => a + b);
    const m = Math.round(W * .1), w = W - 2 * m, top = Math.floor(H * .8), t0 = secs.slice(0, 20).reduce((a, b) => a + b);
    const mod = (n) => ((n % N) + N) % N;
    const width = (g) => { const h = hash(g * 3.1); return Math.round(w * ({ _: 0, i: 1, T: .5 + h * .2, e: .3 + h * .3, r: .4 + h * .2, q: .84 + h * .1 }[DOC[mod(g)]] ?? .86 + h * .14)); };
    let now = -1, g0, typed, shift, caret;
    return (x, y, i, t) => {
      if (t !== now) { now = t;
        const T = t + t0, c = Math.floor(T / loop); let u = T - c * loop, k = 0; while (k < N - 1 && u >= secs[k]) u -= secs[k++];
        const p = u / secs[k], blank = DOC[k] === '_', pic = DOC[k] === 'i';
        g0 = c * N + k; typed = Math.floor(width(g0) * Math.min(1, p / .8) / 4) * 4; if (p >= .8) typed = width(g0); shift = Math.round(ROW * smooth(blank || pic ? .5 : .86, 1, p)); caret = !pic; }
      const yy = y + shift - top, row = Math.floor(yy / ROW), v = yy - row * ROW, g = g0 + row, r = mod(g), c = DOC[r], u = x - m;
      if (row === 0 && caret && u >= typed + 1 && u < typed + 3 && v < 6) return 1;
      if (row <= 0 && u >= 0 && u < (row ? width(g) : typed)) {
        if (c === 'i') { const V = (r - IMG) * ROW + v; if (V < IH) return picture(u, V, Math.floor(g / N)); }
        else if (c === 'T') { if (v < 6) return hash((u / 7 | 0) + g * 57) > .14 || u < 7 ? 1 : 0; }
        else if (c === 'q' || c === 'r') { if (u < 2) return 1; if (u > 7 && v < 4) return hash((u / 4 | 0) + g * 57) > .2 ? .6 : 0; }
        else if (v < 4) return hash((u / 4 | 0) + g * 57) > .2 ? 1 : 0;
      }
      if (row <= 0 && (c === 'q' || c === 'r') && u >= 0 && u < 2 && row) return 1;
      if (x === m - 5) return .5; // 稿纸的竖边线
      return v === 6 && x % 3 === 0 ? 1 : 0; // 稿纸横线
    };
    function picture(u, v, n) { // 插图：山、太阳和水面，每篇的山形不同
      if (u < 1 || u >= w - 1 || v < 1 || v >= IH - 1) return 1;
      const sea = IH * .74, a = IH * (.72 - .62 * fbm(u / w * 5 + n * 7.3 + 3)), b = IH * (.86 - .5 * fbm(u / w * 8 + n * 3.7 + 40)), sx = w * (.62 + .2 * hash(n + 5)), d = Math.hypot(u - sx, v - IH * .26);
      if (v > sea) return (v - sea | 0) % 3 === 0 && noise(u * .22 + v * 9) > .42 ? .9 : .22;
      return v > b ? .85 : v > a ? .45 : d < IH * .13 ? 1 : .2 * (1 - v / sea) + .04;
    }
  } },
  run:   { paper: '#eadfce', ink: '#8a5a2b', night: { paper: '#2e2318', ink: '#d3a56f' }, setup: (W, H) => { // 跑道撑满画面，内外场是修剪过的草地
    const LW = H * .075, S = Math.max(0, W / 2 - H * .52), r = 4.4 * LW, L = 4 * S + 2 * Math.PI * r; // 道宽、半条直道、弯道半径、一圈长度
    return (x, y, i, t) => {
      const dx = x - W / 2, dy = y - H / 2, lane = Math.hypot(Math.max(0, Math.abs(dx) - S), dy) / LW;
      if (lane < 2.4) return Math.floor(dx / 9 + 100) & 1 ? .26 : .1; // 内场
      if (lane > 6.4 + 1 / LW) return .2 + .3 * smooth(6.4, 9.5, lane); // 外场，越往角落越深
      const l = Math.floor(lane - 2.4); if ((lane - 2.4 - l) * LW < 1) return 1; // 分道线
      const q = dx < -S ? 2 * S + r * Math.atan2(-dx - S, -dy) : dx > S ? 4 * S + r * (Math.PI + Math.atan2(dx - S, dy)) : dy < 0 ? S - dx : 3 * S + Math.PI * r + dx; // 逆时针跑过的距离
      const p = (q / L - t * (.05 + l * .008) + hash(l * 9 + 2) + 1e4) % 1; return .95 * Math.pow(p, 5);
    }; } },
  photo: { paper: '#e9dcdf', ink: '#7c3f50', night: { paper: '#301d26', ink: '#d596a7' }, setup: (W, H) => { // 取景框里的海上落日，水面拖着一道光
    const hy = Math.round(H * .58), R = H * .23, sx = Math.round(W * .64), isle = (x) => H * .13 * Math.sqrt(Math.max(0, 1 - ((x / W - .2) / .2) ** 2)) * (.55 + .6 * fbm(x / W * 9 + 21));
    const inset = Math.round(H * .1), arm = Math.round(H * .13);
    // 四个角的折线框，dx、dy 是到框中心的距离
    const corners = (dx, dy, hw, hh, len) => { const a = Math.abs(dx), b = Math.abs(dy); return (a === hw && b <= hh && b > hh - len) || (b === hh && a <= hw && a > hw - len); };
    let now = -1, sy, box;
    return (x, y, i, t) => {
      if (t !== now) { now = t; sy = Math.round(hy - R * (.42 + .2 * Math.sin(t * .25))); const c = t % 7; box = Math.round(R + 4 + 5 * (1 - smooth(0, .7, c)) + 5 * smooth(6.3, 7, c)); } // 对焦框每 7 秒重新合焦一次
      if (corners(x - (W >> 1), y - (H >> 1), (W >> 1) - inset, (H >> 1) - inset, arm)) return 1;
      if (corners(x - sx, y - sy, box, box, 4)) return 1;
      const dx = x - sx;
      if (y < hy) {
        if (Math.hypot(dx, y - sy) < R) return .92;
        if (hy - y < isle(x)) return .5;
        return .03 + .15 * Math.pow(y / hy, 2.5); // 越近海面，天色越浓
      }
      if (y === hy) return Math.abs(dx) < R ? 1 : .6;
      const f = (y - hy) / (H - hy), row = (y - hy) / 2 | 0; if ((y - hy) & 1) return .05;
      const near = Math.abs(dx) < R * (.55 + 1.1 * f) * (.55 + .75 * noise(row * 3.7 + t * .9)); // 光的痕迹，越近越宽
      return noise(x * (.3 - .16 * f) + row * 17 + t * (near ? 1.1 : .35)) > (near ? .3 : .74) ? (near ? 1 : .55) : .05;
    }; } },
  memos: { paper: '#d9e4e6', ink: '#2c5f69', night: { paper: '#142a30', ink: '#8abdc7' }, setup: (W, H) => (x, y, i, t) => { // 雨落水面
    let v = .16 * y / H; for (let k = 0; k < 6; k++) { const T = t / 5 + k / 6, n = Math.floor(T), f = T - n; const cx = hash(n * 7 + k * 31) * W, cy = (.15 + hash(n * 11 + k * 17) * .7) * H;
      const d = Math.hypot(x - cx, (y - cy) * 2.1), r = f * H * 1.1; const w = Math.abs(d - r); if (w < 3) v = Math.max(v, .95 * (1 - f)); const w2 = Math.abs(d - r * .6); if (w2 < 2) v = Math.max(v, .7 * (1 - f)); } return v; } },
  pages: { paper: '#e0dcec', ink: '#54457f', night: { paper: '#231d3a', ink: '#ad9fd8' }, setup: (W, H) => { // 一排网页往左走，从右边进来时是空白页，边走边生成内容
    const pw = 46, step = 58, ph = Math.round(H * .7);
    // 版式：0 图文，1 柱状图，2 卡片，3 文章。u、v 是页面内容区里的坐标，返回亮度
    const LAY = [
      (u, v, n, w, h) => v < h * .45 ? (u + v * .8 > w * .75 ? .7 : .35) : (v - (h * .45 | 0)) % 6 > 2 && (v - (h * .45 | 0)) % 6 < 5 && u < w * (.55 + .45 * hash(n + (v / 6 | 0) * 3)) ? .9 : 0,
      (u, v, n, w, h) => v < 3 ? (u < w * .5 ? 1 : 0) : v > h - 2 ? 1 : u % 6 < 4 && v > 7 && h - v < (h - 9) * (.25 + .75 * hash(n * 5 + (u / 6 | 0))) ? .75 : 0,
      (u, v, n, w, h) => { const cw = (w + 3) / 2 | 0, ch = (h + 3) / 3 | 0, a = u % cw, b = v % ch; return a < cw - 3 && b < ch - 3 && u < cw * 2 && v < ch * 3 ? [.3, .55, .85][(hash(n * 7 + (u / cw | 0) + (v / ch | 0) * 2) * 3) | 0] : 0; },
      (u, v, n, w) => v < 4 ? (u < w * .7 ? 1 : 0) : v > 7 && (v - 8) % 5 < 2 && u < w * (.6 + .4 * hash(n * 3 + (v / 5 | 0))) ? .85 : 0,
    ];
    return (x, y, i, t) => {
      const X = x + Math.floor(t * 7) + 5800, n = Math.floor(X / step), a = X - n * step, top = Math.round(H * (.1 + .1 * hash(n * 2.3))), b = y - top;
      if (a >= pw || b < 0 || b >= ph) return .1 + .16 * y / H; // 桌面
      if (a === 0 || a === pw - 1 || b === 0 || b === ph - 1 || b === 7) return 1; // 边框
      if (b < 7) return b > 2 && b < 5 && a > 2 && a < 12 && (a - 3) % 3 < 2 ? 1 : 0; // 标题栏三个点
      const u = a - 5, v = b - 12, w = pw - 10, h = ph - 17;
      if (u < 0 || u >= w || v < 0 || v >= h) return 0;
      const done = clamp((W - (x - a) - pw * .5) / Math.min(W * .55, 150)) * h * 1.05;
      return v < done ? (done < h && v > done - 1.5 ? 1 : LAY[n % 4](u, v, n, w, h)) : 0;
    }; } },
};

// ---- 配置：config/site-config.json 覆盖页面里的默认文案，中文页再叠一层 site-config.zh.json ----
const setText = (sel, v) => { if (v) $(sel).textContent = v; };
const node = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

async function loadConfig() {
  const signal = AbortSignal.timeout?.(2500);
  const get = async (name) => {
    const res = await fetch(new URL('config/' + name, base), { cache: 'no-cache', signal });
    if (!res.ok) throw new Error(name + ' HTTP ' + res.status);
    return res.json();
  };
  if (!ZH) return get('site-config.json');
  // 两份都读到才用，免得中文页混进英文
  const [c, zh] = await Promise.all([get('site-config.json'), get('site-config.zh.json')]);
  return {
    ...c,
    site: { ...c.site, ...zh.site },
    profile: { ...c.profile, ...zh.profile },
    entries: c.entries?.map((e) => ({ ...e, ...zh.entries?.[e.art] })),
    tags: zh.tags || c.tags,
  };
}

function applyConfig(c) {
  const { site = {}, profile = {}, keys = {}, footer = {} } = c;
  if (site.lang) document.documentElement.lang = site.lang;
  if (site.title) document.title = site.title;
  for (const n of ['description', 'keywords']) if (site[n]) $(`meta[name="${n}"]`).content = site[n];
  for (const id of ['greeting', 'headline', 'quote', 'bio', 'closing']) setText('#' + id, profile[id]);

  if (c.entries?.length) $('#placeList').replaceChildren(...c.entries.map((e) => {
    const pic = node('div', { className: 'dither' });
    pic.dataset.art = e.art;
    return node('a', { className: 'place', href: e.url }, pic, node('h3', { textContent: e.label }), node('p', { textContent: e.desc || '' }));
  }));
  if (c.socialLinks?.length) $('#social').replaceChildren(...c.socialLinks.map((s) => {
    const a = node('a', { href: s.url }, node('i', { className: s.iconClass || 'fa-solid fa-link fa-fw' }), s.label);
    if (s.newTab !== false) Object.assign(a, { target: '_blank', rel: 'noopener noreferrer' });
    return node('li', {}, a);
  }));
  if (keys.pgp) {
    $('#fp').replaceChildren(...keys.pgp.match(/.{4}/g).map((g) => node('span', { textContent: g })));
    setText('[data-cmd="show"]', 'gpg --fingerprint ' + keys.pgp);
  }
  if (c.tags?.length) { tags = c.tags; $('#tag').textContent = lastTag = tags[0]; }
  setText('#footerLink', footer.text);
  if (footer.url) $('#footerLink').href = footer.url;
}

// MiSans 切成了上百个分片，先把首屏要用的拉下来再显示；超时照常显示
function fontsReady(ms) {
  if (!document.fonts?.load) return Promise.resolve();
  const text = (sel) => $$(sel).map((n) => n.textContent).join('');
  return Promise.race([
    Promise.allSettled([
      document.fonts.load('250 40px MiSans', text('h1,h2,#fp')),
      document.fonts.load('330 16px MiSans', text('nav,.pill,.about,#tag')),
      document.fonts.load('450 19px MiSans', text('.logo,h3,#social')),
    ]),
    new Promise((r) => setTimeout(r, ms)),
  ]);
}

(async () => {
  try {
    applyConfig(await loadConfig());
  } catch (err) {
    console.warn('没能读取配置，使用页面里的默认文案', err);
  }
  mountScene();
  $$('[data-art]').forEach((b) => ART[b.dataset.art] && mount(b, ART[b.dataset.art]));
  await fontsReady(2500);
  document.documentElement.classList.remove('pending');
})();
