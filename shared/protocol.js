export const MSG_INPUT = 1;
export const MSG_SNAPSHOT = 2;

const INPUT_BYTES = 11;
const SNAP_HEADER_BYTES = 15;
const RACER_STRIDE = 34;

export function encodeInput(seq, inputMask, clientTick, steerAxis = 0, throttle = 1.0) {
  const buf = new ArrayBuffer(INPUT_BYTES);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_INPUT);
  dv.setUint16(1, seq & 0xffff, true);
  dv.setUint16(3, inputMask & 0xffff, true);
  dv.setUint32(5, clientTick >>> 0, true);
  dv.setInt8(9, Math.max(-127, Math.min(127, Math.round(steerAxis * 127))));
  dv.setUint8(10, Math.max(0, Math.min(255, Math.round(throttle * 128))));
  return buf;
}

export function decodeInput(buf) {
  const view = buf instanceof ArrayBuffer ? new DataView(buf) : new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (view.byteLength < INPUT_BYTES || view.getUint8(0) !== MSG_INPUT) return null;
  return {
    type: MSG_INPUT,
    seq: view.getUint16(1, true),
    inputMask: view.getUint16(3, true),
    clientTick: view.getUint32(5, true),
    steerAxis: view.getInt8(9) / 127,
    throttle: view.getUint8(10) / 128
  };
}

function clampI16(v) {
  return Math.max(-32768, Math.min(32767, Math.round(v)));
}

export function encodeSnapshot(snap) {
  const racers = snap.racers || [];
  const events = snap.events || [];
  const eventCount = Math.min(255, events.length);
  const totalBytes = SNAP_HEADER_BYTES + racers.length * RACER_STRIDE + 1 + eventCount * 4;
  const buf = new ArrayBuffer(totalBytes);
  const dv = new DataView(buf);

  dv.setUint8(0, MSG_SNAPSHOT);
  dv.setUint32(1, snap.tick >>> 0, true);
  dv.setUint32(5, Math.max(0, Math.round(snap.raceTimeMs || 0)) >>> 0, true);
  dv.setUint8(9, snap.phase & 0xff);
  dv.setUint32(10, (snap.brokenGlassMask || 0) >>> 0, true);
  dv.setUint8(14, racers.length & 0xff);

  let off = SNAP_HEADER_BYTES;
  for (let i = 0; i < racers.length; i++) {
    const r = racers[i];
    dv.setUint8(off + 0, r.slot & 0xff);
    dv.setUint16(off + 1, (r.ackSeq || 0) & 0xffff, true);
    dv.setFloat32(off + 3, r.s, true);
    dv.setFloat32(off + 7, r.x, true);
    dv.setFloat32(off + 11, r.y, true);
    dv.setInt16(off + 15, clampI16(r.vs * 20), true);
    dv.setInt16(off + 17, clampI16(r.vx * 20), true);
    dv.setInt16(off + 19, clampI16(r.vy * 20), true);
    dv.setUint8(off + 21, Math.max(0, Math.min(100, Math.round(r.energy))));
    dv.setUint8(off + 22, Math.max(0, Math.min(100, Math.round(r.gauge))));
    dv.setUint16(off + 23, r.flags & 0xffff, true);

    const trickType = (r.trickType || 0) & 0x07;
    const timerQuant = Math.max(0, Math.min(31, Math.round((r.trickTimer || 0) * 30))) & 0x1f;
    dv.setUint8(off + 25, (trickType << 5) | timerQuant);
    dv.setUint8(off + 26, Math.max(0, Math.min(255, r.combo || 0)));
    dv.setUint16(off + 27, Math.max(0, Math.min(65535, Math.round(r.trickScore || 0))), true);
    dv.setUint8(off + 29, Math.max(1, Math.min(8, r.rank || 1)));
    dv.setUint32(off + 30, Math.max(0, Math.round(r.finishMs || 0)) >>> 0, true);
    off += RACER_STRIDE;
  }

  dv.setUint8(off, eventCount);
  off += 1;
  for (let i = 0; i < eventCount; i++) {
    const ev = events[i];
    dv.setUint8(off + 0, ev.type & 0xff);
    dv.setUint8(off + 1, ev.slot & 0xff);
    dv.setUint16(off + 2, (ev.data || 0) & 0xffff, true);
    off += 4;
  }

  return buf;
}

export function decodeSnapshot(buf) {
  const view = buf instanceof ArrayBuffer ? new DataView(buf) : new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (view.byteLength < SNAP_HEADER_BYTES + 1 || view.getUint8(0) !== MSG_SNAPSHOT) return null;

  const tick = view.getUint32(1, true);
  const raceTimeMs = view.getUint32(5, true);
  const phase = view.getUint8(9);
  const brokenGlassMask = view.getUint32(10, true);
  const racerCount = view.getUint8(14);

  const expectedMin = SNAP_HEADER_BYTES + racerCount * RACER_STRIDE + 1;
  if (view.byteLength < expectedMin) return null;

  const racers = new Array(racerCount);
  let off = SNAP_HEADER_BYTES;
  for (let i = 0; i < racerCount; i++) {
    const trickByte = view.getUint8(off + 25);
    racers[i] = {
      slot: view.getUint8(off + 0),
      ackSeq: view.getUint16(off + 1, true),
      s: view.getFloat32(off + 3, true),
      x: view.getFloat32(off + 7, true),
      y: view.getFloat32(off + 11, true),
      vs: view.getInt16(off + 15, true) / 20,
      vx: view.getInt16(off + 17, true) / 20,
      vy: view.getInt16(off + 19, true) / 20,
      energy: view.getUint8(off + 21),
      gauge: view.getUint8(off + 22),
      flags: view.getUint16(off + 23, true),
      trickType: (trickByte >> 5) & 0x07,
      trickTimer: (trickByte & 0x1f) / 30,
      combo: view.getUint8(off + 26),
      trickScore: view.getUint16(off + 27, true),
      rank: view.getUint8(off + 29),
      finishMs: view.getUint32(off + 30, true)
    };
    off += RACER_STRIDE;
  }

  const eventCount = view.getUint8(off);
  off += 1;
  const events = [];
  for (let i = 0; i < eventCount && off + 4 <= view.byteLength; i++) {
    events.push({
      type: view.getUint8(off + 0),
      slot: view.getUint8(off + 1),
      data: view.getUint16(off + 2, true)
    });
    off += 4;
  }

  return {
    type: MSG_SNAPSHOT,
    tick,
    raceTimeMs,
    phase,
    brokenGlassMask,
    racers,
    events
  };
}
