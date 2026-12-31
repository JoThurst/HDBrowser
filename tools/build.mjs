#!/usr/bin/env node
/**
 * tools/build.mjs — Zero-dependency single-file bundler for HDEngine.
 * Usage:
 *   node tools/build.mjs --world sandbox [--out dist/sandbox.html] [--audit]
 *   node tools/build.mjs --all [--hub] [--story] [--audit]
 *   node tools/build.mjs --hub [--audit]
 *   node tools/build.mjs --story [--audit]
 *
 * Stitches core/* + worlds/<id>/* into one completely self-contained HTML file
 * with zero external runtime dependencies, zero CDN links, and zero asset files.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE_DIR = path.join(ROOT, 'core');
const WORLDS_DIR = path.join(ROOT, 'worlds');
const DIST_DIR = path.join(ROOT, 'dist');

const HUB_DIR = path.join(ROOT, 'hub');
const STORY_DIR = path.join(ROOT, 'story');

const CORE_JS_ORDER = [
  'signal-hook.js',
  'scaler.js',
  'gl-pipeline.js',
  'post-shaders.js',
  'audio-rig.js',
  'camera-input.js',
  'hud-manifest.js',
  'runtime.js'
];

const WORLD_JS_ORDER = [
  'manifest.js',
  'shaders.js',
  'audio.js',
  'scene.js'
];

function parseArgs(argv) {
  const args = { world: null, out: null, all: false, hub: false, story: false, audit: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--world' && argv[i + 1]) args.world = argv[++i];
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a === '--all') args.all = true;
    else if (a === '--hub') args.hub = true;
    else if (a === '--story') args.story = true;
    else if (a === '--audit') args.audit = true;
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node tools/build.mjs --world <id> [--out <file>] [--audit] | --all [--hub] [--story] [--audit] | --hub | --story');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return args;
}

function readRequired(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
  return fs.readFileSync(filePath, 'utf8');
}

function readOptional(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
}

function extractManifestMeta(manifestSrc) {
  const titleMatch = manifestSrc.match(/title\s*:\s*['"`]([^'"`]+)['"`]/);
  const subMatch = manifestSrc.match(/subtitle\s*:\s*['"`]([^'"`]+)['"`]/);
  const descMatch = manifestSrc.match(/description\s*:\s*['"`]([^'"`]+)['"`]/);
  const title = titleMatch ? titleMatch[1] : 'HDENGINE';
  const subtitle = subMatch ? subMatch[1] : '';
  const description = descMatch ? descMatch[1] : 'Self-contained procedural WebGL 2 & Web Audio showcase. Zero external dependencies.';
  return {
    pageTitle: subtitle ? `${title} • ${subtitle}` : title,
    title,
    subtitle,
    description
  };
}

function auditHtml(html, worldId, opts = {}) {
  const issues = [];
  if (!opts.allowOutboundLinks) {
    const urlMatches = html.match(/https?:\/\/[^"'\s<>)]+/gi) || [];
    if (urlMatches.length > 0) {
      issues.push(`Found ${urlMatches.length} external URL(s): ${[...new Set(urlMatches)].slice(0, 5).join(', ')}`);
    }
  } else {
    // Hub/Story still prohibit external runtime asset fetches (src/stylesheet/font/import)
    const extRuntime = html.match(/<(script|img|audio|video|iframe|source)\b[^>]*\bsrc\s*=\s*["']https?:\/\//gi) || [];
    const extCss = html.match(/<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*href\s*=\s*["']https?:\/\//gi) || [];
    if (extRuntime.length || extCss.length) {
      issues.push(`Found external runtime asset ref(s): ${[...extRuntime, ...extCss].slice(0, 5).join(' | ')}`);
    }
  }
  const srcAttrMatches = html.match(/<(script|img|link|audio|video|iframe|source)\b[^>]*\b(src|href)\s*=\s*["'](?!data:|#)[^"']+["']/gi) || [];
  if (srcAttrMatches.length > 0) {
    issues.push(`Found ${srcAttrMatches.length} external element ref(s): ${srcAttrMatches.slice(0, 5).join(' | ')}`);
  }
  const fillTextMatches = html.match(/\.fillText\s*\(/g) || [];
  if (fillTextMatches.length > 0) {
    issues.push(`Found ${fillTextMatches.length} canvas fillText() call(s) (font-dependent across OSes).`);
  }
  if (issues.length > 0) {
    console.error(`[AUDIT FAIL] ${worldId}:`);
    for (const msg of issues) console.error(`  - ${msg}`);
    return false;
  }
  return true;
}

function measureFile(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return { rawBytes: 0, gzipBytes: 0, brotliBytes: 0, exists: false };
  const buf = fs.readFileSync(full);
  return {
    rawBytes: buf.length,
    gzipBytes: zlib.gzipSync(buf, { level: 9 }).length,
    brotliBytes: zlib.brotliCompressSync(buf).length,
    exists: true
  };
}

function buildEnrichedCatalog() {
  const catalogPath = path.join(WORLDS_DIR, 'catalog.json');
  const raw = JSON.parse(readRequired(catalogPath));
  const worlds = (raw.worlds || []).map((w) => Object.assign({}, w, { stats: measureFile(w.path) }));
  const flagships = worlds.filter((w) => w.tier === 'flagship');
  const totals = flagships.reduce((acc, w) => {
    acc.rawBytes += w.stats.rawBytes;
    acc.gzipBytes += w.stats.gzipBytes;
    acc.brotliBytes += w.stats.brotliBytes;
    return acc;
  }, { rawBytes: 0, gzipBytes: 0, brotliBytes: 0 });
  const storyMode = Object.assign({}, raw.storyMode || {});
  if (storyMode.href) storyMode.stats = measureFile(storyMode.href);
  return Object.assign({}, raw, {
    builtAt: new Date().toISOString().slice(0, 10),
    flagshipTotals: totals,
    storyMode,
    worlds
  });
}

function buildHub(doAudit) {
  const tpl = readRequired(path.join(HUB_DIR, 'template.html'));
  const css = readRequired(path.join(HUB_DIR, 'hub.css'));
  const js = readRequired(path.join(HUB_DIR, 'hub.js'));
  const catalog = buildEnrichedCatalog();
  const safeCatalog = JSON.stringify(catalog).replace(/<\/script>/gi, '<\\/script>');
  const safeJs = js.replace(/<\/script>/gi, '<\\/script>');
  const html = tpl
    .replace('/*__HUB_CSS__*/', () => css.trim())
    .replace('/*__HUB_CATALOG__*/', () => safeCatalog)
    .replace('/*__HUB_JS__*/', () => safeJs);
  const outPath = path.join(ROOT, 'index.html');
  fs.writeFileSync(outPath, html, 'utf8');
  const rawBytes = Buffer.byteLength(html, 'utf8');
  const gzBytes = zlib.gzipSync(html, { level: 9 }).length;
  console.log(`[BUILD OK] hub -> index.html (${(rawBytes / 1024).toFixed(1)} KB raw | ${(gzBytes / 1024).toFixed(1)} KB gzip | ${catalog.worlds.length} worlds)`);
  if (doAudit) {
    const ok = auditHtml(html, 'hub', { allowOutboundLinks: true });
    if (!ok) process.exitCode = 1;
    else console.log('[AUDIT OK] hub: 0 external runtime assets, 0 external element refs, 0 fillText()');
  }
}

function buildStory(doAudit) {
  const tpl = readRequired(path.join(STORY_DIR, 'template.html'));
  const css = readRequired(path.join(STORY_DIR, 'story.css'));
  const chronicle = readRequired(path.join(STORY_DIR, 'chronicle.js'));
  const engine = readRequired(path.join(STORY_DIR, 'engine.js'));
  const safeJs = `(() => {\n'use strict';\n/* === story/chronicle.js === */\n${chronicle.trim()}\n\n/* === story/engine.js === */\n${engine.trim()}\n})();`.replace(/<\/script>/gi, '<\\/script>');
  const html = tpl
    .replace('/*__STORY_CSS__*/', () => css.trim())
    .replace('/*__STORY_JS__*/', () => safeJs);
  const outPath = path.join(ROOT, 'story.html');
  fs.writeFileSync(outPath, html, 'utf8');
  const rawBytes = Buffer.byteLength(html, 'utf8');
  const gzBytes = zlib.gzipSync(html, { level: 9 }).length;
  console.log(`[BUILD OK] story -> story.html (${(rawBytes / 1024).toFixed(1)} KB raw | ${(gzBytes / 1024).toFixed(1)} KB gzip)`);
  if (doAudit) {
    const ok = auditHtml(html, 'story');
    if (!ok) process.exitCode = 1;
    else console.log('[AUDIT OK] story: 0 external URLs, 0 external refs, 0 fillText()');
  }
}

function buildWorld(worldId, customOut, doAudit) {
  const worldDir = path.join(WORLDS_DIR, worldId);
  if (!fs.existsSync(worldDir) || !fs.statSync(worldDir).isDirectory()) {
    throw new Error(`World directory not found: ${worldDir}`);
  }

  const shellHtml = readRequired(path.join(CORE_DIR, 'shell.html'));
  const shellCss = readRequired(path.join(CORE_DIR, 'shell.css'));

  const coreChunks = CORE_JS_ORDER.map((name) => {
    const src = readRequired(path.join(CORE_DIR, name));
    return `/* === core/${name} === */\n${src.trim()}\n`;
  });

  const manifestSrc = readRequired(path.join(worldDir, 'manifest.js'));
  const meta = extractManifestMeta(manifestSrc);

  const worldChunks = [];
  for (const name of WORLD_JS_ORDER) {
    const src = name === 'manifest.js'
      ? manifestSrc
      : readOptional(path.join(worldDir, name));
    if (src != null) {
      worldChunks.push(`/* === worlds/${worldId}/${name} === */\n${src.trim()}\n`);
    }
  }

  const bundledJs = [
    `(() => {\n'use strict';\n`,
    `const __HD_WORLD_ID__ = ${JSON.stringify(worldId)};\n`,
    ...coreChunks,
    ...worldChunks,
    `if (window.HDEngine && typeof window.HDEngine._boot === 'function') {\n  window.HDEngine._boot();\n}\n`,
    `})();`
  ].join('\n');

  const safeEscape = (s) => s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

  // Escape literal closing script tags inside JS payload if any ever occur
  const safeJs = bundledJs.replace(/<\/script>/gi, '<\\/script>');

  const worldCss = readOptional(path.join(worldDir, 'style.css')) || '';
  const combinedCss = shellCss.trim() + (worldCss ? `\n\n/* === worlds/${worldId}/style.css === */\n${worldCss.trim()}` : '');

  const html = shellHtml
    .replace('<!--__HD_TITLE__-->', safeEscape(meta.pageTitle))
    .replace('<!--__HD_DESCRIPTION__-->', safeEscape(meta.description))
    .replace('/*__HD_CSS__*/', () => combinedCss)
    .replace('<!--__HD_BOOT_TITLE__-->', `${safeEscape(meta.title)}`)
    .replace('/*__HD_JS__*/', () => safeJs);

  const outPath = customOut ? path.resolve(ROOT, customOut) : path.join(DIST_DIR, `${worldId}.html`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');

  const rawBytes = Buffer.byteLength(html, 'utf8');
  const gzBytes = zlib.gzipSync(html, { level: 9 }).length;
  const lineCount = html.split(/\r?\n/).length;

  console.log(
    `[BUILD OK] ${worldId} -> ${path.relative(ROOT, outPath)} ` +
    `(${(rawBytes / 1024).toFixed(1)} KB raw | ${(gzBytes / 1024).toFixed(1)} KB gzip | ${lineCount} lines)`
  );

  if (doAudit) {
    const ok = auditHtml(html, worldId);
    if (!ok) process.exitCode = 1;
    else console.log(`[AUDIT OK] ${worldId}: 0 external URLs, 0 external refs, 0 fillText()`);
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  let didWork = false;
  if (args.all) {
    const entries = fs.readdirSync(WORLDS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(WORLDS_DIR, d.name, 'manifest.js')))
      .map((d) => d.name)
      .sort();
    if (entries.length === 0) throw new Error('No worlds found with manifest.js');
    for (const id of entries) buildWorld(id, null, args.audit);
    if (args.audit && fs.existsSync(path.join(ROOT, 'br2049.html'))) {
      const brHtml = fs.readFileSync(path.join(ROOT, 'br2049.html'), 'utf8');
      const ok = auditHtml(brHtml, 'br2049');
      if (!ok) process.exitCode = 1;
      else console.log('[AUDIT OK] br2049: 0 external URLs, 0 external refs, 0 fillText()');
    }
    didWork = true;
  } else if (args.world) {
    buildWorld(args.world, args.out, args.audit);
    didWork = true;
  }
  if (args.story) {
    buildStory(args.audit);
    didWork = true;
  }
  if (args.hub) {
    buildHub(args.audit);
    didWork = true;
  }
  if (!didWork) {
    throw new Error('Specify --world <id>, --all, --hub, or --story. Run with --help for usage.');
  }
}

main();
