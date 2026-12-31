#!/usr/bin/env node
/**
 * tools/validate-story.mjs — Validates story/chronicle.js graph reachability,
 * endings, and exact compatibility with all three flagship world manifests.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadChronicle() {
  const src = fs.readFileSync(path.join(ROOT, 'story', 'chronicle.js'), 'utf8');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  if (!ctx.window.HD_CHRONICLE) throw new Error('story/chronicle.js did not assign window.HD_CHRONICLE');
  return ctx.window.HD_CHRONICLE;
}

function loadManifestSpec(worldId) {
  if (worldId === 'br2049') {
    const html = fs.readFileSync(path.join(ROOT, 'br2049.html'), 'utf8');
    const palMatch = html.match(/const PALETTES = \[([\s\S]*?)\n\];/);
    const preMatch = html.match(/const PRESETS = \[([\s\S]*?)\n\];/);
    const palIds = new Set([...palMatch[1].matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]));
    const preKeys = new Set([...preMatch[1].matchAll(/key:\s*'([^']+)'/g)].map((m) => m[1]));
    const params = new Set([
      'paused', 'motionOn', 'walking', 'moveSpeed', 'walkSpeed', 'timeScale',
      'exposure', 'bloom', 'dofStrength', 'motionBlur', 'rollOffset', 'opticsOn', 'filmGrain',
      'smog', 'rain', 'wetness', 'holo', 'waterPhysics', 'lensDrops', 'blimpOn', 'lightningOn'
    ]);
    return { palettes: palIds, presets: preKeys, params, events: new Set(['flyby', 'lightning']) };
  }
  const src = fs.readFileSync(path.join(ROOT, 'worlds', worldId, 'manifest.js'), 'utf8');
  let manifest = null;
  const ctx = { HDEngine: { registerManifest: (m) => { manifest = m; } } };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const params = new Set([
    'paused', 'motionOn', 'moveSpeed', 'timeScale',
    'exposure', 'bloom', 'dofStrength', 'motionBlur', 'rollOffset', 'opticsOn', 'filmGrain',
    ...(manifest.toggles || []).map((t) => t.stateKey),
    ...(manifest.sliders || []).map((s) => s.stateKey)
  ]);
  return {
    palettes: new Set((manifest.palettes || []).map((p) => p.id)),
    presets: new Set((manifest.presets || []).map((p) => String(p.key))),
    params,
    events: new Set((manifest.events || []).map((e) => e.id))
  };
}

function main() {
  const chronicle = loadChronicle();
  const nodes = chronicle.nodes || {};
  const nodeIds = Object.keys(nodes);
  const errors = [];

  const specs = {
    br2049: loadManifestSpec('br2049'),
    'ochre-citadel': loadManifestSpec('ochre-citadel'),
    'event-horizon': loadManifestSpec('event-horizon')
  };

  // Validate start node
  if (!nodes[chronicle.startNode]) {
    errors.push(`Missing startNode: ${chronicle.startNode}`);
  }

  // BFS reachability
  const reachable = new Set();
  const queue = [chronicle.startNode];
  while (queue.length) {
    const id = queue.shift();
    if (!nodes[id] || reachable.has(id)) continue;
    reachable.add(id);
    const n = nodes[id];
    for (const ch of (n.choices || [])) {
      if (!nodes[ch.next]) {
        errors.push(`Node "${id}" choice "${ch.label}" targets missing node "${ch.next}"`);
      } else if (!reachable.has(ch.next)) {
        queue.push(ch.next);
      }
    }
  }

  // Check orphans & dead ends & endings
  const endings = [];
  let totalWords = 0;
  for (const id of nodeIds) {
    const n = nodes[id];
    if (!reachable.has(id)) errors.push(`Orphan node unreachable from start: "${id}"`);
    const bodyText = Array.isArray(n.body) ? n.body.join(' ') : String(n.body || '');
    const echoText = (n.echoes || []).map((e) => e.text || '').join(' ');
    totalWords += `${n.title || ''} ${bodyText} ${echoText}`.trim().split(/\s+/).filter(Boolean).length;
    if (n.isEnding) {
      endings.push(id);
    } else if (!n.choices || n.choices.length === 0) {
      errors.push(`Dead-end non-ending node: "${id}"`);
    }

    // Validate world & director cues
    const spec = specs[n.world];
    if (!spec) {
      errors.push(`Node "${id}" references unknown world: "${n.world}"`);
      continue;
    }
    const d = n.director || {};
    if (d.palette && d.palette !== 'axis-reactive' && !spec.palettes.has(d.palette)) {
      errors.push(`Node "${id}" (${n.world}) invalid palette: "${d.palette}"`);
    }
    if (d.preset !== undefined && !spec.presets.has(String(d.preset))) {
      errors.push(`Node "${id}" (${n.world}) invalid preset key: "${d.preset}"`);
    }
    if (d.params) {
      for (const pk of Object.keys(d.params)) {
        if (!spec.params.has(pk)) {
          errors.push(`Node "${id}" (${n.world}) invalid param: "${pk}"`);
        }
      }
    }
    for (const ev of (d.events || [])) {
      const evId = typeof ev === 'string' ? ev : ev.id;
      if (!spec.events.has(evId)) {
        errors.push(`Node "${id}" (${n.world}) invalid event: "${evId}"`);
      }
    }
  }

  const reachableEndings = endings.filter((id) => reachable.has(id));
  if (endings.length < 4) errors.push(`Expected >= 4 endings, found ${endings.length}`);

  console.log(`Nodes: ${nodeIds.length} | Reachable: ${reachable.size} | Endings: ${reachableEndings.length}/${endings.length} | Words: ~${totalWords}`);
  if (errors.length) {
    console.error('[STORY VALIDATION FAIL]');
    for (const e of errors) console.error('  -', e);
    process.exit(1);
  }
  console.log('[STORY VALIDATION OK] 0 orphans, 0 dead ends, 100% manifest-verified cues across all 3 worlds.');
}

main();
