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

// 主画面：绕极点旋转的星轨，压在三层山脊上。极点在右上三分点，左侧主峰与它成对角
const mountScene = () => mount($('#scene'), { paper: '#d5e0ee', ink: '#1f3f78', night: { paper: '#1b2c4f', ink: '#c6d6f3', deep: '#0f1a31' }, setup(W, H) {
  const px = W * .667, py = H * .36, N = 1024, maxR = Math.ceil(Math.hypot(W, H)) + 2;
  const trail = new Float32Array(maxR * N);
  for (let r = 2; r < maxR; r++) {
    if (hash(r * 3.3) < .22) continue;
    const arcs = 1 + Math.floor(hash(r * 7.7) * 3);
    for (let k = 0; k < arcs; k++) {
      const s = hash(r * 13 + k * 5.1) * N | 0, len = (.09 + hash(r * 17 + k) * .24) * N | 0, b = .5 + hash(r * 23 + k) * .6;
      for (let j = 0; j < len; j++) { const q = r * N + (s + j) % N; trail[q] = Math.max(trail[q], b * Math.pow(j / len, .7)); }
    }
  }
  const ri = new Int32Array(W * H), an = new Float32Array(W * H), hill = new Float32Array(W * H).fill(-1), mist = new Float32Array(W * H);
  const ridge = (x, base, amp, f, seed) => H * (base - amp * fbm(x / W * f + seed));
  for (let x = 0; x < W; x++) {
    const u = x / W, lift = H * (.2 * Math.exp(-(((u - .2) / .17) ** 2)) - .07 * smooth(.42, .7, u)); // 左边隆起，极点下方压低
    const a = ridge(x, .93, .46, 5, 3) - lift, b = ridge(x, 1.02, .42, 7, 40) - lift * .5, c = ridge(x, 1.08, .34, 10, 77);
    for (let y = 0; y < H; y++) {
      const i = y * W + x, dx = x - px, dy = y - py;
      ri[i] = Math.hypot(dx, dy); an[i] = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) * N;
      if (y > c) hill[i] = 1; else if (y > b) hill[i] = .74 - .3 * (y - b) / (H * .2); else if (y > a) hill[i] = .46 - .34 * (y - a) / (H * .24);
      // 夜里的山是暗的剪影，只在山脊上留一点光，往下淡掉
      mist[i] = -Math.max(.001, y > c ? 0 : y > b ? .15 - 1.5 * (y - b) / H : .22 - 1.5 * (y - a) / H);
    }
  }
  return (x, y, i, t) => hill[i] >= 0 ? (night ? mist[i] : hill[i]) : trail[ri[i] * N + ((an[i] - t * 5 + 1e6 * N) | 0) % N];
} });

// 四个去处各有一张小画
const ART = {
  blog:  { paper: '#dfe4da', ink: '#47593f', night: { paper: '#1c2a20', ink: '#9db892' }, setup: (W, H) => { // 逐字写下去，写满一行就往上卷一行；每五行空一行
    const m = Math.round(W * .12), cells = Math.floor((W - 2 * m) / 5), top = Math.floor(H * .72), LINE = 3, GAP = .8, PARA = LINE * 5 + GAP;
    const width = (g) => g % 6 === 5 ? 0 : Math.round((.5 + hash(g * 3.1) * .5) * cells);
    let now = -1, g0, typed, shift, caret;
    return (x, y, i, t) => {
      if (t !== now) { now = t;
        const c = Math.floor(t / PARA), u = t - c * PARA, k = Math.min(5, Math.floor(u / LINE)), p = k < 5 ? (u - k * LINE) / LINE : (u - LINE * 5) / GAP;
        g0 = 600 + c * 6 + k; typed = Math.floor(width(g0) * Math.min(1, p / .8)); shift = Math.round(9 * smooth(k < 5 ? .86 : .5, 1, p)); caret = p < .8 || p > .86 || k === 5; }
      const yy = y + shift - top, row = Math.floor(yy / 9), inRow = yy - row * 9 < 4, col = Math.floor((x - m) / 5), g = g0 + row;
      if (row === 0 && caret && x >= m + typed * 5 && x < m + typed * 5 + 2 && yy < 5) return 1;
      return row <= 0 && inRow && col >= 0 && col < (row ? width(g) : typed) && hash(col + g * 57) > .18 ? 1 : .14 * Math.pow(y / H, 2);
    }; } },
  run:   { paper: '#eadfce', ink: '#8a5a2b', night: { paper: '#2e2318', ink: '#d3a56f' }, setup: (W, H) => (x, y, i, t) => { // 跑道
    const cx = Math.max(0, Math.abs(x - W / 2) - W * .16), d = Math.hypot(cx, (y - H / 2) * 1.05), lane = d / (H * .075);
    if (lane < 2.4 || lane > 6.4) return 0; const a = Math.atan2(y - H / 2, x - W / 2) / 6.2832 + .5, l = Math.floor(lane - 2.4);
    if ((lane - 2.4) % 1 < .16) return 1; const p = (a - t * (.05 + l * .008) + hash(l * 9 + 2) + 100) % 1; return .95 * Math.pow(p, 5); } },
  photo: { paper: '#e9dcdf', ink: '#7c3f50', night: { paper: '#301d26', ink: '#d596a7' }, setup: (W, H) => (x, y, i, t) => { // 光圈
    const dx = x - W / 2, dy = y - H / 2, d = Math.hypot(dx, dy), R = H * .42; if (d > R) return 0;
    const open = R * (.42 + .1 * Math.sin(t * .6)), a = Math.atan2(dy, dx) + t * .05, s = Math.PI / 3.5, k = ((a % s) + s) % s;
    if (d * Math.cos(k - s / 2) < open) return 0; const k2 = (((a + (d - open) / R * 1.1) % s) + s) % s; return .3 + .75 * k2 / s; } },
  memos: { paper: '#d9e4e6', ink: '#2c5f69', night: { paper: '#142a30', ink: '#8abdc7' }, setup: (W, H) => (x, y, i, t) => { // 雨落水面
    let v = .16 * y / H; for (let k = 0; k < 6; k++) { const T = t / 5 + k / 6, n = Math.floor(T), f = T - n; const cx = hash(n * 7 + k * 31) * W, cy = (.15 + hash(n * 11 + k * 17) * .7) * H;
      const d = Math.hypot(x - cx, (y - cy) * 2.1), r = f * H * 1.1; const w = Math.abs(d - r); if (w < 3) v = Math.max(v, .95 * (1 - f)); const w2 = Math.abs(d - r * .6); if (w2 < 2) v = Math.max(v, .7 * (1 - f)); } return v; } },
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
