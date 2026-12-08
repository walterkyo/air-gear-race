import {
  EVENT,
  FIRE_ZONE_S,
  INPUT_BACK,
  INPUT_BOOST,
  INPUT_FWD,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  INPUT_TRICK1,
  INPUT_TRICK2,
  INPUT_ULT,
  ROADS,
  SPECS,
  STATE_AIR,
  STATE_BOOST,
  STATE_BOT,
  STATE_FINISHED,
  STATE_FIRE,
  STATE_GLIDE,
  STATE_GRIND,
  STATE_SLIPSTREAM,
  STATE_STAGGER,
  STATE_TURBULENCE,
  STATE_ULT,
  STATE_WALL_L,
  STATE_WALL_R,
  TRACK_LENGTH,
  TRICK_TYPE
} from './constants.js';

const START_X_LANES = [-5.4, -1.8, 1.8, 5.4];

export function createRacerState(slot, config = {}) {
  const row = Math.floor(slot / 4);
  const col = slot % 4;
  const roadId = ROADS[config.road] ? config.road : 'wind';
  const specId = SPECS[config.spec] ? config.spec : 'balanced';

  return {
    slot,
    name: config.name || `RIDER-${slot + 1}`,
    road: roadId,
    spec: specId,
    isBot: Boolean(config.isBot),

    // Track-space state
    s: row === 0 ? 14 : 8,
    prevS: row === 0 ? 14 : 8,
    x: START_X_LANES[col],
    y: 0,
    vs: 0,
    vx: 0,
    vy: 0,

    // Resources
    energy: 85,
    gauge: 0,
    bankedEnergy: 0,
    trickScore: 0,
    combo: 0,

    // Flags & status
    flags: config.isBot ? STATE_BOT : 0,
    trickType: TRICK_TYPE.NONE,
    trickTimer: 0,
    trickMaxTimer: 0.4,
    ultTimer: 0,
    staggerTimer: 0,
    boostPulseTimer: 0,
    slipstreamTimer: 0,
    turbulenceTimer: 0,
    coyoteTimer: 0,
    jumpBuffer: 0,
    landBuffer: 0,
    railCooldown: 0,
    tunnelCooldown: 0,

    // Contact states
    wallId: -1,
    wallSide: 0,
    railId: -1,
    airPeakY: 0,

    // Network & leaderboard
    ackSeq: 0,
    rank: slot + 1,
    finishMs: 0
  };
}

const _frameScratch = {
  s: 0,
  pos: { x: 0, y: 0, z: 0 },
  T: { x: 0, y: 0, z: -1 },
  R: { x: 1, y: 0, z: 0 },
  U: { x: 0, y: 1, z: 0 },
  halfWidth: 9.6,
  bank: 0,
  zoneIndex: 0
};

export function stepRacer(racer, inputMask, prevInputMask, dt, track, world, analog = null) {
  const road = ROADS[racer.road] || ROADS.wind;
  const spec = SPECS[racer.spec] || SPECS.balanced;

  // Finished racers coast smoothly past the summit gate
  if (racer.flags & STATE_FINISHED) {
    racer.vs = Math.max(0, racer.vs - 26 * dt);
    racer.vx *= Math.max(0, 1 - 6 * dt);
    racer.s = Math.min(TRACK_LENGTH + 28, racer.s + racer.vs * dt);
    const f = track.sampleTrack(racer.s, _frameScratch);
    racer.x = Math.max(-f.halfWidth + 1, Math.min(f.halfWidth - 1, racer.x + racer.vx * dt));
    racer.y = Math.max(0, racer.y + racer.vy * dt);
    if (racer.y > 0) racer.vy -= 28 * dt;
    else {
      racer.y = 0;
      racer.vy = 0;
    }
    return;
  }

  racer.prevS = racer.s;

  // Edge-detected button presses
  const jumpPressed = (inputMask & INPUT_JUMP) !== 0 && (prevInputMask & INPUT_JUMP) === 0;
  const trick1Pressed = (inputMask & INPUT_TRICK1) !== 0 && (prevInputMask & INPUT_TRICK1) === 0;
  const trick2Pressed = (inputMask & INPUT_TRICK2) !== 0 && (prevInputMask & INPUT_TRICK2) === 0;
  const ultPressed = (inputMask & INPUT_ULT) !== 0 && (prevInputMask & INPUT_ULT) === 0;

  const fwd = (inputMask & INPUT_FWD) !== 0;
  const back = (inputMask & INPUT_BACK) !== 0;
  const digitalSteer = ((inputMask & INPUT_RIGHT) ? 1 : 0) - ((inputMask & INPUT_LEFT) ? 1 : 0);
  const hasAnalogSteer = analog && typeof analog.steerAxis === 'number' && Math.abs(analog.steerAxis) > 0.01;
  const steer = digitalSteer !== 0 ? digitalSteer : (hasAnalogSteer ? Math.max(-1, Math.min(1, analog.steerAxis)) : 0);
  const steerLeft = steer < -0.2;
  const steerRight = steer > 0.2;
  const throttleMul = analog && typeof analog.throttle === 'number' && analog.throttle > 0
    ? Math.max(0.45, Math.min(1.65, analog.throttle))
    : 1.0;
  const boostHeld = (inputMask & INPUT_BOOST) !== 0;

  // Tick timers
  racer.coyoteTimer = Math.max(0, racer.coyoteTimer - dt);
  racer.jumpBuffer = jumpPressed ? 0.14 : Math.max(0, racer.jumpBuffer - dt);
  racer.landBuffer = Math.max(0, racer.landBuffer - dt);
  racer.railCooldown = Math.max(0, racer.railCooldown - dt);
  racer.staggerTimer = Math.max(0, racer.staggerTimer - dt);
  racer.boostPulseTimer = Math.max(0, racer.boostPulseTimer - dt);
  racer.slipstreamTimer = Math.max(0, racer.slipstreamTimer - dt);
  racer.turbulenceTimer = Math.max(0, racer.turbulenceTimer - dt);
  racer.tunnelCooldown = Math.max(0, racer.tunnelCooldown - dt);
  racer.ultTimer = Math.max(0, racer.ultTimer - dt);

  if (racer.trickTimer > 0) {
    racer.trickTimer = Math.max(0, racer.trickTimer - dt);
    if (racer.trickTimer === 0) {
      racer.trickType = TRICK_TYPE.NONE;
    }
  }

  const inFireZone = racer.s >= FIRE_ZONE_S;
  if (inFireZone) {
    racer.energy = Math.min(100, racer.energy + 14 * dt);
  }

  // Regalia Ultimate activation
  if (ultPressed && racer.gauge >= 100 && racer.ultTimer <= 0) {
    racer.gauge = 0;
    racer.ultTimer = road.ultDuration;
    racer.trickScore += 160;
    world.events.push({ type: EVENT.ULTIMATE, slot: racer.slot, data: road.index });

    if (racer.road === 'wind') {
      racer.vy = Math.max(racer.vy, racer.y < 0.4 ? 11.5 : 8.5);
      racer.y = Math.max(racer.y, 0.35);
      racer.vs += 9.0;
      racer.wallId = -1;
      racer.railId = -1;
    } else if (racer.road === 'flame') {
      racer.vs += 12.0;
      racer.energy = Math.min(100, racer.energy + 35);
      racer.boostPulseTimer = Math.max(racer.boostPulseTimer, 1.0);
    } else if (racer.road === 'fang') {
      racer.vs += 11.5;
      racer.boostPulseTimer = Math.max(racer.boostPulseTimer, 1.4);
      // 45m forward shockwave staggers ahead rivals
      for (let i = 0; i < world.racers.length; i++) {
        const rival = world.racers[i];
        if (rival.slot === racer.slot || (rival.flags & STATE_FINISHED)) continue;
        const ds = rival.s - racer.s;
        if (ds > 0 && ds <= 45 && Math.abs(rival.x - racer.x) <= 4.6 && Math.abs(rival.y - racer.y) <= 4.6) {
          rival.staggerTimer = 0.95;
          rival.vs *= 0.65;
          rival.vx += (rival.x >= racer.x ? 1 : -1) * 9.0;
          rival.vy = Math.max(rival.vy, 5.5);
          world.events.push({ type: EVENT.FANG_HIT, slot: rival.slot, data: racer.slot });
        }
      }
    } else if (racer.road === 'water') {
      racer.energy = 100;
      racer.turbulenceTimer = 0;
      racer.staggerTimer = 0;
      racer.vs += 10.0;
    }
  }

  const ultActive = racer.ultTimer > 0;
  const boosting = (boostHeld && racer.energy > 1 && racer.staggerTimer <= 0) || racer.boostPulseTimer > 0;

  // Slipstream drafting & wake turbulence detection
  for (let i = 0; i < world.racers.length; i++) {
    const other = world.racers[i];
    if (other.slot === racer.slot) continue;
    const ds = other.s - racer.s;
    if (ds >= 4 && ds <= 36 && Math.abs(other.x - racer.x) <= 3.1 && Math.abs(other.y - racer.y) <= 3.1) {
      racer.slipstreamTimer = 0.25;
      break;
    }
  }

  if (world.wakes && road.stats.turbulenceResist < 0.85 && !(ultActive && racer.road === 'water')) {
    for (let i = 0; i < world.wakes.length; i++) {
      const w = world.wakes[i];
      if (w.owner === racer.slot) continue;
      if (Math.abs(w.s - racer.s) <= 2.6 && Math.abs(w.x - racer.x) <= w.radius && Math.abs(w.y - racer.y) <= 2.3) {
        racer.turbulenceTimer = Math.max(racer.turbulenceTimer, 0.55 * (1 - road.stats.turbulenceResist));
        break;
      }
    }
  }

  // Spawn turbulence wakes during boost / Wind / Flame ultimates
  if (world.wakes && (boosting || (ultActive && (racer.road === 'flame' || racer.road === 'wind')))) {
    const spawnModulo = ultActive && racer.road === 'flame' ? 5 : 9;
    if ((world.tick + racer.slot) % spawnModulo === 0) {
      world.wakes.push({
        owner: racer.slot,
        s: racer.s - 1.5,
        x: racer.x,
        y: racer.y,
        radius: ultActive && racer.road === 'flame' ? 3.2 : 1.9,
        ttl: ultActive && racer.road === 'flame' ? 2.6 : 1.8,
        kind: racer.road
      });
    }
  }

  // Compute dynamic speed ceiling and forward acceleration
  let topSpeed = spec.baseTopSpeed;
  let accel = 34 * spec.accelMul;

  if (boostHeld && racer.energy > 1 && racer.staggerTimer <= 0) {
    topSpeed += spec.boostTopBonus * road.stats.boostPowerMul;
    accel += 28 * road.stats.boostPowerMul;
    racer.energy = Math.max(0, racer.energy - 19 * road.stats.boostDrainMul * dt);
  } else {
    // Passive slow regen while skating normally
    racer.energy = Math.min(100, racer.energy + 4.5 * dt);
  }

  if (racer.boostPulseTimer > 0) {
    topSpeed += 12;
    accel += 22;
  }

  if (racer.slipstreamTimer > 0) {
    topSpeed += 7.5 * road.stats.slipstreamMul;
    accel += 16 * road.stats.slipstreamMul;
    racer.energy = Math.min(100, racer.energy + 6 * road.stats.slipstreamMul * dt);
  }

  if (ultActive) {
    if (racer.road === 'flame') {
      topSpeed += 18;
      accel += 28;
    } else if (racer.road === 'wind') {
      topSpeed += 14;
      accel += 18;
    } else if (racer.road === 'water') {
      topSpeed += 15;
      accel += 24;
      racer.energy = Math.min(100, racer.energy + 25 * dt);
    } else if (racer.road === 'fang') {
      topSpeed += 13;
      accel += 20;
    }
  }

  if (inFireZone) {
    topSpeed += 8.5;
    accel += 12;
  }

  if (racer.turbulenceTimer > 0) {
    topSpeed *= 0.84;
    accel *= 0.72;
  }

  if (racer.staggerTimer > 0) {
    topSpeed *= 0.74;
    accel *= 0.5;
  }

  const frame = track.sampleTrack(racer.s, _frameScratch);
  const rampSurf = track.getRampSurface(racer.s, racer.x);
  const baseFloorY = track.getFloorY(racer.s, racer.x, racer.y);
  const floorY = Math.max(baseFloorY, rampSurf ? rampSurf.y : -99);
  const inLowerGapDeck = baseFloorY < -0.5 && racer.y <= baseFloorY + 0.6;

  if (inLowerGapDeck) {
    topSpeed *= 0.82;
  }

  // Forward throttle / brake (AT automatically cruises gently when not braking)
  if (fwd) {
    racer.vs += accel * throttleMul * dt;
  } else if (back) {
    racer.vs -= 44 * dt;
  } else {
    // Light coasting momentum
    const cruiseTarget = 28;
    if (racer.vs < cruiseTarget) {
      racer.vs += 18 * dt;
    } else {
      racer.vs -= 7 * dt;
    }
  }

  // 3D verticality slope assist: diving down helix accelerates naturally
  racer.vs += -frame.T.y * 16 * dt;

  // Soft speed cap above topSpeed so bursts bleed gradually instead of snapping
  if (racer.vs > topSpeed) {
    racer.vs = Math.max(topSpeed, racer.vs - 14 * dt);
  }
  racer.vs = Math.max(0, Math.min(84, racer.vs));

  // Track contact state BEFORE stepping
  let isWallRiding = false;
  let isGrinding = false;
  let isGrounded = false;
  let wasAirborne = racer.wallId < 0 && racer.railId < 0 && racer.y > floorY + 0.12;

  // --- 1. WALL-RIDE & VERTICAL SKYSCRAPER CLIMB MODE ---
  if (racer.wallId >= 0) {
    const wall = track.walls[racer.wallId];
    if (!wall || racer.s < wall.sStart || racer.s > wall.sEnd || racer.vs < 18) {
      racer.wallId = -1;
      racer.wallSide = 0;
    } else {
      isWallRiding = true;
      racer.x = wall.side * (frame.halfWidth - 0.55);
      racer.vx = 0;
      racer.vs = Math.min(topSpeed + 7 + road.stats.wallGrindSpeedBonus, racer.vs + (10 + road.stats.wallGrindSpeedBonus * 0.8) * dt);
      racer.gauge = Math.min(100, racer.gauge + 14 * spec.trickGaugeMul * dt);
      racer.energy = Math.min(100, racer.energy + 10 * dt);
      racer.trickScore += Math.round(75 * dt);

      const pushingIntoWall = (wall.side < 0 && steerLeft) || (wall.side > 0 && steerRight);
      const pullingOffWall = (wall.side < 0 && steerRight) || (wall.side > 0 && steerLeft);

      if (wall.isVerticalClimb) {
        if (fwd || pushingIntoWall) {
          racer.vy = Math.min(18.5, racer.vy + 28 * dt);
          racer.vs = Math.min(topSpeed + 12, racer.vs + 15 * dt);
        } else {
          racer.vy -= 7.5 * dt;
        }
        racer.y += racer.vy * dt;
        const climbTop = wall.climbTopY || 12.0;
        if (racer.y >= climbTop - 0.35) {
          racer.wallId = -1;
          racer.wallSide = 0;
          racer.y = climbTop + 0.3;
          racer.vy = 4.5;
          racer.vx = -wall.side * 2.5;
          racer.vs += 6.5;
          racer.boostPulseTimer = Math.max(racer.boostPulseTimer, 0.9);
          racer.combo += 1;
          racer.trickScore += 160;
          racer.gauge = Math.min(100, racer.gauge + 15 * spec.trickGaugeMul);
          isWallRiding = false;
          world.events.push({ type: EVENT.TRICK, slot: racer.slot, data: TRICK_TYPE.SPIN_360 });
        }
      } else {
        if (pushingIntoWall) {
          racer.vy = Math.min(9.5, racer.vy + 16 * dt);
        } else {
          racer.vy -= 7.5 * dt;
        }

        racer.y += racer.vy * dt;
        if (racer.y > wall.maxHeight) {
          racer.y = wall.maxHeight;
          racer.vy = Math.min(0, racer.vy);
        }
      }

      if (isWallRiding && racer.jumpBuffer > 0) {
        // Wall-Jump!
        racer.jumpBuffer = 0;
        racer.vx = -wall.side * 16.5;
        racer.vy = 16.5;
        racer.vs += 5.5;
        racer.wallId = -1;
        racer.wallSide = 0;
        racer.combo += 1;
        racer.trickScore += 110;
        racer.gauge = Math.min(100, racer.gauge + 10 * spec.trickGaugeMul);
        isWallRiding = false;
        world.events.push({ type: EVENT.TRICK, slot: racer.slot, data: TRICK_TYPE.SPIN_360 });
      } else if (isWallRiding && pullingOffWall && racer.vs > 22) {
        racer.vx = -wall.side * 9.5;
        racer.wallId = -1;
        racer.wallSide = 0;
        isWallRiding = false;
      } else if (isWallRiding && racer.y <= 0.15) {
        racer.y = 0;
        racer.vy = 0;
        racer.wallId = -1;
        racer.wallSide = 0;
        isWallRiding = false;
      }
    }
  }

  // --- 2. RAIL / PIPE / CRANE GRIND MODE ---
  if (!isWallRiding && racer.railId >= 0) {
    const rail = track.rails[racer.railId];
    if (!rail || racer.s < rail.sStart || racer.s > rail.sEnd) {
      // Clean exit off end of rail
      racer.railId = -1;
      racer.railCooldown = 0.25;
      racer.vs += 4.0;
      racer.vy = Math.max(racer.vy, 3.0);
    } else {
      isGrinding = true;
      const u = Math.max(0, Math.min(1, (racer.s - rail.sStart) / (rail.sEnd - rail.sStart)));
      racer.x = rail.xStart + (rail.xEnd - rail.xStart) * u;
      racer.y = rail.yStart + (rail.yEnd - rail.yStart) * u;
      racer.vx = 0;
      racer.vy = 0;
      racer.vs = Math.min(topSpeed + 9 + road.stats.wallGrindSpeedBonus, racer.vs + (14 + road.stats.wallGrindSpeedBonus) * dt);
      racer.gauge = Math.min(100, racer.gauge + 19 * spec.trickGaugeMul * dt);
      racer.energy = Math.min(100, racer.energy + 16 * dt);
      racer.trickScore += Math.round(115 * dt);

      // Grind Style Tricks (gains Energy + Trick Gauge)
      if ((trick1Pressed || trick2Pressed) && racer.trickTimer <= 0) {
        racer.trickType = TRICK_TYPE.GRIND_STYLE;
        racer.trickMaxTimer = 0.36;
        racer.trickTimer = 0.36;
        racer.combo += 1;
        racer.energy = Math.min(100, racer.energy + 14);
        racer.gauge = Math.min(100, racer.gauge + 16 * spec.trickGaugeMul);
        racer.trickScore += 95;
        world.events.push({ type: EVENT.TRICK, slot: racer.slot, data: TRICK_TYPE.GRIND_STYLE });
      }

      // Rail-Hop
      if (racer.jumpBuffer > 0) {
        racer.jumpBuffer = 0;
        racer.railId = -1;
        racer.railCooldown = 0.28;
        racer.vy = 15.8;
        racer.vx = steer * 10.5;
        racer.vs += 4.5;
        isGrinding = false;
      }
    }
  }

  // --- 3. NORMAL GROUND / RAMP / AIR MODE ---
  if (!isWallRiding && !isGrinding) {
    const nearGround = racer.y <= floorY + 0.14;
    if (nearGround && racer.vy <= 1.5) {
      isGrounded = true;
      racer.coyoteTimer = 0.12;
    }

    // Steering & lateral physics
    const steerScale = spec.steerMul * (isGrounded ? 1.0 : 0.62 * road.stats.airControlMul);
    const targetVx = steer * 19.5 * steerScale + (racer.turbulenceTimer > 0 ? Math.sin(racer.s * 0.6) * 5.0 : 0);
    const vxRate = isGrounded ? 12.0 : 6.5 * road.stats.airControlMul;
    racer.vx += (targetVx - racer.vx) * Math.min(1, vxRate * dt);
    // Slight centrifugal outward push on strongly banked curves if moving fast
    racer.vx -= frame.bank * 4.5 * dt;

    racer.x += racer.vx * dt;

    // Wall latch or hard barrier clamp
    const edgeLimit = frame.halfWidth - 0.55;
    if (Math.abs(racer.x) >= edgeLimit) {
      const side = racer.x < 0 ? -1 : 1;
      let matchedWall = null;
      if (racer.vs >= 24) {
        for (let i = 0; i < track.walls.length; i++) {
          const w = track.walls[i];
          const minY = w.isVerticalClimb ? -0.1 : 0.15;
          if (w.side === side && racer.s >= w.sStart && racer.s <= w.sEnd && racer.y >= minY) {
            matchedWall = w;
            break;
          }
        }
      }
      if (matchedWall && ((side < 0 && (steerLeft || racer.vx < -3)) || (side > 0 && (steerRight || racer.vx > 3)))) {
        racer.wallId = matchedWall.id;
        racer.wallSide = side;
        racer.x = side * edgeLimit;
        racer.vx = 0;
        racer.vy = Math.max(racer.vy, matchedWall.isVerticalClimb ? 10.5 : 7.2);
        racer.y = Math.max(racer.y, 0.45);
        racer.airPeakY = 0;
        isWallRiding = true;
      } else {
        racer.x = side * edgeLimit;
        racer.vx = -racer.vx * 0.25;
      }
    }

    // Jump initiation
    if (!isWallRiding && racer.jumpBuffer > 0 && (isGrounded || racer.coyoteTimer > 0)) {
      racer.jumpBuffer = 0;
      racer.coyoteTimer = 0;
      racer.vy = 14.8 + (rampSurf ? 3.2 : 0);
      racer.y = Math.max(racer.y, floorY + 0.18);
      isGrounded = false;
      wasAirborne = true;
    }

    // Vertical integration
    if (!isWallRiding) {
      const isGliding = ultActive && racer.road === 'wind';
      const gravity = isGliding ? 5.2 : 29.5;

      if (isGrounded && !jumpPressed) {
        racer.y = floorY;
        racer.vy = 0;
        // Ramp auto-launch when skating over ramp peak
        if (rampSurf && rampSurf.u >= 0.88) {
          racer.vy = rampSurf.ramp.launchVy;
          racer.vs += rampSurf.ramp.launchVs;
          racer.y = floorY + 0.25;
          isGrounded = false;
          wasAirborne = true;
        }
      } else {
        racer.vy -= gravity * dt;
        if (isGliding && racer.vy < -1.5) {
          racer.vy = -1.5;
        }
        racer.y += racer.vy * dt;
      }

      // Check Rail / Pipe / Crane snap in air or descent
      if (racer.railCooldown <= 0 && racer.vy <= 6.5 && racer.y > 0.4) {
        for (let i = 0; i < track.rails.length; i++) {
          const r = track.rails[i];
          if (racer.s >= r.sStart && racer.s <= r.sEnd) {
            const u = (racer.s - r.sStart) / (r.sEnd - r.sStart);
            const rx = r.xStart + (r.xEnd - r.xStart) * u;
            const ry = r.yStart + (r.yEnd - r.yStart) * u;
            if (Math.abs(racer.x - rx) <= 1.7 && Math.abs(racer.y - ry) <= 1.7) {
              racer.railId = r.id;
              racer.x = rx;
              racer.y = ry;
              racer.vx = 0;
              racer.vy = 0;
              racer.airPeakY = 0;
              racer.trickTimer = 0;
              racer.trickType = TRICK_TYPE.NONE;
              racer.combo += 1;
              racer.gauge = Math.min(100, racer.gauge + 12 * spec.trickGaugeMul);
              racer.trickScore += 50;
              isGrinding = true;
              break;
            }
          }
        }
      }

      // Aerial Tricks + Air-Cushion Landing Buffer
      const currentlyInAir = !isGrinding && racer.y > floorY + 0.22;
      if (currentlyInAir) {
        racer.airPeakY = Math.max(racer.airPeakY, racer.y - floorY);

        // Air-cushion landing window: press JUMP right before touchdown!
        if (jumpPressed && racer.vy < -1.2 && racer.y - floorY <= 4.6 && racer.airPeakY >= 2.6) {
          racer.landBuffer = (0.30 + road.stats.landWindowBonus) * spec.landWindowMul;
          racer.jumpBuffer = 0; // consumed as landing cushion prep
        }

        // Merged Trick input in mid-air: grants Drive Energy + Trick Gauge
        if ((trick1Pressed || trick2Pressed) && racer.trickTimer <= 0) {
          const isCork = trick2Pressed || (racer.combo % 2 === 1);
          const dur = (isCork ? 0.44 : 0.36) / spec.airSpinMul;

          racer.trickType = isCork ? TRICK_TYPE.CORKSCREW : TRICK_TYPE.SPIN_360;
          racer.trickMaxTimer = dur;
          racer.trickTimer = dur;
          racer.combo += 1;
          racer.energy = Math.min(100, racer.energy + 12);
          racer.gauge = Math.min(100, racer.gauge + 22 * spec.trickGaugeMul);
          racer.bankedEnergy = Math.min(45, racer.bankedEnergy + 14);
          racer.trickScore += Math.round(130 * (1 + Math.min(4, racer.combo - 1) * 0.15));
          world.events.push({ type: EVENT.TRICK, slot: racer.slot, data: racer.trickType });
        }
      }

      // Touchdown detection & Landing Quality Resolution
      if (!isGrinding && racer.y <= floorY) {
        racer.y = floorY;
        if (wasAirborne && racer.airPeakY >= 2.6 && racer.vy < -3.0) {
          if (racer.landBuffer > 0 && racer.trickTimer <= 0.12) {
            // PERFECT LANDING!
            racer.vs += 9.0;
            racer.boostPulseTimer = Math.max(racer.boostPulseTimer, 0.95);
            racer.energy = Math.min(100, racer.energy + 32 + racer.bankedEnergy);
            racer.gauge = Math.min(100, racer.gauge + 20 * spec.trickGaugeMul);
            racer.trickScore += 180 + racer.combo * 30;
            world.events.push({ type: EVENT.PERFECT_LAND, slot: racer.slot, data: racer.combo });
          } else if (racer.trickTimer > 0.14 && racer.airPeakY >= 4.8) {
            // HARD LANDING!
            racer.staggerTimer = 0.52;
            racer.vs *= 0.72;
            racer.combo = 0;
            world.events.push({ type: EVENT.HARD_LAND, slot: racer.slot, data: 0 });
          } else {
            // GOOD LANDING!
            racer.energy = Math.min(100, racer.energy + 10 + racer.bankedEnergy * 0.7);
            racer.vs += 2.5;
          }
        }
        racer.vy = 0;
        racer.airPeakY = 0;
        racer.bankedEnergy = 0;
        racer.trickTimer = 0;
        racer.trickType = TRICK_TYPE.NONE;
        racer.landBuffer = 0;
        isGrounded = true;
      }
    }
  }

  // Advance forward along spline s
  racer.s += racer.vs * dt;

  // --- 4. DESTRUCTIBLE GLASS CURTAIN WALLS ---
  for (let i = 0; i < track.glassWalls.length; i++) {
    const g = track.glassWalls[i];
    if ((world.brokenGlassMask & (1 << g.id)) === 0 && racer.prevS <= g.s && racer.s >= g.s) {
      if (racer.x >= g.xMin && racer.x <= g.xMax && racer.y >= g.yMin && racer.y <= g.yMax) {
        world.brokenGlassMask |= (1 << g.id);
        const smashClean = racer.road === 'fang' || boosting || racer.vs >= 50 || ultActive;
        if (smashClean) {
          racer.vs += 6.5 * road.stats.glassBonusMul;
          racer.boostPulseTimer = Math.max(racer.boostPulseTimer, 0.75);
          racer.gauge = Math.min(100, racer.gauge + 16 * road.stats.glassBonusMul);
          racer.trickScore += Math.round(150 * road.stats.glassBonusMul);
        } else {
          racer.vs *= 0.86;
          racer.trickScore += 80;
        }
        world.events.push({ type: EVENT.GLASS_BREAK, slot: racer.slot, data: g.id });
      }
    }
  }

  // --- 5. SHORTCUT WIND TUNNELS ---
  if (!isWallRiding && !isGrinding) {
    for (let i = 0; i < track.windTunnels.length; i++) {
      const wt = track.windTunnels[i];
      if (racer.s >= wt.sStart && racer.s <= wt.sEnd) {
        const dx = wt.x - racer.x;
        const dy = wt.y - racer.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= wt.radius) {
          racer.x += dx * Math.min(1, 5.5 * dt);
          racer.y += dy * Math.min(1, 5.5 * dt);
          racer.vy = Math.max(racer.vy, wt.liftVy);
          racer.vs = Math.min(108, Math.max(racer.vs, topSpeed + wt.boostVs));
          racer.boostPulseTimer = Math.max(racer.boostPulseTimer, 0.65);
          if (racer.tunnelCooldown <= 0) {
            racer.tunnelCooldown = 1.5;
            racer.gauge = Math.min(100, racer.gauge + 14 * spec.trickGaugeMul);
            racer.trickScore += 140;
            world.events.push({ type: EVENT.WIND_TUNNEL, slot: racer.slot, data: wt.id });
          }
        }
      }
    }
  }

  // Update packed state bitmask
  let flags = racer.isBot ? STATE_BOT : 0;
  if (boosting) flags |= STATE_BOOST;
  if (isWallRiding) flags |= racer.wallSide < 0 ? STATE_WALL_L : STATE_WALL_R;
  if (isGrinding) flags |= STATE_GRIND;
  if (!isWallRiding && !isGrinding && racer.y > floorY + 0.25) flags |= STATE_AIR;
  if (ultActive) flags |= STATE_ULT;
  if (ultActive && racer.road === 'wind') flags |= STATE_GLIDE;
  if (racer.slipstreamTimer > 0) flags |= STATE_SLIPSTREAM;
  if (racer.turbulenceTimer > 0) flags |= STATE_TURBULENCE;
  if (racer.staggerTimer > 0) flags |= STATE_STAGGER;
  if (inFireZone) flags |= STATE_FIRE;
  racer.flags = flags;

  // --- 6. FINISH LINE CROSSING ---
  if (racer.s >= TRACK_LENGTH) {
    const stepDist = Math.max(0.001, racer.s - racer.prevS);
    const overshootFrac = Math.max(0, Math.min(1, (racer.s - TRACK_LENGTH) / stepDist));
    racer.s = TRACK_LENGTH;
    racer.finishMs = Math.max(1, Math.round(world.raceTimeMs - overshootFrac * dt * 1000));
    racer.flags |= STATE_FINISHED;
    world.events.push({ type: EVENT.FINISH, slot: racer.slot, data: 0 });
  }
}

export function updateRanks(racers) {
  const sorted = [...racers].sort((a, b) => {
    const aFin = (a.flags & STATE_FINISHED) !== 0;
    const bFin = (b.flags & STATE_FINISHED) !== 0;
    if (aFin && bFin) return a.finishMs - b.finishMs;
    if (aFin) return -1;
    if (bFin) return 1;
    return b.s - a.s;
  });
  for (let i = 0; i < sorted.length; i++) {
    sorted[i].rank = i + 1;
  }
  return sorted;
}
