/* Camera basis builder, dual-mode rig ('orbit' | 'corridor'), & unified input */
function hdBuildCamBasis(yaw, pitch, rollRad) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw),   sy = Math.sin(yaw);
  const fwd = [-sy * cp, sp, -cy * cp];
  let rx = -fwd[2], ry = 0, rz = fwd[0];
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; rz /= rLen;
  const ux = ry * fwd[2] - rz * fwd[1];
  const uy = rz * fwd[0] - rx * fwd[2];
  const uz = rx * fwd[1] - ry * fwd[0];
  const cr = Math.cos(rollRad), sr = Math.sin(rollRad);
  const rRx = rx * cr + ux * sr, rRy = ry * cr + uy * sr, rRz = rz * cr + uz * sr;
  const uRx = -rx * sr + ux * cr, uRy = -ry * sr + uy * cr, uRz = -rz * sr + uz * cr;
  return new Float32Array([rRx, rRy, rRz, uRx, uRy, uRz, fwd[0], fwd[1], fwd[2]]);
}

function hdBuildLookAtBasis(eye, target, rollRad = 0) {
  let fx = target[0] - eye[0];
  let fy = target[1] - eye[1];
  let fz = target[2] - eye[2];
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen; fy /= fLen; fz /= fLen;

  // World up [0, 1, 0], safe fallback near zenith
  let ux0 = 0, uy0 = 1, uz0 = 0;
  if (Math.abs(fy) > 0.992) { ux0 = 0; uy0 = 0; uz0 = 1; }
  let rx = fy * uz0 - fz * uy0;
  let ry = fz * ux0 - fx * uz0;
  let rz = fx * uy0 - fy * ux0;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;

  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const cr = Math.cos(rollRad), sr = Math.sin(rollRad);
  const rRx = rx * cr + ux * sr, rRy = ry * cr + uy * sr, rRz = rz * cr + uz * sr;
  const uRx = -rx * sr + ux * cr, uRy = -ry * sr + uy * cr, uRz = -rz * sr + uz * cr;
  return new Float32Array([rRx, rRy, rRz, uRx, uRy, uRz, fx, fy, fz]);
}

function hdCreateCameraRig(manifest) {
  const cfg = manifest.camera || {};
  const mode = cfg.mode === 'corridor' ? 'corridor' : 'orbit';
  const wrapZ = Number(cfg.wrapZ) || 0;
  const target = cfg.target ? [...cfg.target] : [0, 1.5, 0];
  const presets = manifest.presets || [];
  const p0 = presets[0] || {
    alt: 2.0, lat: 0, pitch: 0.1, yaw: 0, roll: 0, zoom: 1.0, speed: 0,
    dist: 12, azim: 0.4, elev: 0.2, orbitSpeed: 0.12, focusDist: 12, dofScale: 0.5
  };

  const cam = {
    mode, wrapZ, target,
    worldZ: cfg.startZ != null ? cfg.startZ : 0,
    // Interpolated preset params
    alt: p0.alt ?? 2.0,
    lat: p0.lat ?? 0.0,
    pitch: p0.pitch ?? 0.1,
    yaw: p0.yaw ?? 0.0,
    roll: p0.roll ?? 0.0,
    zoom: p0.zoom ?? 1.0,
    speed: p0.speed ?? 0.0,
    dist: p0.dist ?? 12.0,
    azim: p0.azim ?? 0.4,
    elev: p0.elev ?? 0.2,
    orbitSpeed: p0.orbitSpeed ?? 0.10,
    focusDist: p0.focusDist ?? 18.0,
    dofScale: p0.dofScale ?? 0.5,
    // User offsets
    userYaw: 0, targetUserYaw: 0,
    userPitch: 0, targetUserPitch: 0,
    userRoll: 0, targetUserRoll: 0,
    userLat: 0, targetUserLat: 0,
    userAlt: 0, targetUserAlt: 0,
    userZoom: 1.0, targetUserZoom: 1.0,
    orbitDrift: 0,
    dragging: false,
    // Current evaluated frame state
    pos: [0, 2, 12],
    mat: hdBuildCamBasis(0, 0, 0),
    tanHalfFov: Math.tan(Math.PI * 0.20),
    effZoom: 1.0,
    effPitchDeg: 0,
    prevPos: [0, 2, 12],
    prevMat: hdBuildCamBasis(0, 0, 0),
    prevTanHalfFov: Math.tan(Math.PI * 0.20),
    camVel: 0
  };

  function resetOffsets() {
    cam.targetUserYaw = 0;
    cam.targetUserPitch = 0;
    cam.targetUserRoll = 0;
    cam.targetUserLat = 0;
    cam.targetUserAlt = 0;
    cam.targetUserZoom = 1.0;
  }

  function snapToPreset(preset) {
    if (!preset) return;
    resetOffsets();
    cam.userYaw = 0; cam.userPitch = 0; cam.userRoll = 0;
    cam.userLat = 0; cam.userAlt = 0; cam.userZoom = 1.0;
    cam.alt = preset.alt ?? cam.alt;
    cam.lat = preset.lat ?? cam.lat;
    cam.pitch = preset.pitch ?? cam.pitch;
    cam.yaw = preset.yaw ?? cam.yaw;
    cam.roll = preset.roll ?? cam.roll;
    cam.zoom = preset.zoom ?? cam.zoom;
    cam.speed = preset.speed ?? cam.speed;
    cam.dist = preset.dist ?? cam.dist;
    cam.azim = preset.azim ?? cam.azim;
    cam.elev = preset.elev ?? cam.elev;
    cam.orbitSpeed = preset.orbitSpeed ?? cam.orbitSpeed;
    cam.focusDist = preset.focusDist ?? cam.focusDist;
    cam.dofScale = preset.dofScale ?? cam.dofScale;
  }

  function step(dtRaw, dtSim, state, preset) {
    const k = 1.0 - Math.exp(-dtRaw * 3.2);
    const kFast = 1.0 - Math.exp(-dtRaw * 9.0);

    cam.alt        += ((preset.alt ?? 2.0)         - cam.alt)        * k;
    cam.lat        += ((preset.lat ?? 0.0)         - cam.lat)        * k;
    cam.pitch      += ((preset.pitch ?? 0.1)       - cam.pitch)      * k;
    cam.yaw        += ((preset.yaw ?? 0.0)         - cam.yaw)        * k;
    cam.roll       += ((preset.roll ?? 0.0)        - cam.roll)       * k;
    cam.zoom       += ((preset.zoom ?? 1.0)        - cam.zoom)       * k;
    cam.speed      += ((preset.speed ?? 0.0)       - cam.speed)      * k;
    cam.dist       += ((preset.dist ?? 12.0)       - cam.dist)       * k;
    cam.azim       += ((preset.azim ?? 0.4)        - cam.azim)       * k;
    cam.elev       += ((preset.elev ?? 0.2)        - cam.elev)       * k;
    cam.orbitSpeed += ((preset.orbitSpeed ?? 0.10) - cam.orbitSpeed) * k;
    cam.focusDist  += ((preset.focusDist ?? 18.0)  - cam.focusDist)  * k;
    cam.dofScale   += ((preset.dofScale ?? 0.5)    - cam.dofScale)   * k;

    cam.userYaw   += (cam.targetUserYaw   - cam.userYaw)   * kFast;
    cam.userPitch += (cam.targetUserPitch - cam.userPitch) * kFast;
    cam.userRoll  += (cam.targetUserRoll  - cam.userRoll)  * kFast;
    cam.userLat   += (cam.targetUserLat   - cam.userLat)   * kFast;
    cam.userAlt   += (cam.targetUserAlt   - cam.userAlt)   * kFast;
    cam.userZoom  += (cam.targetUserZoom  - cam.userZoom)  * kFast;

    const rollRad = ((cam.roll + cam.userRoll + (state.rollOffset || 0)) * Math.PI) / 180.0;
    const effZoom = Math.min(2.8, Math.max(0.55, cam.zoom * cam.userZoom));
    cam.effZoom = effZoom;
    cam.tanHalfFov = Math.tan(Math.PI * (cfg.halfFovRad ? cfg.halfFovRad / Math.PI : 0.20)) / effZoom;

    let pos, mat;
    if (mode === 'corridor') {
      const moving = state.motionOn && !state.paused && cam.speed * state.moveSpeed > 0.01;
      if (moving) {
        cam.worldZ -= cam.speed * state.moveSpeed * dtSim;
        if (wrapZ > 0) {
          if (cam.worldZ < 0) cam.worldZ += wrapZ;
          if (cam.worldZ >= wrapZ) cam.worldZ -= wrapZ;
        }
      }
      const x = cam.lat + cam.userLat;
      const y = Math.max(0.15, cam.alt + cam.userAlt);
      const yaw = cam.yaw + cam.userYaw;
      const pitch = Math.max(-0.9, Math.min(1.25, cam.pitch + cam.userPitch));
      pos = [x, y, cam.worldZ];
      mat = hdBuildCamBasis(yaw, pitch, rollRad);
      cam.effPitchDeg = (pitch * 180) / Math.PI;
    } else {
      if (state.motionOn && !state.paused && !cam.dragging) {
        cam.orbitDrift += cam.orbitSpeed * state.moveSpeed * dtSim;
      }
      const az = cam.azim + cam.orbitDrift + cam.userYaw;
      const el = Math.max(0.03, Math.min(1.38, cam.elev + cam.userPitch));
      const d = Math.max(2.2, cam.dist / Math.max(0.55, cam.userZoom));
      const tgt = [
        target[0] + cam.userLat * 0.4,
        target[1] + cam.userAlt * 0.15,
        target[2]
      ];
      const ex = tgt[0] + Math.sin(az) * Math.cos(el) * d;
      const ey = Math.max(0.32, tgt[1] + Math.sin(el) * d);
      const ez = tgt[2] + Math.cos(az) * Math.cos(el) * d;
      pos = [ex, ey, ez];
      mat = hdBuildLookAtBasis(pos, tgt, rollRad);
      cam.effPitchDeg = (-el * 180) / Math.PI;
    }

    let dz = pos[2] - cam.prevPos[2];
    if (wrapZ > 0) {
      if (dz > wrapZ * 0.5) dz -= wrapZ;
      if (dz < -wrapZ * 0.5) dz += wrapZ;
    }
    const dPos = Math.hypot(pos[0] - cam.prevPos[0], pos[1] - cam.prevPos[1], dz);
    const dFwd = Math.hypot(mat[6] - cam.prevMat[6], mat[7] - cam.prevMat[7], mat[8] - cam.prevMat[8]);
    cam.camVel = dPos * 0.08 + dFwd;

    cam.pos = pos;
    cam.mat = mat;
    return cam;
  }

  function commitHistory() {
    cam.prevPos = [cam.pos[0], cam.pos[1], cam.pos[2]];
    cam.prevMat = new Float32Array(cam.mat);
    cam.prevTanHalfFov = cam.tanHalfFov;
  }

  function bindInput(canvas, callbacks) {
    let ptrMode = 'none';
    let lastX = 0, lastY = 0;
    const active = new Map();
    let prevPinchDist = 0;

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('dblclick', () => {
      if (callbacks.onDoubleClick) callbacks.onDoubleClick();
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (callbacks.onInteract) callbacks.onInteract(true);
      canvas.setPointerCapture(e.pointerId);
      active.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (active.size === 1) {
        lastX = e.clientX; lastY = e.clientY;
        ptrMode = (e.button === 2) ? 'roll' : (e.shiftKey ? 'pan' : 'look');
        cam.dragging = true;
        canvas.classList.add('dragging');
      } else if (active.size === 2) {
        const pts = [...active.values()];
        prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        ptrMode = 'pinch';
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!active.has(e.pointerId)) return;
      active.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrMode === 'pinch' && active.size >= 2) {
        const pts = [...active.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (prevPinchDist > 5) {
          if (callbacks.onInteract) callbacks.onInteract(false);
          cam.targetUserZoom = Math.min(2.8, Math.max(0.55, cam.targetUserZoom * (dist / prevPinchDist)));
        }
        prevPinchDist = dist;
        return;
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 0 && callbacks.onInteract) callbacks.onInteract(false);
      const sens = 0.0032 / Math.max(0.6, cam.effZoom);
      if (ptrMode === 'look') {
        if (mode === 'orbit') {
          cam.targetUserYaw   -= dx * sens * 1.4;
          cam.targetUserPitch  = Math.max(-0.65, Math.min(1.05, cam.targetUserPitch + dy * sens * 1.2));
        } else {
          cam.targetUserYaw   = Math.max(-1.8, Math.min(1.8, cam.targetUserYaw - dx * sens));
          cam.targetUserPitch = Math.max(-0.65, Math.min(0.95, cam.targetUserPitch + dy * sens));
        }
      } else if (ptrMode === 'roll') {
        cam.targetUserRoll = Math.max(-35, Math.min(35, cam.targetUserRoll + dx * 0.16));
      } else if (ptrMode === 'pan') {
        cam.targetUserLat = Math.max(-9.5, Math.min(9.5, cam.targetUserLat - dx * 0.02));
        cam.targetUserAlt = Math.max(-2.0, Math.min(24.0, cam.targetUserAlt + dy * 0.035));
      }
    });
    const endPtr = (e) => {
      active.delete(e.pointerId);
      if (active.size === 0) {
        ptrMode = 'none';
        cam.dragging = false;
        canvas.classList.remove('dragging');
      }
    };
    canvas.addEventListener('pointerup', endPtr);
    canvas.addEventListener('pointercancel', endPtr);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (callbacks.onInteract) callbacks.onInteract(false);
      cam.targetUserZoom = Math.min(2.8, Math.max(0.55, cam.targetUserZoom * Math.exp(-e.deltaY * 0.0012)));
    }, { passive: false });
  }

  function isSettled(preset) {
    if (cam.dragging) return false;
    if (cam.camVel > 1.2e-4) return false;
    if (Math.abs(cam.targetUserYaw - cam.userYaw) > 5e-4 ||
        Math.abs(cam.targetUserPitch - cam.userPitch) > 5e-4 ||
        Math.abs(cam.targetUserRoll - cam.userRoll) > 0.02 ||
        Math.abs(cam.targetUserLat - cam.userLat) > 5e-4 ||
        Math.abs(cam.targetUserAlt - cam.userAlt) > 5e-4 ||
        Math.abs(cam.targetUserZoom - cam.userZoom) > 5e-4) return false;
    if (!preset) return true;
    return (
      Math.abs((preset.alt ?? 2.0) - cam.alt) < 2e-3 &&
      Math.abs((preset.lat ?? 0.0) - cam.lat) < 2e-3 &&
      Math.abs((preset.pitch ?? 0.1) - cam.pitch) < 5e-4 &&
      Math.abs((preset.yaw ?? 0.0) - cam.yaw) < 5e-4 &&
      Math.abs((preset.roll ?? 0.0) - cam.roll) < 0.02 &&
      Math.abs((preset.zoom ?? 1.0) - cam.zoom) < 5e-4 &&
      Math.abs((preset.dist ?? 12.0) - cam.dist) < 2e-3 &&
      Math.abs((preset.azim ?? 0.4) - cam.azim) < 5e-4 &&
      Math.abs((preset.elev ?? 0.2) - cam.elev) < 5e-4
    );
  }

  return { cam, mode, resetOffsets, snapToPreset, step, commitHistory, bindInput, isSettled };
}
