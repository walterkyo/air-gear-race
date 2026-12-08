import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {
  EVENT,
  FIRE_ZONE_S,
  FIXED_DT,
  INPUT_BOOST,
  INPUT_FWD,
  INPUT_JUMP,
  INPUT_RIGHT,
  INPUT_TRICK1,
  INPUT_TRICK2,
  INPUT_ULT,
  PHASE,
  STATE_AIR,
  STATE_FINISHED,
  STATE_FIRE,
  STATE_GLIDE,
  STATE_GRIND,
  STATE_SLIPSTREAM,
  STATE_STAGGER,
  STATE_TURBULENCE,
  STATE_WALL_R,
  TRACK_LENGTH
} from '../shared/constants.js';
import { createTrack } from '../shared/track.js';
import { createRacerState, stepRacer } from '../shared/physics.js';
import { decodeInput, decodeSnapshot, encodeInput, encodeSnapshot, MSG_SNAPSHOT } from '../shared/protocol.js';
import { createAppServer } from '../server/index.js';
import { resolveWsUrl } from '../src/network.js';

function makeWorld(racers) {
  return {
    racers,
    wakes: [],
    brokenGlassMask: 0,
    raceTimeMs: 0,
    tick: 0,
    events: []
  };
}

function stepN(racer, ticks, maskFn, track, world) {
  let prevMask = 0;
  for (let i = 0; i < ticks; i++) {
    world.tick += 1;
    world.raceTimeMs += FIXED_DT * 1000;
    world.events = [];
    const mask = typeof maskFn === 'function' ? maskFn(i, racer) : maskFn;
    stepRacer(racer, mask, prevMask, FIXED_DT, track, world);
    prevMask = mask;
  }
}

test('Track spline integrity: 1401 frames, right-handed basis det=+1, 3D X/Y/Z span, valid features', () => {
  const track = createTrack();
  assert.equal(track.frames.length, 1401);

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minTz = Infinity, maxTz = -Infinity;

  for (let i = 0; i < track.frames.length; i++) {
    const f = track.frames[i];
    for (const v of [f.pos, f.T, f.R, f.U]) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `Non-finite at frame ${i}`);
    }
    minX = Math.min(minX, f.pos.x);
    maxX = Math.max(maxX, f.pos.x);
    minY = Math.min(minY, f.pos.y);
    maxY = Math.max(maxY, f.pos.y);
    minTz = Math.min(minTz, f.T.z);
    maxTz = Math.max(maxTz, f.T.z);

    const crossRU = {
      x: f.R.y * f.U.z - f.R.z * f.U.y,
      y: f.R.z * f.U.x - f.R.x * f.U.z,
      z: f.R.x * f.U.y - f.R.y * f.U.x
    };
    const dotNegT = crossRU.x * -f.T.x + crossRU.y * -f.T.y + crossRU.z * -f.T.z;
    assert.ok(dotNegT > 0.999, `Right-handed basis failed at frame ${i}: dot=${dotNegT}`);
    assert.ok(Math.abs(f.T.y) <= 0.68, `Slope too steep at frame ${i}: T.y=${f.T.y}`);
  }

  assert.ok(maxX - minX > 350, `Expected wide 3D X span > 350m, got ${maxX - minX}`);
  assert.ok(maxY - minY > 140, `Expected dramatic 3D Y elevation span > 140m, got ${maxY - minY}`);
  assert.ok(minTz < -0.5 && maxTz > 0.5, `Expected 360-degree helix T.z reversal, got [${minTz}, ${maxTz}]`);

  for (const w of track.walls) assert.ok(w.sStart >= 0 && w.sEnd <= TRACK_LENGTH);
  for (const r of track.rails) assert.ok(r.sStart >= 0 && r.sEnd <= TRACK_LENGTH);
  for (const rm of track.ramps) assert.ok(rm.sStart >= 0 && rm.sEnd <= TRACK_LENGTH);
  for (const g of track.glassWalls) assert.ok(g.s >= 0 && g.s <= TRACK_LENGTH && g.id < 8);
  for (const wt of track.windTunnels) assert.ok(wt.sStart >= 0 && wt.sEnd <= TRACK_LENGTH);
});

test('Physics: acceleration, wall-ride + wall-jump, rail grind + cooldown', () => {
  const track = createTrack();

  // Acceleration + boost
  const r1 = createRacerState(0, { road: 'flame', spec: 'speed' });
  const w1 = makeWorld([r1]);
  stepN(r1, 90, INPUT_FWD | INPUT_BOOST, track, w1);
  assert.ok(r1.vs > 55, `Expected high speed after boost, got ${r1.vs}`);
  assert.ok(r1.energy < 85, 'Expected energy drain on boost');

  // Wall-ride & wall-jump on Wall 0 (s: 160..235, side: +1)
  const r2 = createRacerState(1, { road: 'fang', spec: 'balanced' });
  r2.s = 165;
  r2.vs = 42;
  r2.x = track.sampleTrack(165).halfWidth - 0.7;
  r2.y = 0.6;
  const w2 = makeWorld([r2]);
  stepN(r2, 20, INPUT_FWD | INPUT_RIGHT, track, w2);
  assert.ok((r2.flags & STATE_WALL_R) !== 0, 'Expected skater to latch onto right wall');
  const wallY = r2.y;
  stepN(r2, 2, (i) => (i === 0 ? INPUT_FWD | INPUT_JUMP : INPUT_FWD), track, w2);
  assert.equal(r2.wallId, -1, 'Expected wall-jump to detach');
  assert.ok(r2.vy > 10 && r2.vx < -5 && r2.y >= wallY, 'Expected wall-jump inward/upward impulse');

  // Rail grind & hop cooldown on Rail 0 (s: 135..215, x: 0..3.5, y: 2.8..3.0)
  const r3 = createRacerState(2, { road: 'wind', spec: 'trick' });
  r3.s = 145;
  r3.vs = 44;
  r3.x = 0.5;
  r3.y = 3.1;
  r3.vy = -1.0;
  const w3 = makeWorld([r3]);
  stepN(r3, 15, INPUT_FWD, track, w3);
  assert.ok((r3.flags & STATE_GRIND) !== 0, 'Expected skater to snap to rail');
  stepN(r3, 2, (i) => (i === 0 ? INPUT_FWD | INPUT_JUMP : INPUT_FWD), track, w3);
  assert.equal(r3.railId, -1, 'Expected rail-hop to release rail');
  assert.ok(r3.railCooldown > 0.15, 'Expected railCooldown active after rail-hop');
});

test('Physics: aerial trick, Perfect Landing vs Hard Landing, glass break, wind tunnel, slipstream & wakes', () => {
  const track = createTrack();

  // Perfect Landing test
  const rPerf = createRacerState(0, { road: 'water', spec: 'trick' });
  rPerf.s = 50;
  rPerf.vs = 45;
  rPerf.y = 6.5;
  rPerf.vy = -2.0;
  rPerf.airPeakY = 6.5;
  const wPerf = makeWorld([rPerf]);
  let sawPerfect = false;
  for (let i = 0; i < 60; i++) {
    wPerf.tick++;
    wPerf.raceTimeMs += FIXED_DT * 1000;
    wPerf.events = [];
    const wantLand = rPerf.y <= 3.5 && rPerf.vy < -2 && rPerf.landBuffer <= 0;
    const mask = INPUT_FWD | (wantLand ? INPUT_JUMP : 0);
    stepRacer(rPerf, mask, INPUT_FWD, FIXED_DT, track, wPerf);
    if (wPerf.events.some((e) => e.type === EVENT.PERFECT_LAND)) sawPerfect = true;
  }
  assert.ok(sawPerfect, 'Expected EVENT_PERFECT_LAND');

  // Hard Landing test (still mid-trick on impact from high drop)
  const rHard = createRacerState(1, { road: 'speed' in {} ? 'wind' : 'wind', spec: 'speed' });
  rHard.s = 50;
  rHard.vs = 45;
  rHard.y = 6.2;
  rHard.vy = -8.0;
  rHard.airPeakY = 6.2;
  const wHard = makeWorld([rHard]);
  let sawHard = false;
  let prev = 0;
  for (let i = 0; i < 45; i++) {
    wHard.tick++;
    wHard.raceTimeMs += FIXED_DT * 1000;
    wHard.events = [];
    const mask = INPUT_FWD | (rHard.y < 3.2 && rHard.trickTimer <= 0 ? INPUT_TRICK2 : 0);
    stepRacer(rHard, mask, prev, FIXED_DT, track, wHard);
    prev = mask;
    if (wHard.events.some((e) => e.type === EVENT.HARD_LAND)) sawHard = true;
  }
  assert.ok(sawHard, 'Expected EVENT_HARD_LAND when landing mid-corkscrew');

  // Destructible glass wall break (Glass 0 at s=315)
  const rGlass = createRacerState(0, { road: 'fang', spec: 'speed' });
  rGlass.s = 313;
  rGlass.prevS = 313;
  rGlass.vs = 55;
  rGlass.x = 0;
  rGlass.y = 1.0;
  const wGlass = makeWorld([rGlass]);
  stepN(rGlass, 6, INPUT_FWD | INPUT_BOOST, track, wGlass);
  assert.ok((wGlass.brokenGlassMask & 1) !== 0, 'Expected Glass 0 bit to be set');

  // Wind Tunnel launch (Tunnel 0: s 360..415, x: 5.5, y: 4.2)
  const rWT = createRacerState(0, { road: 'wind', spec: 'balanced' });
  rWT.s = 365;
  rWT.x = 5.5;
  rWT.y = 4.2;
  rWT.vs = 35;
  const wWT = makeWorld([rWT]);
  stepN(rWT, 10, INPUT_FWD, track, wWT);
  assert.ok(rWT.vs > 65, `Expected wind tunnel boost, got ${rWT.vs}`);

  // Slipstream + Wake turbulence
  const leader = createRacerState(0, { road: 'flame', spec: 'speed' });
  leader.s = 120;
  leader.x = 0;
  leader.y = 0;
  leader.vs = 50;
  const drafter = createRacerState(1, { road: 'wind', spec: 'balanced' });
  drafter.s = 104; // 16m behind leader
  drafter.x = 0.5;
  drafter.y = 0;
  drafter.vs = 40;
  const wDraft = makeWorld([leader, drafter]);
  wDraft.wakes.push({ owner: 0, s: 104.2, x: 0.5, y: 0, radius: 2.5, ttl: 1.5, kind: 'flame' });
  stepRacer(drafter, INPUT_FWD, INPUT_FWD, FIXED_DT, track, wDraft);
  assert.ok((drafter.flags & STATE_SLIPSTREAM) !== 0, 'Expected slipstream flag behind leader');
  assert.ok((drafter.flags & STATE_TURBULENCE) !== 0, 'Expected turbulence flag inside rival wake');
});

test('Physics: 4 Regalia Ultimates (including Fang shockwave), FIRE zone, and finish line', () => {
  const track = createTrack();

  // Fang shockwave hitting ahead rival
  const fang = createRacerState(0, { road: 'fang', spec: 'speed' });
  fang.s = 100;
  fang.x = 0;
  fang.y = 0;
  fang.gauge = 100;
  const aheadRival = createRacerState(1, { road: 'wind', spec: 'balanced' });
  aheadRival.s = 124; // 24m ahead within 45m cone
  aheadRival.x = 1.0;
  aheadRival.y = 0;
  aheadRival.vs = 50;
  const wUlt = makeWorld([fang, aheadRival]);
  stepRacer(fang, INPUT_FWD | INPUT_ULT, INPUT_FWD, FIXED_DT, track, wUlt);
  assert.ok(aheadRival.staggerTimer > 0.5, 'Expected Fang shockwave to stagger ahead rival');
  assert.ok(wUlt.events.some((e) => e.type === EVENT.FANG_HIT && e.slot === 1));

  // Wind glide
  const wind = createRacerState(2, { road: 'wind', spec: 'trick' });
  wind.s = 100;
  wind.gauge = 100;
  const wWind = makeWorld([wind]);
  stepRacer(wind, INPUT_FWD | INPUT_ULT, INPUT_FWD, FIXED_DT, track, wWind);
  assert.ok((wind.flags & STATE_GLIDE) !== 0, 'Expected Wind Regalia glide state');

  // Water energy refill
  const water = createRacerState(3, { road: 'water', spec: 'balanced' });
  water.s = 100;
  water.energy = 10;
  water.gauge = 100;
  const wWater = makeWorld([water]);
  stepRacer(water, INPUT_FWD | INPUT_ULT, INPUT_FWD, FIXED_DT, track, wWater);
  assert.equal(water.energy, 100, 'Expected Water Regalia to refill energy to 100');

  // FIRE zone + Finish line
  const fin = createRacerState(4, { road: 'flame', spec: 'speed' });
  fin.s = FIRE_ZONE_S + 20;
  fin.vs = 60;
  const wFin = makeWorld([fin]);
  stepRacer(fin, INPUT_FWD, INPUT_FWD, FIXED_DT, track, wFin);
  assert.ok((fin.flags & STATE_FIRE) !== 0, 'Expected FIRE zone flag');

  fin.s = TRACK_LENGTH - 0.5;
  fin.prevS = TRACK_LENGTH - 0.5;
  fin.vs = 70;
  wFin.raceTimeMs = 45000;
  stepRacer(fin, INPUT_FWD, INPUT_FWD, FIXED_DT, track, wFin);
  assert.ok((fin.flags & STATE_FINISHED) !== 0, 'Expected finished flag at TRACK_LENGTH');
  assert.ok(fin.finishMs > 44900 && fin.finishMs <= 45000, `Unexpected finishMs=${fin.finishMs}`);
});

test('Binary protocol round-trip for 8 racers (< 320 bytes)', () => {
  const inpBuf = encodeInput(42, INPUT_FWD | INPUT_JUMP | INPUT_TRICK1, 9001);
  const inpDec = decodeInput(inpBuf);
  assert.equal(inpDec.seq, 42);
  assert.equal(inpDec.inputMask, INPUT_FWD | INPUT_JUMP | INPUT_TRICK1);
  assert.equal(inpDec.clientTick, 9001);

  const racers = [];
  for (let i = 0; i < 8; i++) {
    const r = createRacerState(i, { road: 'wind', spec: 'balanced' });
    r.s = 400 + i * 25.5;
    r.x = -3 + i * 0.8;
    r.y = i * 0.4;
    r.vs = 48.5;
    r.energy = 72;
    r.gauge = 95;
    r.combo = i + 1;
    r.trickScore = 350 * i;
    r.rank = 8 - i;
    r.ackSeq = 100 + i;
    racers.push(r);
  }

  const snapBuf = encodeSnapshot({
    tick: 1234,
    raceTimeMs: 20550,
    phase: PHASE.RACING,
    brokenGlassMask: 0b00010101,
    racers,
    events: [{ type: EVENT.GLASS_BREAK, slot: 2, data: 0 }]
  });

  assert.ok(snapBuf.byteLength < 320, `Snapshot exceeded 320 bytes: ${snapBuf.byteLength}`);
  const dec = decodeSnapshot(snapBuf);
  assert.equal(dec.tick, 1234);
  assert.equal(dec.raceTimeMs, 20550);
  assert.equal(dec.brokenGlassMask, 0b00010101);
  assert.equal(dec.racers.length, 8);
  assert.equal(dec.events.length, 1);
  assert.ok(Math.abs(dec.racers[3].s - racers[3].s) < 0.01);
  assert.ok(Math.abs(dec.racers[3].vs - racers[3].vs) < 0.1);
  assert.equal(dec.racers[3].rank, racers[3].rank);
});

test('Live 8-client WebSocket multiplayer room integration test', async () => {
  const { server, closeAll } = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const clients = [];
  const snapshotsByClient = new Array(8).fill(null);

  function connectClient(idx) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      ws.binaryType = 'arraybuffer';
      ws.on('error', reject);
      ws.on('open', () => resolve(ws));
      ws.on('message', (data, isBinary) => {
        if (isBinary) {
          const view = new Uint8Array(data);
          if (view[0] === MSG_SNAPSHOT) {
            snapshotsByClient[idx] = decodeSnapshot(data);
          }
        }
      });
    });
  }

  try {
    for (let i = 0; i < 8; i++) {
      clients.push(await connectClient(i));
    }

    // Host creates 8-player human-only room
    const roomCode = await new Promise((resolve) => {
      clients[0].on('message', (data, isBinary) => {
        if (isBinary) return;
        const msg = JSON.parse(data.toString());
        if (msg.type === 'joined_room') resolve(msg.code);
      });
      clients[0].send(
        JSON.stringify({
          type: 'create_room',
          name: 'HOST-IKKI',
          road: 'wind',
          spec: 'balanced',
          targetRacers: 8,
          fillBots: false
        })
      );
    });

    // Clients 1..7 join the room
    await Promise.all(
      clients.slice(1).map(
        (ws, idx) =>
          new Promise((resolve) => {
            ws.on('message', (data, isBinary) => {
              if (isBinary) return;
              const msg = JSON.parse(data.toString());
              if (msg.type === 'joined_room') resolve(msg.slot);
            });
            ws.send(
              JSON.stringify({
                type: 'join_room',
                code: roomCode,
                name: `RIDER-${idx + 2}`,
                road: ['flame', 'fang', 'water', 'wind'][idx % 4],
                spec: 'balanced'
              })
            );
          })
      )
    );

    // Host starts race & wait for race_go
    await new Promise((resolve) => {
      clients[0].on('message', (data, isBinary) => {
        if (isBinary) return;
        const msg = JSON.parse(data.toString());
        if (msg.type === 'race_go') resolve();
      });
      clients[0].send(JSON.stringify({ type: 'start_race' }));
    });

    // Send binary inputs from all 8 clients for ~850ms
    for (let step = 1; step <= 17; step++) {
      for (let i = 0; i < 8; i++) {
        clients[i].send(encodeInput(step, INPUT_FWD | (i % 2 === 0 ? INPUT_BOOST : 0), step));
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    // Verify all 8 clients received synchronized snapshots with advancing s and ranks 1..8
    for (let i = 0; i < 8; i++) {
      const snap = snapshotsByClient[i];
      assert.ok(snap, `Client ${i} did not receive snapshot`);
      assert.equal(snap.racers.length, 8);
      assert.ok(snap.racers.every((r) => r.s > 16), `Expected advancing s for all racers on client ${i}`);
      const ranks = snap.racers.map((r) => r.rank).sort((a, b) => a - b);
      assert.deepEqual(ranks, [1, 2, 3, 4, 5, 6, 7, 8]);
    }
  } finally {
    for (const ws of clients) ws.close();
    closeAll();
  }
});

test('resolveWsUrl normalizes Fly.io/Vercel URLs and supports same-origin/Vercel fallback', () => {
  assert.equal(resolveWsUrl('https://air-gear-race-ws.fly.dev/', null), 'wss://air-gear-race-ws.fly.dev/ws');
  assert.equal(resolveWsUrl('wss://air-gear-race-ws.fly.dev/ws/', null), 'wss://air-gear-race-ws.fly.dev/ws');
  assert.equal(resolveWsUrl('http://localhost:8080', null), 'ws://localhost:8080/ws');
  assert.equal(resolveWsUrl('air-gear-race-ws.fly.dev', null), 'wss://air-gear-race-ws.fly.dev/ws');
  assert.equal(
    resolveWsUrl('', { protocol: 'https:', host: 'air-gear-race-cpypb31tq-walterkyo1.vercel.app' }),
    'wss://air-gear-race-ws.fly.dev/ws'
  );
  assert.equal(
    resolveWsUrl('', { protocol: 'https:', host: 'play.custom-domain.com' }),
    'wss://play.custom-domain.com/ws'
  );
  assert.equal(
    resolveWsUrl('', { protocol: 'http:', host: 'localhost:3000' }),
    'ws://localhost:3000/ws'
  );
});

test('Server CORS, region health, backend-only root, and ALLOWED_ORIGINS enforcement', async () => {
  const { server, closeAll } = createAppServer({
    distDir: '/tmp/nonexistent-air-gear-dist',
    allowedOrigins: 'https://my-airgear.vercel.app'
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Health endpoint reflects CORS & region
    const healthRes = await fetch(`${base}/api/health`, {
      headers: { Origin: 'https://my-airgear.vercel.app' }
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('access-control-allow-origin'), 'https://my-airgear.vercel.app');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(typeof healthJson.region, 'string');

    // 2. OPTIONS preflight on /api/rooms returns 204
    const preflightRes = await fetch(`${base}/api/rooms`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://my-airgear.vercel.app' }
    });
    assert.equal(preflightRes.status, 204);
    assert.equal(preflightRes.headers.get('access-control-allow-origin'), 'https://my-airgear.vercel.app');

    // 3. Backend-only container root GET / returns JSON metadata instead of 404
    const rootRes = await fetch(`${base}/`);
    assert.equal(rootRes.status, 200);
    const rootJson = await rootRes.json();
    assert.equal(rootJson.service, 'air-gear-ws');

    // 4. WebSocket rejects disallowed Origin and accepts allowed Origin
    await assert.rejects(
      () =>
        new Promise((resolve, reject) => {
          const badWs = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
            headers: { Origin: 'https://evil.example.com' }
          });
          badWs.on('open', () => {
            badWs.close();
            resolve();
          });
          badWs.on('error', reject);
        })
    );

    await new Promise((resolve, reject) => {
      const goodWs = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
        headers: { Origin: 'https://my-airgear.vercel.app' }
      });
      goodWs.on('open', () => {
        goodWs.close();
        resolve();
      });
      goodWs.on('error', reject);
    });
  } finally {
    closeAll();
  }
});

test('Analog gyro steering, swipe throttle scaling, and merged Trick Energy+Gauge gain', () => {
  const track = createTrack();

  // Binary analog input round-trip
  const buf = encodeInput(7, INPUT_FWD, 123, -0.65, 1.5);
  const dec = decodeInput(buf);
  assert.ok(Math.abs(dec.steerAxis - -0.65) < 0.02);
  assert.ok(Math.abs(dec.throttle - 1.5) < 0.02);

  // Larger gyro tilt yields faster lateral movement
  const rSmall = createRacerState(0, { road: 'wind', spec: 'balanced' });
  const rLarge = createRacerState(1, { road: 'wind', spec: 'balanced' });
  stepRacer(rSmall, INPUT_FWD, 0, FIXED_DT, track, makeWorld([rSmall]), { steerAxis: 0.25, throttle: 1.0 });
  stepRacer(rLarge, INPUT_FWD, 0, FIXED_DT, track, makeWorld([rLarge]), { steerAxis: 0.9, throttle: 1.0 });
  assert.ok(rLarge.vx > rSmall.vx * 2, `Expected larger gyro tilt to steer faster: ${rLarge.vx} vs ${rSmall.vx}`);

  // Faster swipe throttle yields stronger forward acceleration
  const rSlow = createRacerState(0, { road: 'wind', spec: 'balanced' });
  const rFast = createRacerState(1, { road: 'wind', spec: 'balanced' });
  stepRacer(rSlow, INPUT_FWD, 0, FIXED_DT, track, makeWorld([rSlow]), { steerAxis: 0, throttle: 0.7 });
  stepRacer(rFast, INPUT_FWD, 0, FIXED_DT, track, makeWorld([rFast]), { steerAxis: 0, throttle: 1.5 });
  assert.ok(rFast.vs > rSlow.vs, `Expected higher swipe throttle to accelerate faster: ${rFast.vs} vs ${rSlow.vs}`);

  // Merged Trick in mid-air gains both Drive Energy and Trick Gauge
  const rTrick = createRacerState(0, { road: 'wind', spec: 'balanced' });
  rTrick.y = 4.0;
  rTrick.vy = 2.0;
  rTrick.energy = 40;
  rTrick.gauge = 10;
  stepRacer(rTrick, INPUT_FWD | INPUT_TRICK1, INPUT_FWD, FIXED_DT, track, makeWorld([rTrick]));
  assert.ok(rTrick.energy > 40, `Expected merged Trick to gain energy, got ${rTrick.energy}`);
  assert.ok(rTrick.gauge > 10, `Expected merged Trick to gain gauge, got ${rTrick.gauge}`);
});

test('Seeded random map generation, vertical skyscraper climb, and jump-required elevated decks', () => {
  const trackA = createTrack(101);
  const trackB = createTrack(20202);

  // Distinct seeds generate distinct splines and randomized 10-theme zone lineups
  assert.equal(trackA.frames.length, 1401);
  assert.equal(trackB.frames.length, 1401);
  assert.notEqual(trackA.mapName, trackB.mapName);
  assert.ok(
    Math.abs(trackA.frames[350].pos.x - trackB.frames[350].pos.x) > 5 ||
      Math.abs(trackA.frames[350].pos.y - trackB.frames[350].pos.y) > 2,
    'Expected distinct 3D geometry across different map seeds'
  );

  // Right-handed basis det=+1 preserved across randomized track
  for (let i = 0; i < trackB.frames.length; i += 25) {
    const f = trackB.frames[i];
    const dot =
      (f.R.y * f.U.z - f.R.z * f.U.y) * -f.T.x +
      (f.R.z * f.U.x - f.R.x * f.U.z) * -f.T.y +
      (f.R.x * f.U.y - f.R.y * f.U.x) * -f.T.z;
    assert.ok(dot > 0.999, `Right-handed basis failed at frame ${i}`);
  }

  // Vertical skyscraper wall-climb propels rider onto connected +12m skybridge
  const climbWall = trackA.walls.find((w) => w.isVerticalClimb);
  assert.ok(climbWall, 'Expected a vertical skyscraper climb wall');
  const climber = createRacerState(0, { road: 'fang', spec: 'balanced' });
  climber.s = climbWall.sStart + 2;
  climber.vs = 46;
  climber.y = 0;
  const fWall = trackA.sampleTrack(climber.s);
  climber.x = climbWall.side * (fWall.halfWidth - 0.1);
  const climbMask = INPUT_FWD | (climbWall.side > 0 ? INPUT_RIGHT : 1 << 2);
  stepN(climber, 80, climbMask, trackA, makeWorld([climber]));
  assert.ok(climber.y >= 11.5, `Expected vertical climb to reach >= 11.5m skybridge, got ${climber.y}`);

  // Jump-required elevated decks support riders who jump up onto them while ground riders stay underneath at y=0
  const jumpDeck = trackA.elevatedDecks.find((d) => d.kind === 'container_deck' || d.kind === 'upper_flyover');
  assert.ok(jumpDeck, 'Expected jump/flyover elevated deck');
  const midS = (jumpDeck.sStart + jumpDeck.sEnd) * 0.5;
  const midX = (jumpDeck.xMin + jumpDeck.xMax) * 0.5;
  assert.equal(trackA.getFloorY(midS, midX, 0), 0, 'Ground rider should stay on lower level below deck');
  assert.ok(trackA.getFloorY(midS, midX, jumpDeck.height + 0.1) > 3.0, 'Upper rider should be supported on elevated deck');
});
