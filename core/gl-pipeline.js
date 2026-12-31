/* WebGL 2 context init, extension probing, RT/MRT helpers & async compiler */
function hdCreateGL(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: opts.powerPreference || 'high-performance',
    preserveDrawingBuffer: Boolean(opts.preserveDrawingBuffer)
  });
  if (!gl) return null;

  const extColorFloat  = gl.getExtension('EXT_color_buffer_float');
  const extColorHalf   = gl.getExtension('EXT_color_buffer_half_float');
  const extFloatLinear = gl.getExtension('OES_texture_float_linear');
  const extParallel    = gl.getExtension('KHR_parallel_shader_compile');
  const extAniso = gl.getExtension('EXT_texture_filter_anisotropic') ||
                   gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
                   gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso = extAniso ? Math.min(16, gl.getParameter(extAniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
  let useHDR = Boolean(extColorFloat || extColorHalf);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  function resolveFormat(spec) {
    if (spec === 'RGBA32F' && extColorFloat) {
      return { internalFormat: gl.RGBA32F, type: gl.FLOAT, nearestOnly: true };
    }
    if (spec === 'RGBA16F' && useHDR) {
      return { internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT, nearestOnly: !extFloatLinear && !extColorHalf };
    }
    return { internalFormat: gl.RGBA8, type: gl.UNSIGNED_BYTE, nearestOnly: false };
  }

  function createRT(w, h, wantHDR = useHDR, forceNearest = false, fmtOverride = null) {
    const spec = fmtOverride || (wantHDR ? 'RGBA16F' : 'RGBA8');
    const fmt = resolveFormat(spec);
    const filter = (forceNearest || fmt.nearestOnly) ? gl.NEAREST : gl.LINEAR;

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internalFormat, w, h, 0, gl.RGBA, fmt.type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fb);
      return null;
    }
    return { fb, tex, w, h, hdr: spec !== 'RGBA8' && fmt.internalFormat !== gl.RGBA8 };
  }

  // Generalized N-attachment MRT framebuffer helper
  function createMRT(w, h, specs) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const texes = [];
    const attachments = [];
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const fmt = resolveFormat(s.fmt || (s.hdr ? 'RGBA16F' : 'RGBA8'));
      const filter = (s.nearest !== false || fmt.nearestOnly) ? gl.NEAREST : gl.LINEAR;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internalFormat, w, h, 0, gl.RGBA, fmt.type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const att = gl.COLOR_ATTACHMENT0 + i;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, att, gl.TEXTURE_2D, tex, 0);
      texes.push(tex);
      attachments.push(att);
    }
    gl.drawBuffers(attachments);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      texes.forEach((t) => gl.deleteTexture(t));
      gl.deleteFramebuffer(fb);
      return null;
    }
    return { fb, texes, w, h };
  }

  function destroyRT(rt) {
    if (!rt) return;
    if (rt.texes) rt.texes.forEach((t) => gl.deleteTexture(t));
    if (rt.tex) gl.deleteTexture(rt.tex);
    if (rt.fb) gl.deleteFramebuffer(rt.fb);
  }

  function createTiledTexFromCanvas(cv, mipmaps = true) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (mipmaps) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (extAniso && maxAniso > 1) {
      gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    }
    return tex;
  }

  function formatShaderLog(name, src, log) {
    const lineMatch = String(log || '').match(/ERROR:\s*\d+:(\d+)/);
    if (!lineMatch) return `Shader [${name}] failed:\n${log}`;
    const errLine = Math.max(1, Number(lineMatch[1]));
    const lines = src.split(/\r?\n/);
    const start = Math.max(0, errLine - 3);
    const end = Math.min(lines.length, errLine + 2);
    const excerpt = lines.slice(start, end)
      .map((l, i) => `${start + i + 1 === errLine ? '>' : ' '} ${start + i + 1}: ${l}`)
      .join('\n');
    return `Shader [${name}] failed:\n${log}\n${excerpt}`;
  }

  function finalizeProgram(p) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(p);
      throw new Error('Program link failed: ' + info);
    }
    const uniforms = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      uniforms[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { program: p, uniforms };
  }

  function buildProgramsAsync(defs, onProgress, onDone, onError, perfObj) {
    try {
      const tCompileStart = performance.now();
      if (perfObj) {
        perfObj.tStart = tCompileStart;
        perfObj.perShaderMs = perfObj.perShaderMs || {};
      }
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, HD_QUAD_VS);
      gl.compileShader(vs);

      // Sort heaviest shaders first so parallel GPU worker threads start on them earliest
      const queue = defs.map((d, idx) => ({
        name: d.name, key: d.key, src: d.src, heavy: d.src.length > 12000, idx
      })).sort((a, b) => b.src.length - a.src.length);

      const pending = [];
      const out = {};
      let submitted = 0;
      let completed = 0;
      let vsChecked = false;
      const total = queue.length;
      if (onProgress) onProgress(0, total, 'Preparing GPU shaders…');

      function submitSlice() {
        if (submitted >= total) return;
        const maxBatch = extParallel ? 3 : 1;
        let count = 0;
        while (submitted < total && count < maxBatch) {
          const d = queue[submitted++];
          const t0 = performance.now();
          const fs = gl.createShader(gl.FRAGMENT_SHADER);
          gl.shaderSource(fs, d.src);
          gl.compileShader(fs);
          const p = gl.createProgram();
          gl.attachShader(p, vs);
          gl.attachShader(p, fs);
          gl.linkProgram(p);
          pending.push({ name: d.name, key: d.key, src: d.src, fs, program: p, done: false, t0 });
          count++;
          // When parallel compile exists, give heavy shaders their own submission tick to avoid main-thread stalls
          if (d.heavy) break;
        }
      }

      function poll() {
        try {
          submitSlice();
          const sliceStart = performance.now();
          let allDone = submitted >= total;
          for (const it of pending) {
            if (it.done) continue;
            // Enforce ~7ms per-frame finalization budget so progress bar stays fluid
            if (completed > 0 && performance.now() - sliceStart > 7.0) {
              allDone = false;
              continue;
            }
            let ready = false;
            if (extParallel) {
              ready = gl.getProgramParameter(it.program, extParallel.COMPLETION_STATUS_KHR);
            } else {
              ready = true;
            }
            if (ready) {
              if (!vsChecked) {
                vsChecked = true;
                if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
                  throw new Error(formatShaderLog('HD_QUAD_VS', HD_QUAD_VS, gl.getShaderInfoLog(vs)));
                }
              }
              if (!gl.getShaderParameter(it.fs, gl.COMPILE_STATUS)) {
                throw new Error(formatShaderLog(it.name, it.src, gl.getShaderInfoLog(it.fs)));
              }
              out[it.key] = finalizeProgram(it.program);
              if (perfObj) perfObj.perShaderMs[it.name] = Math.round(performance.now() - it.t0);
              gl.deleteShader(it.fs);
              it.done = true;
              completed++;
              if (onProgress) onProgress(completed, total, `Compiling GPU pipeline… ${completed}/${total}`);
            } else {
              allDone = false;
            }
          }
          if (allDone && completed === total) {
            gl.deleteShader(vs);
            if (perfObj) perfObj.tCompileMs = Math.round(performance.now() - tCompileStart);
            onDone(out);
          } else {
            requestAnimationFrame(poll);
          }
        } catch (err) {
          onError(err);
        }
      }
      requestAnimationFrame(poll);
    } catch (err) {
      onError(err);
    }
  }

  function drawPass(prog, targetFbo, w, h, mrtCount = 1) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    if (targetFbo !== null) {
      if (mrtCount > 1) {
        const atts = [];
        for (let i = 0; i < mrtCount; i++) atts.push(gl.COLOR_ATTACHMENT0 + i);
        gl.drawBuffers(atts);
      } else {
        gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      }
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.program);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function disposeContext() {
    try {
      gl.deleteVertexArray(vao);
      const loseExt = gl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();
    } catch (_) {}
  }

  return {
    gl, vao, maxAniso,
    extColorFloat, extColorHalf, extFloatLinear, extParallel,
    get useHDR() { return useHDR; },
    set useHDR(v) { useHDR = Boolean(v); },
    createRT, createMRT, destroyRT,
    createTiledTexFromCanvas,
    buildProgramsAsync, drawPass, disposeContext
  };
}
