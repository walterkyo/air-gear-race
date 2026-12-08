import './styles.css';
import * as THREE from 'three';
import {
  sanitizeCharId,
  EVENT,
  FIXED_DT,
  INPUT_BACK,
  INPUT_BOOST,
  INPUT_FWD,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  INPUT_TRICK1,
  INPUT_TRICK2,
  INPUT_ULT,
  PHASE,
  ROADS,
  STATE_AIR,
  STATE_BOOST,
  STATE_FINISHED,
  STATE_FIRE,
  STATE_GRIND,
  STATE_ULT,
  STATE_WALL_L,
  STATE_WALL_R,
  TRICK_TYPE
} from '../shared/constants.js';
import { createTrack } from '../shared/track.js';
import { createRacerState, stepRacer } from '../shared/physics.js';
import { createTrackVisuals } from './scene/trackMesh.js';
import { createSkaterMesh } from './scene/skaterMesh.js';
import { createVfxSystem } from './scene/vfx.js';
import { createAudioSystem } from './audio.js';
import { createNetworkClient } from './network.js';
import { createHudController } from './hud.js';

// 1. Track & Renderer Setup
let track = createTrack(Math.floor(Math.random() * 0x7fffffff) + 1);
const gameCanvas = document.getElementById('game-canvas');
const speedCanvas = document.getElementById('speedlines-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas: gameCanvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e2c4a);
scene.fog = new THREE.FogExp2(0x212d4a, 0.00115);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.3, 3400);

// Crisp cel-shaded lighting
const hemiLight = new THREE.HemisphereLight(0xa3d8ff, 0x2b243c, 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d2, 1.75);
sunLight.position.set(160, 280, 120);
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight(0x00d4ff, 0.65);
rimLight.position.set(-140, 80, -180);
scene.add(rimLight);

let trackVisuals = createTrackVisuals(track);
scene.add(trackVisuals.group);

const vfx = createVfxSystem(scene, speedCanvas);
const audio = createAudioSystem();

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  speedCanvas.width = w;
  speedCanvas.height = h;
}
window.addEventListener('resize', handleResize);
handleResize();

// 2. Lobby 3D Turntable Skater
let lobbySkater = createSkaterMesh({ name: 'PLAYER', road: 'wind', char: 'jin', showNameplate: false });
const lobbyStartPos = track.trackToWorld(14, 0, 0);
lobbySkater.root.position.set(lobbyStartPos.x, lobbyStartPos.y + 0.05, lobbyStartPos.z);
scene.add(lobbySkater.root);

function rebuildTrackForSeed(seed) {
  const numericSeed = Math.max(1, (Number(seed) || 1) >>> 0);
  if (track && track.seed === numericSeed) return;
  track = createTrack(numericSeed);
  scene.remove(trackVisuals.group);
  trackVisuals.dispose();
  trackVisuals = createTrackVisuals(track);
  scene.add(trackVisuals.group);
  const pos = track.trackToWorld(14, 0, 0);
  lobbyStartPos.x = pos.x;
  lobbyStartPos.y = pos.y;
  lobbyStartPos.z = pos.z;
  lobbySkater.root.position.set(pos.x, pos.y + 0.05, pos.z);
  hud.updateTrackZones(track.zones);
}

function setLobbyRider(charId, roadId) {
  if (lobbySkater.charId !== charId) {
    const visible = lobbySkater.root.visible;
    scene.remove(lobbySkater.root);
    lobbySkater.dispose();
    lobbySkater = createSkaterMesh({ name: 'PLAYER', road: roadId, char: charId, showNameplate: false });
    lobbySkater.root.position.set(lobbyStartPos.x, lobbyStartPos.y + 0.05, lobbyStartPos.z);
    lobbySkater.root.visible = visible;
    scene.add(lobbySkater.root);
  }
  lobbySkater.setLoadout(roadId);
}

// 3. Game & Multiplayer State
let appMode = 'lobby'; // 'lobby' | 'race' | 'results'
let currentRoom = null;
let mySlot = -1;
let isReady = false;
let racePhase = PHASE.LOBBY;
let raceTimeMs = 0;

let localRacer = null;
let localWorld = null;
let racerMeshes = new Map(); // slot -> SkaterMesh
let remoteBuffers = new Map(); // slot -> [{ t, state }]
let latestSnapRacers = [];
let pendingInputs = [];
let localTick = 0;
let prevInputMask = 0;
let physAccum = 0;
let visualOffset = { s: 0, x: 0, y: 0 };
let camShake = 0;
let currentFov = 64;
let currentCamRoll = 0;
let prevLocalFlags = 0;
let prevLocalTrickTimer = 0;
let pendingInviteJoin = null;

// Input handling (Keyboard + Left/Right Split Screen Gestures + Shift-Toggle Boost)
const keysDown = new Set();
let boostToggled = false;

let mobileFwdTimer = 0;
let mobileThrottle = 1.0;
let mobileSteerAxis = 0;
let mobileSteerTimer = 0;
let mobileJumpTimer = 0;
let mobileTrickTimer = 0;
let mobileUltTimer = 0;

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) {
    boostToggled = !boostToggled;
  }
  keysDown.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
});
window.addEventListener('blur', () => {
  keysDown.clear();
  boostToggled = false;
});

// Touch & Drag Gesture Tracking:
// - Left half: swipe down = accelerate (fast swipe auto-triggers boost)
// - Right half: swipe left/right = steer left/right, swipe up = jump / air-cushion landing
const activeTouches = new Map();
let activeMouseGesture = null;

function createGestureRecord(clientX, clientY) {
  return {
    side: clientX < window.innerWidth * 0.5 ? 'left' : 'right',
    startX: clientX,
    startY: clientY,
    anchorX: clientX,
    lastX: clientX,
    lastY: clientY,
    lastTime: performance.now(),
    jumped: false
  };
}

function processGestureMove(rec, clientX, clientY, now) {
  const dx = clientX - rec.lastX;
  const dy = clientY - rec.lastY;
  const dtMs = Math.max(8, now - rec.lastTime);

  if (rec.side === 'left') {
    // Top-to-bottom swipe pumps forward; faster swipe = stronger acceleration & auto-boost
    if (dy > 2) {
      const pxPerSec = (dy / dtMs) * 1000;
      const speedRatio = Math.max(0.65, Math.min(1.65, 0.55 + pxPerSec / 950));
      mobileThrottle = Math.max(mobileThrottle * 0.85, speedRatio);
      mobileFwdTimer = 0.44;
    }
  } else {
    // Re-anchor horizontal origin on direction reversal so back-and-forth swiping is instant
    const prevOffsetX = rec.lastX - rec.anchorX;
    if ((prevOffsetX > 4 && dx < -4) || (prevOffsetX < -4 && dx > 4)) {
      rec.anchorX = rec.lastX;
    }
    const offsetX = clientX - rec.anchorX;
    if (Math.abs(offsetX) >= 8 && Math.abs(dx) >= Math.abs(dy) * 0.5) {
      mobileSteerAxis = Math.max(-1, Math.min(1, offsetX / 42));
      mobileSteerTimer = 0.24;
    }

    // Bottom-to-top swipe on right half triggers Jump / Air-Cushion Landing
    if (!rec.jumped && rec.startY - clientY >= 24 && -dy > Math.abs(dx) * 0.65) {
      mobileJumpTimer = 0.16;
      rec.jumped = true;
    }
  }

  rec.lastX = clientX;
  rec.lastY = clientY;
  rec.lastTime = now;
}

function onTouchStart(e) {
  if (appMode !== 'race') return;
  if (e.target && e.target.closest('button')) return;
  if (e.cancelable) e.preventDefault();
  audio.unlock();
  for (const t of e.changedTouches) {
    activeTouches.set(t.identifier, createGestureRecord(t.clientX, t.clientY));
  }
}

function onTouchMove(e) {
  if (appMode !== 'race') return;
  if (e.cancelable) e.preventDefault();
  const now = performance.now();
  for (const t of e.changedTouches) {
    const rec = activeTouches.get(t.identifier);
    if (!rec) continue;
    processGestureMove(rec, t.clientX, t.clientY, now);
  }
}

function onTouchEnd(e) {
  if (appMode === 'race' && !(e.target && e.target.closest('button')) && e.cancelable) {
    e.preventDefault();
  }
  for (const t of e.changedTouches) {
    activeTouches.delete(t.identifier);
  }
}

window.addEventListener('touchstart', onTouchStart, { passive: false });
window.addEventListener('touchmove', onTouchMove, { passive: false });
window.addEventListener('touchend', onTouchEnd, { passive: false });
window.addEventListener('touchcancel', onTouchEnd, { passive: true });

// Mouse drag support for desktop gesture testing without affecting touch devices
window.addEventListener('pointerdown', (e) => {
  if (appMode !== 'race' || e.pointerType !== 'mouse' || e.button !== 0) return;
  if (e.target && e.target.closest('button')) return;
  audio.unlock();
  activeMouseGesture = createGestureRecord(e.clientX, e.clientY);
});
window.addEventListener('pointermove', (e) => {
  if (appMode !== 'race' || e.pointerType !== 'mouse' || !activeMouseGesture) return;
  processGestureMove(activeMouseGesture, e.clientX, e.clientY, performance.now());
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse') activeMouseGesture = null;
});
window.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'mouse') activeMouseGesture = null;
});

// Block iOS Safari pinch-zoom, long-press context menu, and accidental text selection during race
for (const evName of ['gesturestart', 'gesturechange', 'gestureend']) {
  window.addEventListener(
    evName,
    (e) => {
      if (appMode === 'race' && e.cancelable) e.preventDefault();
    },
    { passive: false }
  );
}
window.addEventListener('contextmenu', (e) => {
  if (appMode === 'race') e.preventDefault();
});
window.addEventListener('selectstart', (e) => {
  if (!e.target || (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA')) {
    e.preventDefault();
  }
});

function readPlayerInput() {
  let m = 0;
  const keyFwd = keysDown.has('KeyW') || keysDown.has('ArrowUp');
  const keyLeft = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
  const keyRight = keysDown.has('KeyD') || keysDown.has('ArrowRight');
  const gestureLeft = mobileSteerTimer > 0 && mobileSteerAxis < -0.15;
  const gestureRight = mobileSteerTimer > 0 && mobileSteerAxis > 0.15;

  if (keyFwd || mobileFwdTimer > 0) m |= INPUT_FWD;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) m |= INPUT_BACK;
  if (keyLeft || gestureLeft) m |= INPUT_LEFT;
  if (keyRight || gestureRight) m |= INPUT_RIGHT;
  if (keysDown.has('Space') || mobileJumpTimer > 0) m |= INPUT_JUMP;
  if (boostToggled || (mobileFwdTimer > 0 && mobileThrottle >= 1.15)) m |= INPUT_BOOST;
  if (keysDown.has('KeyE') || keysDown.has('KeyQ') || mobileTrickTimer > 0) m |= INPUT_TRICK1;
  if (keysDown.has('KeyF') || mobileUltTimer > 0) m |= INPUT_ULT;

  const keySteer = (keyRight ? 1 : 0) - (keyLeft ? 1 : 0);
  const steerAxis = keySteer !== 0 ? keySteer : (mobileSteerTimer > 0 ? mobileSteerAxis : 0);
  const throttle = keyFwd ? 1.0 : (mobileFwdTimer > 0 ? mobileThrottle : 1.0);
  return { inputMask: m, steerAxis, throttle };
}

function clearRaceMeshes() {
  for (const sk of racerMeshes.values()) {
    scene.remove(sk.root);
    sk.dispose();
  }
  racerMeshes.clear();
  remoteBuffers.clear();
  latestSnapRacers = [];
  localRacer = null;
  localWorld = null;
  pendingInputs = [];
}

function buildBasisQuaternion(frame, q = new THREE.Quaternion()) {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(frame.R.x, frame.R.y, frame.R.z),
    new THREE.Vector3(frame.U.x, frame.U.y, frame.U.z),
    new THREE.Vector3(-frame.T.x, -frame.T.y, -frame.T.z)
  );
  return q.setFromRotationMatrix(m);
}

// 4. Network + HUD Controllers
const network = createNetworkClient({
  onStatus: (connected, ping) => {
    hud.setNetworkStatus(connected, ping);
  },
  onInviteCodeDetected: (code) => {
    pendingInviteJoin = code;
    network.sendJson({ type: 'join_room', code, ...hud.getProfile() });
  },
  onMessage: (msg) => {
    switch (msg.type) {
      case 'welcome':
      case 'room_list':
        hud.renderOpenRooms(msg.rooms || []);
        break;

      case 'joined_room':
        currentRoom = msg.room;
        mySlot = msg.slot;
        isReady = false;
        appMode = 'lobby';
        if (currentRoom?.mapSeed) rebuildTrackForSeed(currentRoom.mapSeed);
        lobbySkater.root.visible = true;
        hud.showScreen('lobby');
        hud.renderRoomState(currentRoom, mySlot);
        if (pendingInviteJoin) {
          hud.showToast(`已透過邀請連結加入房間 #${msg.code}`);
          pendingInviteJoin = null;
        }
        break;

      case 'room_state':
        currentRoom = msg.room;
        if (currentRoom?.mapSeed) rebuildTrackForSeed(currentRoom.mapSeed);
        if (currentRoom.phase === PHASE.LOBBY && appMode !== 'lobby') {
          clearRaceMeshes();
          appMode = 'lobby';
          racePhase = PHASE.LOBBY;
          lobbySkater.root.visible = true;
          audio.stopMusic();
          hud.showScreen('lobby');
        }
        hud.renderRoomState(currentRoom, mySlot);
        break;

      case 'left_room':
        currentRoom = null;
        mySlot = -1;
        isReady = false;
        clearRaceMeshes();
        appMode = 'lobby';
        racePhase = PHASE.LOBBY;
        lobbySkater.root.visible = true;
        audio.stopMusic();
        hud.showScreen('lobby');
        hud.renderRoomState(null, -1);
        hud.renderOpenRooms(msg.rooms || []);
        break;

      case 'race_started':
        if (msg.mapSeed) rebuildTrackForSeed(msg.mapSeed);
        startLocalRaceView(msg.roster, msg.countdownMs);
        break;

      case 'countdown':
        hud.showCountdown(msg.seconds > 0 ? String(msg.seconds) : 'FIRE!');
        audio.playSfx(msg.seconds > 0 ? 'countdown' : 'go');
        break;

      case 'race_go':
        racePhase = PHASE.RACING;
        hud.showCountdown('GO!!');
        audio.playSfx('go');
        setTimeout(() => hud.showCountdown(null), 650);
        break;

      case 'race_finished':
        appMode = 'results';
        racePhase = PHASE.FINISHED;
        audio.stopMusic();
        audio.playSfx('finish');
        const amHost = currentRoom ? currentRoom.hostSlot === mySlot : true;
        hud.showResults(msg.standings || [], mySlot, amHost);
        break;

      case 'error':
        hud.showToast(`提示：${msg.error}`);
        break;
    }
  },
  onSnapshot: (snap) => {
    handleServerSnapshot(snap);
  }
});

const hud = createHudController({
  onLoadoutChange: (profile) => {
    audio.unlock();
    setLobbyRider(profile.char, profile.road);
    if (currentRoom) {
      network.sendJson({ type: 'update_profile', ...profile });
    }
  },
  onQuickPlay: (profile) => {
    audio.unlock();
    network.sendJson({ type: 'quick_play', ...profile });
  },
  onCreateRoom: (payload) => {
    audio.unlock();
    network.sendJson({ type: 'create_room', ...payload });
  },
  onJoinRoom: (code, profile) => {
    audio.unlock();
    network.sendJson({ type: 'join_room', code, ...profile });
  },
  onRefreshRooms: () => {
    network.sendJson({ type: 'list_rooms' });
  },
  onLeaveRoom: () => {
    network.sendJson({ type: 'leave_room' });
  },
  onRoomConfig: (cfg) => {
    network.sendJson({ type: 'set_room_config', ...cfg });
  },
  onRerollMap: () => {
    audio.unlock();
    network.sendJson({ type: 'reroll_map' });
  },
  onToggleReady: () => {
    isReady = !isReady;
    network.sendJson({ type: 'set_ready', ready: isReady });
  },
  onStartRace: () => {
    audio.unlock();
    network.sendJson({ type: 'start_race' });
  },
  onRematch: () => {
    network.sendJson({ type: 'rematch' });
  },
  onToggleMute: () => {
    const muted = audio.toggleMute();
    hud.updateMuteLabel(muted);
  },
  onTouchTrick: () => {
    audio.unlock();
    mobileTrickTimer = 0.14;
  },
  onTouchUlt: () => {
    audio.unlock();
    mobileUltTimer = 0.14;
  }
});
hud.updateTrackZones(track.zones);

function startLocalRaceView(roster, countdownMs) {
  clearRaceMeshes();
  lobbySkater.root.visible = false;

  appMode = 'race';
  racePhase = PHASE.COUNTDOWN;
  raceTimeMs = 0;
  localTick = 0;
  prevInputMask = 0;
  boostToggled = false;
  mobileFwdTimer = 0;
  mobileThrottle = 1.0;
  mobileSteerAxis = 0;
  mobileSteerTimer = 0;
  mobileJumpTimer = 0;
  mobileTrickTimer = 0;
  mobileUltTimer = 0;
  activeTouches.clear();
  activeMouseGesture = null;
  hud.setGestureFeedback({});
  physAccum = 0;
  visualOffset = { s: 0, x: 0, y: 0 };
  camShake = 0;
  prevLocalFlags = 0;
  prevLocalTrickTimer = 0;

  trackVisuals.syncGlassMask(0);

  const allRacers = [];
  for (const entry of roster) {
    const sk = createSkaterMesh({
      name: entry.name,
      road: entry.road,
      char: sanitizeCharId(entry.char, entry.slot),
      showNameplate: entry.slot !== mySlot
    });
    scene.add(sk.root);
    scene.add(sk.trailMesh);
    racerMeshes.set(entry.slot, sk);

    const state = createRacerState(entry.slot, entry);
    allRacers.push(state);
    if (entry.slot === mySlot) {
      localRacer = state;
    } else {
      remoteBuffers.set(entry.slot, []);
    }
  }

  localWorld = {
    racers: allRacers,
    wakes: [],
    brokenGlassMask: 0,
    raceTimeMs: 0,
    tick: 0,
    events: []
  };

  latestSnapRacers = allRacers;
  hud.setupRacePips(roster, mySlot);
  hud.showScreen('race');
  hud.showCountdown(String(Math.ceil((countdownMs || 3000) / 1000)));
  audio.startMusic();
}

function handleServerSnapshot(snap) {
  if (appMode !== 'race' && appMode !== 'results') return;

  racePhase = snap.phase;
  raceTimeMs = snap.raceTimeMs;
  latestSnapRacers = snap.racers;

  // Sync glass curtain breakage & trigger shard bursts
  const newlyBrokenPos = trackVisuals.syncGlassMask(snap.brokenGlassMask);
  for (const pos of newlyBrokenPos) {
    vfx.emitBurst(pos, 26, '#80F0FF', 16, 1.8, 0.75);
  }
  if (localWorld) {
    localWorld.brokenGlassMask = snap.brokenGlassMask;
  }

  // Handle authoritative race events for audio, popups & screen shake
  for (let i = 0; i < snap.events.length; i++) {
    const ev = snap.events[i];
    const isMe = ev.slot === mySlot;
    if (ev.type === EVENT.GLASS_BREAK && isMe) {
      audio.playSfx('glass_break');
      hud.pushPopup('GLASS SMASH!! +SPEED', '#00D4FF');
      camShake = Math.max(camShake, 0.45);
    } else if (ev.type === EVENT.PERFECT_LAND && isMe) {
      audio.playSfx('perfect_land');
      hud.pushPopup('PERFECT LANDING!! +ENERGY', '#A3FF12');
      const wp = track.trackToWorld(localRacer.s, localRacer.x, localRacer.y);
      vfx.emitBurst(wp, 16, '#A3FF12', 10, 1.1, 0.45);
    } else if (ev.type === EVENT.HARD_LAND && isMe) {
      audio.playSfx('hard_land');
      hud.pushPopup('HARD LANDING!', '#FF1744');
      camShake = Math.max(camShake, 0.55);
    } else if (ev.type === EVENT.ULTIMATE) {
      const rState = snap.racers.find((r) => r.slot === ev.slot);
      if (isMe) {
        audio.playSfx('ultimate');
        const roadObj = ROADS[localRacer?.road] || ROADS.wind;
        hud.pushPopup(`👑 ${roadObj.regaliaShort}!!`, roadObj.color);
        camShake = Math.max(camShake, 0.65);
      } else if (rState) {
        const wp = track.trackToWorld(rState.s, rState.x, rState.y + 1);
        vfx.emitBurst(wp, 18, '#FFD100', 12, 1.3, 0.5);
      }
    } else if (ev.type === EVENT.FANG_HIT && isMe) {
      audio.playSfx('hard_land');
      hud.pushPopup('⚠ 血牙衝擊波命中!', '#FF1744');
      camShake = Math.max(camShake, 0.75);
    } else if (ev.type === EVENT.WIND_TUNNEL && isMe) {
      audio.playSfx('wind_tunnel');
      hud.pushPopup('💨 WIND TUNNEL SHORTCUT!', '#00D4FF');
    } else if (ev.type === EVENT.FINISH && isMe) {
      hud.pushPopup('🏁 TROJAN SUMMIT GOAL!!', '#FFD100');
    }
  }

  const now = performance.now();
  for (let i = 0; i < snap.racers.length; i++) {
    const auth = snap.racers[i];
    if (auth.slot === mySlot && localRacer) {
      reconcileLocalRacer(auth);
    } else {
      let buf = remoteBuffers.get(auth.slot);
      if (!buf) {
        buf = [];
        remoteBuffers.set(auth.slot, buf);
      }
      buf.push({ t: now, state: auth });
      if (buf.length > 18) buf.shift();
    }
  }
}

function reconcileLocalRacer(auth) {
  const before = { s: localRacer.s, x: localRacer.x, y: localRacer.y };

  // Copy authoritative state
  localRacer.s = auth.s;
  localRacer.prevS = auth.s;
  localRacer.x = auth.x;
  localRacer.y = auth.y;
  localRacer.vs = auth.vs;
  localRacer.vx = auth.vx;
  localRacer.vy = auth.vy;
  localRacer.energy = auth.energy;
  localRacer.gauge = auth.gauge;
  localRacer.flags = auth.flags;
  localRacer.trickType = auth.trickType;
  localRacer.trickTimer = auth.trickTimer;
  localRacer.combo = auth.combo;
  localRacer.trickScore = auth.trickScore;
  localRacer.rank = auth.rank;
  localRacer.finishMs = auth.finishMs;

  // Keep contact ids aligned if server says we are currently wall-riding or grinding
  if (auth.flags & (STATE_WALL_L | STATE_WALL_R)) {
    const side = (auth.flags & STATE_WALL_L) ? -1 : 1;
    const w = track.walls.find((wall) => wall.side === side && auth.s >= wall.sStart && auth.s <= wall.sEnd);
    localRacer.wallId = w ? w.id : -1;
    localRacer.wallSide = w ? w.side : 0;
  } else {
    localRacer.wallId = -1;
    localRacer.wallSide = 0;
  }

  if (auth.flags & STATE_GRIND) {
    const r = track.rails.find((rail) => auth.s >= rail.sStart && auth.s <= rail.sEnd);
    localRacer.railId = r ? r.id : -1;
  } else {
    localRacer.railId = -1;
  }

  // Drop acknowledged inputs and replay unacknowledged inputs locally
  pendingInputs = pendingInputs.filter((item) => item.seq > auth.ackSeq || auth.ackSeq - item.seq > 30000);
  if (localWorld) {
    localWorld.events = [];
    for (let i = 0; i < pendingInputs.length; i++) {
      const inp = pendingInputs[i];
      stepRacer(localRacer, inp.inputMask, inp.prevInputMask, FIXED_DT, track, localWorld, inp.analog);
    }
  }

  // Smooth exponential correction offset to prevent jarring snaps
  const ds = before.s - localRacer.s;
  const dx = before.x - localRacer.x;
  const dy = before.y - localRacer.y;
  if (Math.abs(ds) < 12 && Math.abs(dx) < 6 && Math.abs(dy) < 6) {
    visualOffset.s = Math.max(-4, Math.min(4, visualOffset.s + ds));
    visualOffset.x = Math.max(-2.5, Math.min(2.5, visualOffset.x + dx));
    visualOffset.y = Math.max(-2.5, Math.min(2.5, visualOffset.y + dy));
  } else {
    visualOffset.s = 0;
    visualOffset.x = 0;
    visualOffset.y = 0;
  }
}

function sampleRemoteInterpolated(slot, renderTime) {
  const buf = remoteBuffers.get(slot);
  if (!buf || buf.length === 0) return null;
  if (buf.length === 1) return buf[0].state;

  // Find bracketing snapshots
  for (let i = buf.length - 1; i >= 1; i--) {
    const a = buf[i - 1];
    const b = buf[i];
    if (a.t <= renderTime && renderTime <= b.t) {
      const span = Math.max(1, b.t - a.t);
      const t = (renderTime - a.t) / span;
      return {
        ...b.state,
        s: a.state.s + (b.state.s - a.state.s) * t,
        x: a.state.x + (b.state.x - a.state.x) * t,
        y: a.state.y + (b.state.y - a.state.y) * t,
        vs: a.state.vs + (b.state.vs - a.state.vs) * t,
        vx: a.state.vx + (b.state.vx - a.state.vx) * t,
        vy: a.state.vy + (b.state.vy - a.state.vy) * t
      };
    }
  }

  // Slight bounded extrapolation if ahead of latest snapshot
  const latest = buf[buf.length - 1];
  const extraDt = Math.min(0.06, Math.max(0, (renderTime - latest.t) / 1000));
  return {
    ...latest.state,
    s: latest.state.s + latest.state.vs * extraDt
  };
}

// 5. Main 60fps Render & Simulation Loop
let lastAnimTime = performance.now();
const tmpFrame = {
  s: 0,
  pos: { x: 0, y: 0, z: 0 },
  T: { x: 0, y: 0, z: -1 },
  R: { x: 1, y: 0, z: 0 },
  U: { x: 0, y: 1, z: 0 },
  halfWidth: 9.6,
  bank: 0,
  zoneIndex: 0
};
const tmpQuat = new THREE.Quaternion();
const tmpWorldPos = { x: 0, y: 0, z: 0 };

function animate() {
  requestAnimationFrame(animate);

  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastAnimTime) / 1000));
  lastAnimTime = now;
  const timeSec = now / 1000;

  trackVisuals.update(dt);

  if (appMode === 'lobby') {
    // Showcase turntable camera overlooking Shinonome Rooftop Start Plaza
    lobbySkater.root.rotation.y = Math.PI + timeSec * 0.65;
    lobbySkater.updatePose({ vs: 18, vx: 0, flags: 0, trickTimer: 0, isLobby: true }, timeSec);
    const p = lobbySkater.root.position;
    camera.up.set(0, 1, 0);
    camera.fov += (52 - camera.fov) * 0.1;
    camera.updateProjectionMatrix();
    camera.position.set(p.x - 0.4, p.y + 1.5, p.z + 4.6);
    camera.lookAt(p.x - 0.5, p.y + 1.2, p.z);
    vfx.update(dt, 0, false);
    renderer.render(scene, camera);
    return;
  }

  // In-Race Fixed 60Hz Local Prediction
  if (appMode === 'race' && racePhase === PHASE.RACING && localRacer && localWorld) {
    physAccum += dt;
    while (physAccum >= FIXED_DT) {
      localTick += 1;
      raceTimeMs += FIXED_DT * 1000;
      localWorld.tick = localTick;
      localWorld.raceTimeMs = raceTimeMs;
      localWorld.events = [];

      mobileFwdTimer = Math.max(0, mobileFwdTimer - FIXED_DT);
      mobileSteerTimer = Math.max(0, mobileSteerTimer - FIXED_DT);
      mobileJumpTimer = Math.max(0, mobileJumpTimer - FIXED_DT);
      mobileTrickTimer = Math.max(0, mobileTrickTimer - FIXED_DT);
      mobileUltTimer = Math.max(0, mobileUltTimer - FIXED_DT);
      if (mobileFwdTimer <= 0) mobileThrottle = 1.0;
      if (mobileSteerTimer <= 0) mobileSteerAxis = 0;

      if (boostToggled && localRacer.energy <= 1) {
        boostToggled = false;
      }

      const { inputMask, steerAxis, throttle } = readPlayerInput();
      const analog = { steerAxis, throttle };
      stepRacer(localRacer, inputMask, prevInputMask, FIXED_DT, track, localWorld, analog);
      const seq = network.sendInput(inputMask, localTick, steerAxis, throttle);
      if (seq > 0) {
        pendingInputs.push({ seq, inputMask, prevInputMask, analog });
        if (pendingInputs.length > 90) pendingInputs.shift();
      }
      prevInputMask = inputMask;
      physAccum -= FIXED_DT;

      // Local immediate audio & spark cues
      const jumpedNow = (localRacer.flags & STATE_AIR) && !(prevLocalFlags & STATE_AIR) && localRacer.vy > 8;
      if (jumpedNow) audio.playSfx('jump');
      if (localRacer.trickTimer > 0 && prevLocalTrickTimer <= 0) audio.playSfx('trick');
      prevLocalFlags = localRacer.flags;
      prevLocalTrickTimer = localRacer.trickTimer;
    }
  }

  if (appMode === 'race') {
    hud.setGestureFeedback({
      leftPump: mobileFwdTimer > 0 || keysDown.has('KeyW') || keysDown.has('ArrowUp'),
      rightUp: mobileJumpTimer > 0 || keysDown.has('Space'),
      rightLeft: (mobileSteerTimer > 0 && mobileSteerAxis < -0.15) || keysDown.has('KeyA') || keysDown.has('ArrowLeft'),
      rightRight: (mobileSteerTimer > 0 && mobileSteerAxis > 0.15) || keysDown.has('KeyD') || keysDown.has('ArrowRight')
    });
  }

  // Smooth exponential decay of reconciliation offset
  const decay = Math.exp(-14 * dt);
  visualOffset.s *= decay;
  visualOffset.x *= decay;
  visualOffset.y *= decay;

  // Position & animate all racers
  const renderTime = now - 75;
  const allDisplayStates = [];

  for (const [slot, sk] of racerMeshes.entries()) {
    let st = null;
    if (slot === mySlot && localRacer) {
      st = {
        ...localRacer,
        s: localRacer.s + visualOffset.s,
        x: localRacer.x + visualOffset.x,
        y: localRacer.y + visualOffset.y
      };
    } else {
      st = sampleRemoteInterpolated(slot, renderTime);
      if (!st) {
        st = latestSnapRacers.find((r) => r.slot === slot);
      }
    }
    if (!st) continue;
    allDisplayStates.push(st);

    const frame = track.sampleTrack(st.s, tmpFrame);
    track.trackToWorld(st.s, st.x, st.y, tmpWorldPos);
    sk.root.position.set(tmpWorldPos.x, tmpWorldPos.y, tmpWorldPos.z);
    sk.root.quaternion.copy(buildBasisQuaternion(frame, tmpQuat));
    sk.updatePose(st, timeSec);

    const trailActive =
      st.vs > 36 || (st.flags & (STATE_BOOST | STATE_ULT | STATE_GRIND | STATE_WALL_L | STATE_WALL_R)) !== 0;
    sk.updateTrail(tmpWorldPos, frame.R, trailActive);

    // Emit grind / wall-ride / boost sparks
    if ((st.flags & STATE_GRIND) && Math.random() < 0.6) {
      vfx.emitBurst(tmpWorldPos, 2, '#FFD100', 7, 0.75, 0.28);
    } else if ((st.flags & (STATE_WALL_L | STATE_WALL_R)) && Math.random() < 0.45) {
      vfx.emitBurst(tmpWorldPos, 2, '#00D4FF', 6, 0.7, 0.25);
    }
  }

  // Dynamic Trick Camera following local skater
  if (localRacer) {
    const camS = localRacer.s + visualOffset.s;
    const camX = localRacer.x + visualOffset.x;
    const camY = localRacer.y + visualOffset.y;
    const f = track.sampleTrack(camS, tmpFrame);

    const speedNorm = Math.max(0, Math.min(1, (localRacer.vs - 22) / 62));
    const isBoosting = (localRacer.flags & (STATE_BOOST | STATE_ULT | STATE_FIRE)) !== 0;
    const targetFov = 64 + speedNorm * 28 + (isBoosting ? 4 : 0);
    currentFov += (targetFov - currentFov) * Math.min(1, 8 * dt);
    if (Math.abs(camera.fov - currentFov) > 0.05) {
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }

    const backDist = 8.4 + speedNorm * 1.4;
    const upDist = 3.7 + ((localRacer.flags & STATE_AIR) ? 0.45 : 0);
    const camPos = track.trackToWorld(Math.max(0, camS - backDist), camX * 0.72, camY + upDist);

    camShake = Math.max(0, camShake - dt * 1.8);
    const sx = (Math.random() - 0.5) * camShake * 0.65;
    const sy = (Math.random() - 0.5) * camShake * 0.65;

    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);

    const lookPt = track.trackToWorld(camS + 16, camX * 0.55, camY + 1.85);
    camera.up.set(f.U.x, f.U.y, f.U.z);
    camera.lookAt(lookPt.x, lookPt.y, lookPt.z);

    // Dutch roll on wall-ride, tricks, and carving
    let targetRoll = -(localRacer.vx || 0) * 0.005;
    if (localRacer.flags & STATE_WALL_L) targetRoll = 0.14;
    else if (localRacer.flags & STATE_WALL_R) targetRoll = -0.14;
    if (localRacer.trickType === TRICK_TYPE.CORKSCREW && localRacer.trickTimer > 0) targetRoll += 0.12;
    currentCamRoll += (targetRoll - currentCamRoll) * Math.min(1, 9 * dt);
    camera.rotateZ(currentCamRoll);

    audio.updateMusicIntensity(speedNorm, (localRacer.flags & STATE_FIRE) !== 0);
    vfx.update(dt, speedNorm, isBoosting, localRacer);

    if (appMode === 'race') {
      hud.updateRaceHud(localRacer, allDisplayStates.length ? allDisplayStates : latestSnapRacers, raceTimeMs, track);
    }
  } else {
    vfx.update(dt, 0, false);
  }

  renderer.render(scene, camera);
}

network.connect();
animate();
