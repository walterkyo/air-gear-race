import {
  INPUT_BOOST,
  INPUT_FWD,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  INPUT_TRICK1,
  INPUT_TRICK2,
  INPUT_ULT,
  STATE_AIR,
  STATE_FINISHED,
  STATE_GRIND,
  STATE_WALL_L,
  STATE_WALL_R
} from './constants.js';

export function computeBotInput(bot, allRacers, track, raceTimeSec) {
  if (bot.flags & STATE_FINISHED) return 0;

  let mask = INPUT_FWD;
  const skill = 0.58 + ((bot.slot * 37) % 10) * 0.025; // 0.58..0.805 per-bot skill
  const routeGroup = bot.slot % 3;
  const laneBias = ((bot.slot % 4) - 1.5) * 2.4;

  // Mild rubber-banding relative to lead human so pack stays competitive without unfair teleporting
  let leaderS = bot.s;
  for (let i = 0; i < allRacers.length; i++) {
    if (allRacers[i].s > leaderS) leaderS = allRacers[i].s;
  }
  const behindLeader = leaderS - bot.s;

  // Look ahead along spline for vertical skyscraper walls, elevated decks, ramps, wind tunnels, and gaps
  const lookS = bot.s + 14;
  const frame = track.sampleTrack(lookS);
  let targetX = laneBias + Math.sin(raceTimeSec * 0.9 + bot.slot * 1.7) * 2.2;
  let wantJump = false;

  // Route Group 0: Seek vertical skyscraper climb walls -> +12m skybridges
  if (routeGroup === 0 && !(bot.flags & (STATE_WALL_L | STATE_WALL_R))) {
    for (let i = 0; i < track.walls.length; i++) {
      const w = track.walls[i];
      if (w.isVerticalClimb && bot.s >= w.sStart - 22 && bot.s <= w.sEnd - 8 && bot.y < 3.0) {
        targetX = w.side * (frame.halfWidth + 0.5);
        break;
      }
    }
  }

  // Route Group 1: Seek jump-required container decks & LED ramps -> elevated flyovers
  if (routeGroup === 1 && track.elevatedDecks) {
    for (let i = 0; i < track.elevatedDecks.length; i++) {
      const d = track.elevatedDecks[i];
      if (d.height <= 6.0 && bot.s >= d.sStart - 20 && bot.s <= d.sEnd) {
        targetX = (d.xMin + d.xMax) * 0.5;
        if (bot.s >= d.sStart - 8 && bot.s <= d.sStart + 2 && bot.y < d.height - 1.0 && !(bot.flags & STATE_AIR)) {
          wantJump = true;
        }
        break;
      }
    }
  }

  // Seek nearby wind tunnels
  for (let i = 0; i < track.windTunnels.length; i++) {
    const wt = track.windTunnels[i];
    if (wt.sStart - 22 <= bot.s && bot.s <= wt.sEnd && Math.abs(wt.x - bot.x) < 7.5) {
      targetX = wt.x;
      if (bot.y < wt.y - 1.2 && !(bot.flags & STATE_AIR)) wantJump = true;
      break;
    }
  }

  // Seek nearby ramps (especially before elevated flyovers & rooftop gaps)
  for (let i = 0; i < track.ramps.length; i++) {
    const r = track.ramps[i];
    if (bot.s >= r.sStart - 24 && bot.s <= r.sEnd) {
      targetX = Math.max(r.xMin + 1.0, Math.min(r.xMax - 1.0, targetX));
      if (bot.s >= r.sEnd - 4 && !(bot.flags & STATE_AIR)) {
        wantJump = true;
      }
      break;
    }
  }

  // Avoid center drop on split bridges and jump rooftop gaps
  for (let i = 0; i < track.gaps.length; i++) {
    const g = track.gaps[i];
    if (bot.s >= g.sStart - 16 && bot.s <= g.sEnd) {
      if (g.kind === 'split_bridge' && Math.abs(targetX) < 3.5) {
        targetX = (bot.slot % 2 === 0 ? -1 : 1) * 5.2;
      }
      if (bot.s >= g.sStart - 5 && bot.s <= g.sStart + 2 && !(bot.flags & STATE_AIR)) {
        wantJump = true;
      }
    }
  }

  // Steering toward targetX (or climbing skyscraper / wall if wall-riding)
  if (bot.flags & STATE_WALL_L) {
    const wall = track.walls[bot.wallId];
    if (wall?.isVerticalClimb || bot.y < 5.5) mask |= INPUT_LEFT;
    if (!wall?.isVerticalClimb && ((Math.floor(raceTimeSec * 10) + bot.slot) % 19) === 0 && bot.y > 4.2) {
      wantJump = true;
    }
  } else if (bot.flags & STATE_WALL_R) {
    const wall = track.walls[bot.wallId];
    if (wall?.isVerticalClimb || bot.y < 5.5) mask |= INPUT_RIGHT;
    if (!wall?.isVerticalClimb && ((Math.floor(raceTimeSec * 10) + bot.slot) % 19) === 0 && bot.y > 4.2) {
      wantJump = true;
    }
  } else {
    const dx = targetX - bot.x;
    if (dx < -0.9) mask |= INPUT_LEFT;
    else if (dx > 0.9) mask |= INPUT_RIGHT;
  }

  // Aerial tricks + Perfect Landing timing
  if (bot.flags & STATE_AIR) {
    const floorY = track.getFloorY(bot.s, bot.x, bot.y);
    const heightAbove = bot.y - floorY;
    if (bot.vy < -2.0 && heightAbove <= 3.8 && bot.airPeakY >= 2.8 && bot.trickTimer <= 0.05) {
      // Timed air-cushion landing attempt gated by bot skill hash
      const landRoll = ((Math.floor(bot.s) * 17 + bot.slot * 31) % 100) / 100;
      if (landRoll < skill && bot.landBuffer <= 0) {
        wantJump = true;
      }
    } else if (bot.vy > 1.5 && heightAbove >= 2.5 && bot.trickTimer <= 0 && bot.energy >= 25) {
      if ((Math.floor(raceTimeSec * 20) + bot.slot) % 2 === 0) {
        mask |= INPUT_TRICK1;
      } else {
        mask |= INPUT_TRICK2;
      }
    }
  }

  // Grind tricks
  if (bot.flags & STATE_GRIND) {
    if (bot.trickTimer <= 0 && ((Math.floor(raceTimeSec * 15) + bot.slot) % 11 === 0)) {
      mask |= INPUT_TRICK1;
    }
  }

  // Edge-pulse jump so stepRacer edge detection triggers cleanly
  const prevMask = bot._lastBotMask || 0;
  if (wantJump && (prevMask & INPUT_JUMP) === 0) {
    mask |= INPUT_JUMP;
  }

  // Drive Energy boost management
  const shouldBoost =
    (bot.energy > 62 && bot.vs < 70) ||
    (behindLeader > 35 && bot.energy > 28) ||
    (bot.s > 2150 && bot.energy > 22);
  if (shouldBoost) {
    mask |= INPUT_BOOST;
  }

  // Regalia Ultimate when gauge full
  if (bot.gauge >= 100 && bot.ultTimer <= 0 && (prevMask & INPUT_ULT) === 0) {
    mask |= INPUT_ULT;
  }

  bot._lastBotMask = mask;
  return mask;
}
