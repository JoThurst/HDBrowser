#!/usr/bin/env node
/**
 * tools/capture-previews.mjs
 * Zero-dependency real WebGL 2 preview & seamless looping cinemagraph generator.
 * Uses local Chrome/Edge via CDP (Node 24 built-in WebSocket) + local ffmpeg.
 *
 * Usage:
 *   node tools/capture-previews.mjs [--world event-horizon] [--no-video] [--no-presets]
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_ROOT = path.join(ROOT, 'hub', 'previews');
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT, 'worlds', 'catalog.json'), 'utf8'));

const args = process.argv.slice(2);
const onlyWorld = args.includes('--world') ? args[args.indexOf('--world') + 1] : null;
const skipVideo = args.includes('--no-video');
const skipPresets = args.includes('--no-presets');

const CHROME_CANDIDATES = [
  path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
];

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (p && fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Chrome or Edge binary.');
}

function findFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    throw new Error('ffmpeg not found in PATH.');
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      const filePath = path.join(ROOT, rel);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function waitForDevToolsPort(portFile, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(portFile)) {
      const content = fs.readFileSync(portFile, 'utf8').trim();
      const port = Number(content.split(/\r?\n/)[0]);
      if (port > 0) return port;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Timed out waiting for Chrome DevToolsActivePort');
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 1;
    this.pending = new Map();
    this.events = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
      this.ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method && this.events.has(msg.method)) {
          for (const fn of this.events.get(msg.method)) fn(msg.params);
        }
      });
    });
  }
  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, []);
    this.events.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.seq++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome(chromeBin) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hdbrowser-cap-'));
  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  const proc = spawn(chromeBin, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--use-gl=angle',
    '--use-angle=d3d11',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--enable-unsafe-swiftshader',
    '--window-size=1600,900',
    'about:blank'
  ], { stdio: 'ignore' });
  const port = await waitForDevToolsPort(portFile);
  return { proc, port, userDataDir };
}

async function openNewTab(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const json = await res.json();
  const cdp = new CDPClient(json.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  return { cdp, targetId: json.id };
}

async function evalJS(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) {
    throw new Error(`Eval error: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description || ''}`);
  }
  return res.result?.value;
}

function encodeWebp(ffmpeg, pngBuf, outPath, w, h, quality = 82) {
  const tmpPng = outPath + '.tmp.png';
  fs.writeFileSync(tmpPng, pngBuf);
  execFileSync(ffmpeg, [
    '-y', '-loglevel', 'error', '-i', tmpPng,
    '-vf', `scale=${w}:${h}:flags=lanczos`,
    '-c:v', 'libwebp', '-quality', String(quality), '-preset', 'picture', '-compression_level', '6',
    outPath
  ]);
  fs.unlinkSync(tmpPng);
}

function encodeLoopVideos(ffmpeg, framesDir, fps, outMp4, outWebm, fadeFrames = 14) {
  const files = fs.readdirSync(framesDir).filter((f) => f.endsWith('.jpg')).sort();
  const total = files.length;
  const dur = (total - fadeFrames) / fps;
  const fadeDur = fadeFrames / fps;
  // Build a seamless loop by splitting [head(fade), body, tail(fade)] -> xfade(tail -> head)
  const filter = [
    `[0:v]split=3[v1][v2][v3]`,
    `[v1]trim=start_frame=0:end_frame=${fadeFrames},setpts=PTS-STARTPTS[head]`,
    `[v2]trim=start_frame=${fadeFrames}:end_frame=${total - fadeFrames},setpts=PTS-STARTPTS[body]`,
    `[v3]trim=start_frame=${total - fadeFrames}:end_frame=${total},setpts=PTS-STARTPTS[tail]`,
    `[tail][head]xfade=transition=fade:duration=${fadeDur.toFixed(4)}:offset=0,setpts=PTS-STARTPTS[seam]`,
    `[body][seam]concat=n=2:v=1:a=0,format=yuv420p[outv]`
  ].join(';');

  const inputPattern = path.join(framesDir, 'f_%04d.jpg');

  // MP4 (H.264, faststart, compact ~260-550 KB)
  const isHeavyRain = outMp4.includes('br2049');
  const scaleSuffix = isHeavyRain ? ',scale=960:540:flags=lanczos' : '';
  const mp4Crf = isHeavyRain ? '30' : '28';
  const webmCrf = isHeavyRain ? '41' : '38';

  execFileSync(ffmpeg, [
    '-y', '-loglevel', 'error',
    '-framerate', String(fps), '-i', inputPattern,
    '-filter_complex', filter.replace('format=yuv420p[outv]', `format=yuv420p${scaleSuffix}[outv]`),
    '-map', '[outv]',
    '-t', dur.toFixed(4),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', mp4Crf,
    '-profile:v', 'high', '-level', '4.0',
    '-movflags', '+faststart', '-an',
    outMp4
  ]);

  // WebM (VP9, compact ~240-520 KB)
  execFileSync(ffmpeg, [
    '-y', '-loglevel', 'error',
    '-framerate', String(fps), '-i', inputPattern,
    '-filter_complex', filter.replace('format=yuv420p[outv]', `format=yuv420p${scaleSuffix}[outv]`),
    '-map', '[outv]',
    '-t', dur.toFixed(4),
    '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', webmCrf,
    '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2',
    '-an',
    outWebm
  ]);
}

async function captureWorld(cdp, ffmpeg, baseUrl, world) {
  const worldDir = path.join(OUT_ROOT, world.id);
  fs.mkdirSync(worldDir, { recursive: true });
  const errors = [];
  const onException = (p) => errors.push(p.exceptionDetails?.text || 'JS exception');
  const onConsole = (p) => {
    if (p.type === 'error') errors.push((p.args || []).map((a) => a.value || a.description || '').join(' '));
  };
  cdp.on('Runtime.exceptionThrown', onException);
  cdp.on('Runtime.consoleAPICalled', onConsole);

  // Set deterministic 1600x900 viewport for hero capture
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });

  // Inject virtual RAF clock ONLY for smooth deterministic frame stepping during video capture later
  const url = `${baseUrl}/${world.path}?embed=1&hud=0&audio=0`;
  console.log(`\n=== Capturing ${world.id} (${url}) ===`);
  const tNav0 = Date.now();
  await cdp.send('Page.navigate', { url });

  // Wait for first frame ready + telemetry
  let perf = null;
  for (let i = 0; i < 300; i++) {
    perf = await evalJS(cdp, `(() => {
      const p = window._hdPerf || window._brPerf;
      const st = window.HDEngine && window.HDEngine.getState ? window.HDEngine.getState() : null;
      if (p && p.tBootMs > 0 && st && st.rtW > 0) return { perf: p, state: st };
      return null;
    })()`);
    if (perf) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!perf) throw new Error(`Timed out waiting for ${world.id} boot!`);
  const wallBootMs = Date.now() - tNav0;

  // Suppress HUD/toasts/hints cleanly during showcase capture
  await evalJS(cdp, `(() => {
    const st = document.createElement('style');
    st.textContent = '#toast,#restoreHint,#hud,#bootOverlay,#captionLayer{display:none!important;opacity:0!important;}';
    document.head.appendChild(st);
    const seg = document.querySelector('#resSeg [data-res="native"]');
    if (seg) seg.click();
    if (window.HDEngine) window.HDEngine.setHudHidden(true);
    return true;
  })()`);

  const waitFrames = async (n) => {
    await evalJS(cdp, `new Promise((resolve) => {
      let left = ${n};
      function step() { if (--left <= 0) resolve(true); else requestAnimationFrame(step); }
      requestAnimationFrame(step);
    })`);
  };

  await waitFrames(14);
  const settledState = await evalJS(cdp, `window.HDEngine.getState()`);
  console.log(`  Boot: wall=${wallBootMs}ms | compile=${perf.perf.tCompileMs}ms | bake=${perf.perf.tBakeMs}ms | total=${perf.perf.tBootMs}ms | HDR=${settledState.useHDR} | RT=${settledState.rtW}x${settledState.rtH}`);

  // 1. Capture Hero WebP (1600x900)
  const heroShot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  encodeWebp(ffmpeg, Buffer.from(heroShot.data, 'base64'), path.join(worldDir, 'hero.webp'), 1600, 900, 84);
  console.log(`  [hero.webp] ${(fs.statSync(path.join(worldDir, 'hero.webp')).size / 1024).toFixed(1)} KB`);

  // 2. Capture Palettes at 1280x720 (skip default palette -> reuses hero.webp)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFrames(6);
  for (const pal of (world.palettes || [])) {
    if (pal.id === world.defaultPalette) continue;
    await evalJS(cdp, `window.HDEngine.setPalette(${JSON.stringify(pal.id)}, true);`);
    await waitFrames(10);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const outPath = path.join(worldDir, `pal-${pal.id}.webp`);
    encodeWebp(ffmpeg, Buffer.from(shot.data, 'base64'), outPath, 1280, 720, 78);
    console.log(`  [pal-${pal.id}.webp] ${(fs.statSync(outPath).size / 1024).toFixed(1)} KB`);
  }

  // Restore default palette
  await evalJS(cdp, `window.HDEngine.setPalette(${JSON.stringify(world.defaultPalette)}, true);`);
  await waitFrames(6);

  // 3. Capture Presets at 1280x720 (skip default preset -> reuses hero.webp)
  if (!skipPresets) {
    const defKey = String(world.defaultPreset || '1');
    for (const pr of (world.presets || [])) {
      if (String(pr.key) === defKey) continue;
      await evalJS(cdp, `window.HDEngine.setPreset(${JSON.stringify(pr.key)}, true);`);
      // Wait enough frames for camera glide to settle nicely (smooth preset transitions!)
      await waitFrames(48);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const outPath = path.join(worldDir, `pre-${pr.key}.webp`);
      encodeWebp(ffmpeg, Buffer.from(shot.data, 'base64'), outPath, 1280, 720, 76);
      console.log(`  [pre-${pr.key}.webp] ${(fs.statSync(outPath).size / 1024).toFixed(1)} KB`);
    }
    await evalJS(cdp, `window.HDEngine.setPreset(${JSON.stringify(defKey)}, true);`);
    await waitFrames(48);
  }

  // 4. Capture Seamless 4.5s Cinemagraph Loop (1280x720 @ 24fps, 122 raw frames -> 14f crossfade = 108f = 4.5s!)
  if (!skipVideo) {
    const fps = 24;
    const rawFrames = 122;
    const fadeFrames = 14;
    const tmpFrames = fs.mkdtempSync(path.join(os.tmpdir(), `hdloop-${world.id}-`));
    console.log(`  Recording ${rawFrames} loop frames at 1280x720...`);

    // Pause briefly to capture cleanly at consistent dt per frame via fresh navigation with virtual time?
    // Even cleaner: capture in real-time with 1-frame pacing so every world animates naturally!
    await evalJS(cdp, `(() => {
      window.HDEngine.setParam('paused', false);
      window.HDEngine.setParam('timeScale', 0.9);
      window.HDEngine.setParam('moveSpeed', 0.85);
      return true;
    })()`);
    await waitFrames(4);
    for (let i = 0; i < rawFrames; i++) {
      await waitFrames(2);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, fromSurface: true });
      fs.writeFileSync(path.join(tmpFrames, `f_${String(i).padStart(4, '0')}.jpg`), Buffer.from(shot.data, 'base64'));
    }

    const outMp4 = path.join(worldDir, 'loop.mp4');
    const outWebm = path.join(worldDir, 'loop.webm');
    encodeLoopVideos(ffmpeg, tmpFrames, fps, outMp4, outWebm, fadeFrames);
    fs.rmSync(tmpFrames, { recursive: true, force: true });
    console.log(`  [loop.mp4]  ${(fs.statSync(outMp4).size / 1024).toFixed(1)} KB`);
    console.log(`  [loop.webm] ${(fs.statSync(outWebm).size / 1024).toFixed(1)} KB`);
  }

  // Test clean dispose
  await evalJS(cdp, `window.HDEngine.dispose && window.HDEngine.dispose()`);
  if (errors.length) {
    console.warn(`  [WARNINGS/ERRORS in ${world.id}]:`, errors.slice(0, 8));
  } else {
    console.log(`  [CLEAN] 0 JS/console errors`);
  }
}

async function main() {
  const chromeBin = findChrome();
  const ffmpeg = findFfmpeg();
  const { server, baseUrl } = await startServer();
  const { proc, port, userDataDir } = await launchChrome(chromeBin);
  try {
    const flagships = (CATALOG.worlds || [])
      .filter((w) => w.tier === 'flagship')
      .filter((w) => !onlyWorld || w.id === onlyWorld)
      .sort((a, b) => (a.order || 99) - (b.order || 99));

    for (const w of flagships) {
      const { cdp, targetId } = await openNewTab(port);
      try {
        await captureWorld(cdp, ffmpeg, baseUrl, w);
      } finally {
        cdp.close();
        try { await fetch(`http://127.0.0.1:${port}/json/close/${targetId}`); } catch {}
      }
    }
    console.log('\nAll previews captured successfully -> hub/previews/');
  } finally {
    try { proc.kill(); } catch {}
    server.close();
    setTimeout(() => { try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {} }, 400);
  }
}

main().catch((err) => {
  console.error('[CAPTURE FAIL]', err);
  process.exit(1);
});
