import {
  BOT_ROSTER,
  CHARACTERS,
  sanitizeCharId,
  FIXED_DT,
  MAX_PLAYERS,
  MIN_RACERS,
  PHASE,
  ROADS,
  SNAPSHOT_INTERVAL_TICKS,
  SPECS,
  STATE_BOT,
  STATE_FINISHED,
  TRACK_LENGTH
} from '../shared/constants.js';
import { computeBotInput } from '../shared/bot.js';
import { createRacerState, stepRacer, updateRanks } from '../shared/physics.js';
import { encodeSnapshot } from '../shared/protocol.js';
import { createTrack } from '../shared/track.js';

function randomMapSeed() {
  return (Math.floor(Math.random() * 0x7fffffff) + 1) >>> 0;
}

export class RaceRoom {
  constructor(code, onEmptyOrTrack, maybeOnEmpty) {
    this.code = code;
    this.onEmpty = typeof onEmptyOrTrack === 'function' ? onEmptyOrTrack : maybeOnEmpty;
    this.mapSeed = randomMapSeed();
    this.track = createTrack(this.mapSeed);

    this.phase = PHASE.LOBBY;
    this.targetRacers = 8;
    this.fillBots = true;
    this.hostClientId = null;

    this.humans = new Map(); // clientId -> { clientId, ws, slot, name, road, spec, ready, inputMask, prevInputMask, ackSeq }
    this.slotAssignments = new Array(MAX_PLAYERS).fill(null); // clientId or null

    this.racers = [];
    this.world = {
      racers: [],
      wakes: [],
      brokenGlassMask: 0,
      raceTimeMs: 0,
      tick: 0,
      events: []
    };

    this.countdownMs = 0;
    this.finishGraceTimer = null;
    this._loopTimer = null;
    this._lastStepMs = 0;
    this._accum = 0;
    this._pendingEvents = [];
    this._botPrevMasks = new Array(MAX_PLAYERS).fill(0);
    this._lastBroadcastSec = -1;
  }

  get humanCount() {
    return this.humans.size;
  }

  getSummary() {
    const host = this.hostClientId ? this.humans.get(this.hostClientId) : null;
    return {
      code: this.code,
      hostName: host ? host.name : 'HOST',
      humanCount: this.humans.size,
      targetRacers: this.targetRacers,
      fillBots: this.fillBots,
      phase: this.phase,
      mapSeed: this.mapSeed,
      mapName: this.track.mapName
    };
  }

  getPublicState() {
    const members = [];
    for (let s = 0; s < MAX_PLAYERS; s++) {
      const cid = this.slotAssignments[s];
      if (cid && this.humans.has(cid)) {
        const h = this.humans.get(cid);
        members.push({
          slot: s,
          isHuman: true,
          isHost: cid === this.hostClientId,
          name: h.name,
          road: h.road,
          spec: h.spec,
          char: h.char,
          ready: h.ready
        });
      }
    }
    return {
      code: this.code,
      phase: this.phase,
      targetRacers: this.targetRacers,
      fillBots: this.fillBots,
      hostSlot: this.hostClientId && this.humans.has(this.hostClientId) ? this.humans.get(this.hostClientId).slot : 0,
      countdownMs: Math.max(0, Math.round(this.countdownMs)),
      mapSeed: this.mapSeed,
      mapName: this.track.mapName,
      members
    };
  }

  addHuman(client, profile = {}) {
    if (this.phase !== PHASE.LOBBY) {
      return { ok: false, error: 'RACE_IN_PROGRESS' };
    }
    if (this.humans.size >= MAX_PLAYERS) {
      return { ok: false, error: 'ROOM_FULL' };
    }

    let slot = -1;
    for (let i = 0; i < MAX_PLAYERS; i++) {
      if (this.slotAssignments[i] === null) {
        slot = i;
        break;
      }
    }
    if (slot === -1) return { ok: false, error: 'ROOM_FULL' };

    const road = ROADS[profile.road] ? profile.road : 'wind';
    const spec = SPECS[profile.spec] ? profile.spec : 'balanced';
    const name = String(profile.name || `PLAYER ${slot + 1}`).trim().slice(0, 18) || `PLAYER ${slot + 1}`;
    const char = sanitizeCharId(profile.char, slot);

    const member = {
      clientId: client.id,
      ws: client.ws,
      slot,
      name,
      road,
      spec,
      char,
      ready: false,
      inputMask: 0,
      prevInputMask: 0,
      ackSeq: 0
    };

    this.humans.set(client.id, member);
    this.slotAssignments[slot] = client.id;
    if (!this.hostClientId) {
      this.hostClientId = client.id;
    }

    // Expand targetRacers automatically if more humans join than current target
    if (this.humans.size > this.targetRacers) {
      this.targetRacers = this.humans.size;
    }

    this.broadcastRoomState();
    return { ok: true, slot };
  }

  removeHuman(clientId) {
    const member = this.humans.get(clientId);
    if (!member) return;

    this.humans.delete(clientId);
    this.slotAssignments[member.slot] = null;

    if (this.hostClientId === clientId) {
      const next = this.humans.values().next().value;
      this.hostClientId = next ? next.clientId : null;
    }

    // If disconnected mid-race, seamlessly convert slot into AI bot so race continues cleanly
    if (this.phase === PHASE.COUNTDOWN || this.phase === PHASE.RACING) {
      const racer = this.racers.find((r) => r.slot === member.slot);
      if (racer) {
        racer.isBot = true;
        racer.flags |= STATE_BOT;
      }
    }

    if (this.humans.size === 0) {
      this.stopLoop();
      if (this.onEmpty) this.onEmpty(this.code);
      return;
    }

    this.broadcastRoomState();
  }

  updateProfile(clientId, profile = {}) {
    const member = this.humans.get(clientId);
    if (!member || this.phase !== PHASE.LOBBY) return;

    if (typeof profile.name === 'string') {
      const clean = profile.name.trim().slice(0, 18);
      if (clean) member.name = clean;
    }
    if (profile.road && ROADS[profile.road]) {
      member.road = profile.road;
    }
    if (profile.spec && SPECS[profile.spec]) {
      member.spec = profile.spec;
    }
    if (typeof profile.char === 'string' && CHARACTERS[profile.char]) {
      member.char = profile.char;
    }
    this.broadcastRoomState();
  }

  setConfig(clientId, config = {}) {
    if (clientId !== this.hostClientId || this.phase !== PHASE.LOBBY) return;

    if (typeof config.targetRacers === 'number') {
      const clamped = Math.max(Math.max(MIN_RACERS, this.humans.size), Math.min(MAX_PLAYERS, Math.round(config.targetRacers)));
      this.targetRacers = clamped;
    }
    if (typeof config.fillBots === 'boolean') {
      this.fillBots = config.fillBots;
    }
    this.broadcastRoomState();
  }

  setReady(clientId, ready) {
    const member = this.humans.get(clientId);
    if (!member || this.phase !== PHASE.LOBBY) return;
    member.ready = Boolean(ready);
    this.broadcastRoomState();
  }

  handleInput(clientId, decoded) {
    const member = this.humans.get(clientId);
    if (!member) return;
    member.inputMask = decoded.inputMask;
    member.ackSeq = decoded.seq;
    member.steerAxis = decoded.steerAxis || 0;
    member.throttle = decoded.throttle > 0 ? decoded.throttle : 1.0;
  }

  startRace(clientId) {
    if (clientId !== this.hostClientId) {
      return { ok: false, error: 'NOT_HOST' };
    }
    if (this.phase !== PHASE.LOBBY) {
      return { ok: false, error: 'ALREADY_STARTED' };
    }
    if (!this.fillBots && this.humans.size < MIN_RACERS) {
      return { ok: false, error: 'NEED_AT_LEAST_2_PLAYERS' };
    }

    // Build deterministic racer roster (all connected humans + AI bots up to targetRacers if fillBots)
    this.racers = [];
    const rosterConfigs = [];
    let botCounter = 0;

    const totalSlots = this.fillBots ? Math.max(this.humans.size, this.targetRacers) : this.humans.size;
    // Collect human members sorted by slot, then fill remaining slots up to totalSlots
    const usedSlots = new Set();
    const usedChars = new Set();
    for (let s = 0; s < MAX_PLAYERS; s++) {
      const cid = this.slotAssignments[s];
      if (cid && this.humans.has(cid)) {
        const h = this.humans.get(cid);
        h.inputMask = 0;
        h.prevInputMask = 0;
        h.ackSeq = 0;
        const racer = createRacerState(s, {
          name: h.name,
          road: h.road,
          spec: h.spec,
          isBot: false
        });
        this.racers.push(racer);
        rosterConfigs.push({ slot: s, name: h.name, road: h.road, spec: h.spec, char: h.char, isBot: false });
        usedSlots.add(s);
        usedChars.add(h.char);
      }
    }

    if (this.fillBots) {
      for (let s = 0; s < MAX_PLAYERS && this.racers.length < totalSlots; s++) {
        if (usedSlots.has(s)) continue;
        // Prefer riders nobody has picked so every racer on the grid looks distinct
        let botPreset = BOT_ROSTER.find((b) => !usedChars.has(b.char));
        if (!botPreset) botPreset = BOT_ROSTER[botCounter % BOT_ROSTER.length];
        usedChars.add(botPreset.char);
        botCounter++;
        const racer = createRacerState(s, {
          name: botPreset.name,
          road: botPreset.road,
          spec: botPreset.spec,
          isBot: true
        });
        this.racers.push(racer);
        rosterConfigs.push({ slot: s, name: botPreset.name, road: botPreset.road, spec: botPreset.spec, char: botPreset.char, isBot: true });
        usedSlots.add(s);
      }
    }

    this.racers.sort((a, b) => a.slot - b.slot);
    rosterConfigs.sort((a, b) => a.slot - b.slot);

    this.world = {
      racers: this.racers,
      wakes: [],
      brokenGlassMask: 0,
      raceTimeMs: 0,
      tick: 0,
      events: []
    };
    this._pendingEvents = [];
    this._botPrevMasks.fill(0);
    this.finishGraceTimer = null;

    this.phase = PHASE.COUNTDOWN;
    this.countdownMs = 3200;
    this._lastBroadcastSec = 4;

    this.broadcastJson({
      type: 'race_started',
      code: this.code,
      mapSeed: this.mapSeed,
      mapName: this.track.mapName,
      countdownMs: this.countdownMs,
      roster: rosterConfigs
    });

    // Broadcast initial snapshot so clients place all 8 skaters on the grid right away
    this.broadcastBinarySnapshot();
    this.startLoop();
    return { ok: true };
  }

  rerollMap(clientId) {
    if (clientId !== this.hostClientId || this.phase !== PHASE.LOBBY) return;
    this.mapSeed = randomMapSeed();
    this.track = createTrack(this.mapSeed);
    this.broadcastRoomState();
  }

  rematch(clientId) {
    if (clientId !== this.hostClientId) return;
    if (this.phase !== PHASE.FINISHED) return;
    this.stopLoop();
    this.phase = PHASE.LOBBY;
    this.countdownMs = 0;
    this.racers = [];
    this.mapSeed = randomMapSeed();
    this.track = createTrack(this.mapSeed);
    for (const h of this.humans.values()) {
      h.ready = false;
      h.inputMask = 0;
      h.prevInputMask = 0;
    }
    this.broadcastRoomState();
  }

  startLoop() {
    this.stopLoop();
    this._lastStepMs = Date.now();
    this._accum = 0;
    this._loopTimer = setInterval(() => this._onInterval(), 16);
  }

  stopLoop() {
    if (this._loopTimer) {
      clearInterval(this._loopTimer);
      this._loopTimer = null;
    }
  }

  _onInterval() {
    const now = Date.now();
    const elapsedSec = Math.min(0.05, Math.max(0, (now - this._lastStepMs) / 1000));
    this._lastStepMs = now;
    this._accum += elapsedSec;

    while (this._accum >= FIXED_DT) {
      this._stepTick(FIXED_DT);
      this._accum -= FIXED_DT;
    }
  }

  _stepTick(dt) {
    if (this.phase === PHASE.COUNTDOWN) {
      this.countdownMs -= dt * 1000;
      const secCeil = Math.ceil(this.countdownMs / 1000);
      if (secCeil !== this._lastBroadcastSec && secCeil >= 0) {
        this._lastBroadcastSec = secCeil;
        this.broadcastJson({ type: 'countdown', seconds: secCeil });
      }
      if (this.countdownMs <= 0) {
        this.countdownMs = 0;
        this.phase = PHASE.RACING;
        this.broadcastJson({ type: 'race_go' });
      }
      this.world.tick += 1;
      if (this.world.tick % SNAPSHOT_INTERVAL_TICKS === 0) {
        this.broadcastBinarySnapshot();
      }
      return;
    }

    if (this.phase !== PHASE.RACING) return;

    this.world.tick += 1;
    this.world.raceTimeMs += dt * 1000;
    this.world.events = [];

    // Age wakes
    for (let i = this.world.wakes.length - 1; i >= 0; i--) {
      this.world.wakes[i].ttl -= dt;
      if (this.world.wakes[i].ttl <= 0) {
        this.world.wakes.splice(i, 1);
      }
    }

    // Step every racer deterministically
    const raceTimeSec = this.world.raceTimeMs / 1000;
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      if (r.isBot) {
        const mask = computeBotInput(r, this.racers, this.track, raceTimeSec);
        const prevMask = this._botPrevMasks[r.slot] || 0;
        stepRacer(r, mask, prevMask, dt, this.track, this.world);
        this._botPrevMasks[r.slot] = mask;
      } else {
        const cid = this.slotAssignments[r.slot];
        const human = cid ? this.humans.get(cid) : null;
        const mask = human ? human.inputMask : 0;
        const prevMask = human ? human.prevInputMask : 0;
        if (human) r.ackSeq = human.ackSeq;
        stepRacer(
          r,
          mask,
          prevMask,
          dt,
          this.track,
          this.world,
          human ? { steerAxis: human.steerAxis || 0, throttle: human.throttle || 1.0 } : null
        );
        if (human) human.prevInputMask = mask;
      }
    }

    if (this.world.events.length > 0) {
      this._pendingEvents.push(...this.world.events);
    }

    const sorted = updateRanks(this.racers);

    // Check finish completion conditions
    let anyFinished = false;
    let allHumansFinished = true;
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const fin = (r.flags & STATE_FINISHED) !== 0;
      if (fin) anyFinished = true;
      if (!r.isBot && !fin) allHumansFinished = false;
    }

    if (anyFinished && this.finishGraceTimer === null) {
      this.finishGraceTimer = 12.0;
    }
    if (this.finishGraceTimer !== null) {
      this.finishGraceTimer -= dt;
    }

    if (this.world.tick % SNAPSHOT_INTERVAL_TICKS === 0) {
      this.broadcastBinarySnapshot();
    }

    if (anyFinished && (allHumansFinished || (this.finishGraceTimer !== null && this.finishGraceTimer <= 0))) {
      this._finishRace(sorted);
    }
  }

  _finishRace(sorted) {
    this.phase = PHASE.FINISHED;
    this.stopLoop();

    // Estimate projected time for unfinished racers cleanly
    const standings = sorted.map((r) => {
      const finished = (r.flags & STATE_FINISHED) !== 0;
      const remaining = Math.max(0, TRACK_LENGTH - r.s);
      const projectedMs = finished
        ? r.finishMs
        : Math.round(this.world.raceTimeMs + (remaining / Math.max(25, r.vs)) * 1000);
      return {
        slot: r.slot,
        rank: r.rank,
        name: r.name,
        road: r.road,
        spec: r.spec,
        isBot: r.isBot,
        finished,
        finishMs: projectedMs,
        trickScore: Math.round(r.trickScore),
        distance: Math.round(r.s)
      };
    });

    this.broadcastBinarySnapshot();
    this.broadcastJson({
      type: 'race_finished',
      standings
    });
  }

  broadcastBinarySnapshot() {
    const eventsToSend = this._pendingEvents;
    this._pendingEvents = [];
    const buf = encodeSnapshot({
      tick: this.world.tick,
      raceTimeMs: this.world.raceTimeMs,
      phase: this.phase,
      brokenGlassMask: this.world.brokenGlassMask,
      racers: this.racers,
      events: eventsToSend
    });

    for (const h of this.humans.values()) {
      if (h.ws && h.ws.readyState === 1) {
        h.ws.send(buf);
      }
    }
  }

  broadcastRoomState() {
    this.broadcastJson({
      type: 'room_state',
      room: this.getPublicState()
    });
  }

  broadcastJson(obj) {
    const payload = JSON.stringify(obj);
    for (const h of this.humans.values()) {
      if (h.ws && h.ws.readyState === 1) {
        h.ws.send(payload);
      }
    }
  }
}
