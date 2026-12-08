import {
  CHARACTERS,
  CHARACTER_IDS,
  PHASE,
  ROADS,
  ROAD_IDS,
  SPECS,
  SPEC_IDS,
  STATE_AIR,
  STATE_FIRE,
  STATE_GLIDE,
  STATE_GRIND,
  STATE_SLIPSTREAM,
  STATE_TURBULENCE,
  STATE_ULT,
  STATE_WALL_L,
  STATE_WALL_R,
  TRACK_LENGTH,
  ZONES
} from '../shared/constants.js';

export function formatRaceTime(ms) {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function createHudController(handlers) {
  const el = {
    lobbyOverlay: document.getElementById('lobby-overlay'),
    hudOverlay: document.getElementById('hud-overlay'),
    resultsOverlay: document.getElementById('results-overlay'),
    netStatus: document.getElementById('net-status'),
    btnMuteLobby: document.getElementById('btn-mute-lobby'),
    btnMuteRace: document.getElementById('btn-mute-race'),

    inputName: document.getElementById('input-name'),
    charSelector: document.getElementById('char-selector'),
    charTagline: document.getElementById('char-tagline'),
    roadSelector: document.getElementById('road-selector'),
    specSelector: document.getElementById('spec-selector'),
    showcaseRoadName: document.getElementById('showcase-road-name'),
    showcaseRegaliaName: document.getElementById('showcase-regalia-name'),
    showcaseRoadDesc: document.getElementById('showcase-road-desc'),

    entryPanel: document.getElementById('entry-panel'),
    roomPanel: document.getElementById('room-panel'),
    btnQuickPlay: document.getElementById('btn-quick-play'),
    btnCreateRoom: document.getElementById('btn-create-room'),
    selectRacersInit: document.getElementById('select-racers-init'),
    toggleBotsInit: document.getElementById('toggle-bots-init'),
    inputRoomCode: document.getElementById('input-room-code'),
    btnJoinCode: document.getElementById('btn-join-code'),
    btnRefreshRooms: document.getElementById('btn-refresh-rooms'),
    openRoomsList: document.getElementById('open-rooms-list'),

    roomCodeDisplay: document.getElementById('room-code-display'),
    btnCopyInvite: document.getElementById('btn-copy-invite'),
    btnLeaveRoom: document.getElementById('btn-leave-room'),
    hostControls: document.getElementById('host-controls'),
    selectRacersRoom: document.getElementById('select-racers-room'),
    toggleBotsRoom: document.getElementById('toggle-bots-room'),
    roomMapName: document.getElementById('room-map-name'),
    btnRerollMap: document.getElementById('btn-reroll-map'),
    roomRoster: document.getElementById('room-roster'),
    btnReady: document.getElementById('btn-ready'),
    btnStartRace: document.getElementById('btn-start-race'),
    lobbyToast: document.getElementById('lobby-toast'),

    hudRank: document.getElementById('hud-rank'),
    hudTotal: document.getElementById('hud-total'),
    hudZone: document.getElementById('hud-zone'),
    hudTimer: document.getElementById('hud-timer'),
    hudZoneTicks: document.getElementById('hud-zone-ticks'),
    hudPips: document.getElementById('hud-pips'),
    hudScore: document.getElementById('hud-score'),
    hudCombo: document.getElementById('hud-combo'),
    hudCountdown: document.getElementById('hud-countdown'),
    hudStatusPills: document.getElementById('hud-status-pills'),
    hudLandPrompt: document.getElementById('hud-land-prompt'),
    hudPopups: document.getElementById('hud-popups'),
    hudSpeed: document.getElementById('hud-speed'),
    hudRoadTag: document.getElementById('hud-road-tag'),
    hudEnergyVal: document.getElementById('hud-energy-val'),
    hudEnergyFill: document.getElementById('hud-energy-fill'),
    hudGaugeVal: document.getElementById('hud-gauge-val'),
    hudGaugeFill: document.getElementById('hud-gauge-fill'),
    hudUltReady: document.getElementById('hud-ult-ready'),
    btnTouchBoost: document.getElementById('btn-touch-boost'),
    btnTouchTrick: document.getElementById('btn-touch-trick'),
    btnTouchUlt: document.getElementById('btn-touch-ult'),
    btnGyroEnable: document.getElementById('btn-gyro-enable'),
    mobileGestureHint: document.getElementById('mobile-gesture-hint'),

    resultsWinner: document.getElementById('results-winner'),
    resultsTable: document.getElementById('results-table'),
    btnRematch: document.getElementById('btn-rematch'),
    btnBackLobby: document.getElementById('btn-back-lobby')
  };

  let selectedChar = 'jin';
  let selectedRoad = 'wind';
  let selectedSpec = 'balanced';
  let pipMap = new Map();
  let toastTimer = null;

  function showToast(text) {
    el.lobbyToast.textContent = text;
    el.lobbyToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.lobbyToast.classList.add('hidden'), 3200);
  }

  function renderLoadoutSelectors() {
    if (el.charSelector) {
      el.charSelector.innerHTML = '';
      for (const id of CHARACTER_IDS) {
        const c = CHARACTERS[id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `char-card${id === selectedChar ? ' active' : ''}`;
        btn.style.setProperty('--char-color', c.color);
        btn.innerHTML = `<span class="char-name">${c.name}</span><span class="char-en">${c.enName}</span>`;
        btn.addEventListener('click', () => {
          selectedChar = id;
          // Each rider comes with a signature Road + A-T tune (still changeable below)
          selectedRoad = c.road;
          selectedSpec = c.spec;
          renderLoadoutSelectors();
          handlers.onLoadoutChange?.(getProfile());
        });
        el.charSelector.appendChild(btn);
      }
      if (el.charTagline) el.charTagline.textContent = CHARACTERS[selectedChar].tagline;
    }

    el.roadSelector.innerHTML = '';
    for (const id of ROAD_IDS) {
      const r = ROADS[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `road-card${id === selectedRoad ? ' active' : ''}`;
      btn.style.setProperty('--road-color', r.color);
      btn.innerHTML = `
        <div class="road-card-top">
          <span>${r.name}</span>
          <span class="road-dot"></span>
        </div>
        <div class="road-card-sub">${r.regaliaShort}</div>
      `;
      btn.addEventListener('click', () => {
        selectedRoad = id;
        renderLoadoutSelectors();
        handlers.onLoadoutChange?.(getProfile());
      });
      el.roadSelector.appendChild(btn);
    }

    el.specSelector.innerHTML = '';
    for (const id of SPEC_IDS) {
      const sp = SPECS[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `spec-btn${id === selectedSpec ? ' active' : ''}`;
      btn.title = sp.desc;
      btn.innerHTML = `<span>${sp.name}</span>`;
      btn.addEventListener('click', () => {
        selectedSpec = id;
        renderLoadoutSelectors();
        handlers.onLoadoutChange?.(getProfile());
      });
      el.specSelector.appendChild(btn);
    }

    if (el.showcaseRoadName) {
      const activeRoad = ROADS[selectedRoad];
      const activeSpec = SPECS[selectedSpec];
      el.showcaseRoadName.textContent = `${activeRoad.name} // ${activeRoad.enName}`;
      el.showcaseRoadName.style.color = activeRoad.color === '#FFD100' ? '#111318' : activeRoad.color;
      el.showcaseRegaliaName.textContent = `${activeRoad.regalia} (${activeSpec.name})`;
      el.showcaseRoadDesc.textContent = `${activeRoad.passiveDesc}｜王之招式：${activeRoad.ultDesc}`;
    }
  }

  function getProfile() {
    return {
      name: el.inputName.value.trim() || 'RIDER',
      road: selectedRoad,
      spec: selectedSpec,
      char: selectedChar
    };
  }

  function setNetworkStatus(connected, pingMs) {
    if (!connected) {
      el.netStatus.textContent = 'RECONNECTING...';
      el.netStatus.style.color = '#FF4500';
    } else {
      el.netStatus.textContent = pingMs > 0 ? `ONLINE ${pingMs}ms` : 'ONLINE';
      el.netStatus.style.color = '#A3FF12';
    }
  }

  function updateMuteLabel(muted) {
    el.btnMuteLobby.textContent = muted ? '🔇' : '🔊';
    el.btnMuteRace.textContent = muted ? '🔇' : '🔊';
  }

  function renderOpenRooms(rooms) {
    el.openRoomsList.innerHTML = '';
    if (!rooms || rooms.length === 0) {
      el.openRoomsList.innerHTML = '<div class="open-room-empty">目前無其他開放房間 — 點擊「快速開戰」或「建立房間」開跑！</div>';
      return;
    }
    for (const room of rooms) {
      const row = document.createElement('div');
      row.className = 'open-room-row';
      row.innerHTML = `
        <span>#${room.code}｜${room.hostName} (${room.humanCount}/${room.targetRacers}P${room.fillBots ? '+AI' : ''})</span>
      `;
      const joinBtn = document.createElement('button');
      joinBtn.type = 'button';
      joinBtn.className = 'mini-btn';
      joinBtn.textContent = '加入';
      joinBtn.addEventListener('click', () => handlers.onJoinRoom?.(room.code, getProfile()));
      row.appendChild(joinBtn);
      el.openRoomsList.appendChild(row);
    }
  }

  function renderRoomState(room, mySlot) {
    if (!room) {
      el.entryPanel.classList.remove('hidden');
      el.roomPanel.classList.add('hidden');
      return;
    }

    el.entryPanel.classList.add('hidden');
    el.roomPanel.classList.remove('hidden');
    el.roomCodeDisplay.textContent = room.code;

    const amHost = room.hostSlot === mySlot;
    el.hostControls.style.opacity = amHost ? '1' : '0.6';
    el.selectRacersRoom.disabled = !amHost;
    el.toggleBotsRoom.disabled = !amHost;
    el.selectRacersRoom.value = String(room.targetRacers);
    el.toggleBotsRoom.checked = Boolean(room.fillBots);
    if (el.roomMapName) {
      el.roomMapName.textContent = room.mapName ? `${room.mapName} (#${room.mapSeed})` : 'RANDOM COURSE';
    }
    if (el.btnRerollMap) {
      el.btnRerollMap.disabled = !amHost;
    }

    const canStart = amHost && (room.fillBots || room.members.length >= 2);
    el.btnStartRace.disabled = !canStart;
    el.btnStartRace.textContent = amHost ? '🔥 開始競速' : '等待房主開賽...';

    const me = room.members.find((m) => m.slot === mySlot);
    el.btnReady.textContent = me?.ready ? '✓ 已準備' : '✓ 準備';

    el.roomRoster.innerHTML = '';
    const humanBySlot = new Map(room.members.map((m) => [m.slot, m]));
    const totalSlots = room.fillBots ? room.targetRacers : Math.max(room.targetRacers, room.members.length);

    for (let s = 0; s < totalSlots; s++) {
      const m = humanBySlot.get(s);
      const card = document.createElement('div');
      if (m) {
        const roadInfo = ROADS[m.road] || ROADS.wind;
        card.className = `roster-slot${m.slot === mySlot ? ' is-me' : ''}`;
        card.innerHTML = `
          <span class="roster-name" style="border-left:4px solid ${roadInfo.color};padding-left:6px;">
            P${s + 1} ${m.name}
          </span>
          <span class="roster-badges">
            <span>${roadInfo.name}</span>
            ${m.isHost ? '<span class="badge-host">HOST</span>' : ''}
            ${m.ready ? '<span class="badge-ready">READY</span>' : ''}
          </span>
        `;
      } else {
        card.className = 'roster-slot is-bot';
        card.innerHTML = `
          <span class="roster-name">P${s + 1} ${room.fillBots ? 'AI 暴風族 (補位)' : '等待玩家加入...'}</span>
          <span class="roster-badges">${room.fillBots ? 'BOT' : 'OPEN'}</span>
        `;
      }
      el.roomRoster.appendChild(card);
    }
  }

  function updateTrackZones(zones) {
    if (!el.hudZoneTicks || !zones || zones.length < 4) return;
    const spans = el.hudZoneTicks.querySelectorAll('span');
    for (let i = 0; i < 4 && i < spans.length; i++) {
      spans[i].textContent = zones[i].shortName || zones[i].name;
    }
  }

  function showScreen(mode) {
    el.lobbyOverlay.classList.toggle('hidden', mode !== 'lobby');
    el.hudOverlay.classList.toggle('hidden', mode !== 'race');
    el.resultsOverlay.classList.toggle('hidden', mode !== 'results');
  }

  function setupRacePips(roster, mySlot) {
    el.hudPips.innerHTML = '';
    pipMap.clear();
    el.hudTotal.textContent = `/${roster.length}`;
    for (const r of roster) {
      const pip = document.createElement('div');
      pip.className = `racer-pip${r.slot === mySlot ? ' me' : ''}`;
      pip.style.background = (ROADS[r.road] || ROADS.wind).color;
      pip.title = r.name;
      el.hudPips.appendChild(pip);
      pipMap.set(r.slot, pip);
    }
  }

  function showCountdown(val) {
    if (val === null) {
      el.hudCountdown.classList.add('hidden');
      return;
    }
    el.hudCountdown.classList.remove('hidden');
    el.hudCountdown.textContent = val;
  }

  function pushPopup(text, color = '#FFD100') {
    const node = document.createElement('div');
    node.className = 'comic-popup';
    node.textContent = text;
    node.style.background = color;
    if (color === '#FF1744' || color === '#FF4500') node.style.color = '#fff';
    el.hudPopups.appendChild(node);
    while (el.hudPopups.children.length > 4) {
      el.hudPopups.firstChild.remove();
    }
    setTimeout(() => node.remove(), 1250);
  }

  function updateRaceHud(localRacer, allRacers, raceTimeMs, track) {
    if (!localRacer) return;

    el.hudRank.textContent = String(localRacer.rank || 1);
    el.hudTotal.textContent = `/${allRacers.length}`;
    el.hudTimer.textContent = formatRaceTime(raceTimeMs);

    const frame = track.sampleTrack(localRacer.s);
    const zoneList = track.zones || ZONES;
    const zone = zoneList[frame.zoneIndex] || zoneList[0];
    el.hudZone.textContent = zone.name;

    const kmh = Math.round((localRacer.vs || 0) * 3.6);
    el.hudSpeed.textContent = String(kmh);
    const roadInfo = ROADS[localRacer.road] || ROADS.wind;
    el.hudRoadTag.textContent = `${roadInfo.name} // ${roadInfo.regaliaShort}`;
    el.hudRoadTag.style.color = roadInfo.color;

    const energyPct = Math.max(0, Math.min(100, Math.round(localRacer.energy)));
    const gaugePct = Math.max(0, Math.min(100, Math.round(localRacer.gauge)));
    el.hudEnergyVal.textContent = `${energyPct}%`;
    el.hudEnergyFill.style.width = `${energyPct}%`;
    el.hudGaugeVal.textContent = `${gaugePct}%`;
    el.hudGaugeFill.style.width = `${gaugePct}%`;
    el.hudUltReady.classList.toggle('hidden', gaugePct < 100);

    el.hudScore.textContent = String(Math.round(localRacer.trickScore || 0));
    if ((localRacer.combo || 0) >= 2) {
      el.hudCombo.classList.remove('hidden');
      el.hudCombo.textContent = `x${localRacer.combo} COMBO`;
    } else {
      el.hudCombo.classList.add('hidden');
    }

    // Air-Cushion Landing prompt when falling after significant air
    const floorY = track.getFloorY(localRacer.s, localRacer.x, localRacer.y);
    const showLandCue =
      (localRacer.flags & STATE_AIR) !== 0 &&
      localRacer.vy < -2.0 &&
      localRacer.airPeakY >= 2.6 &&
      localRacer.y - floorY <= 5.2 &&
      localRacer.landBuffer <= 0;
    el.hudLandPrompt.classList.toggle('hidden', !showLandCue);

    // Status pills
    const pills = [];
    if (localRacer.flags & STATE_FIRE) pills.push({ t: '🔥 FIRE~~~! FINAL TOWER', cls: 'danger' });
    if (localRacer.flags & STATE_ULT) pills.push({ t: `👑 ${roadInfo.regaliaShort} 發動中`, cls: 'cyan' });
    if (localRacer.flags & STATE_GLIDE) pills.push({ t: '🕊️ SKY GLIDE', cls: 'cyan' });
    if (localRacer.flags & (STATE_WALL_L | STATE_WALL_R)) pills.push({ t: '⚡ WALL CLIMB', cls: '' });
    if (localRacer.flags & STATE_GRIND) pills.push({ t: '⚡ RAIL GRIND', cls: '' });
    if (localRacer.flags & STATE_SLIPSTREAM) pills.push({ t: '💨 SLIPSTREAM 氣流牽引', cls: 'cyan' });
    if (localRacer.flags & STATE_TURBULENCE) pills.push({ t: '⚠ TURBULENCE 亂流', cls: 'danger' });

    el.hudStatusPills.innerHTML = pills
      .map((p) => `<div class="status-pill ${p.cls}">${p.t}</div>`)
      .join('');

    // Progress bar pips
    for (const r of allRacers) {
      const pip = pipMap.get(r.slot);
      if (pip) {
        const pct = Math.max(0, Math.min(100, (r.s / TRACK_LENGTH) * 100));
        pip.style.left = `${pct}%`;
      }
    }

    if (el.btnTouchUlt) {
      const ultReady = gaugePct >= 100;
      el.btnTouchUlt.disabled = !ultReady;
      el.btnTouchUlt.classList.toggle('ready', ultReady);
    }
  }

  function setBoostToggled(active) {
    if (el.btnTouchBoost) {
      el.btnTouchBoost.classList.toggle('active', Boolean(active));
      el.btnTouchBoost.innerHTML = active
        ? '⚡ 加速中<small>SHIFT</small>'
        : '⚡ 加速<small>SHIFT</small>';
    }
  }

  function setGyroPromptVisible(visible) {
    if (el.btnGyroEnable) {
      el.btnGyroEnable.classList.toggle('hidden', !visible);
    }
    if (el.mobileGestureHint) {
      el.mobileGestureHint.classList.toggle('hidden', visible);
    }
  }

  function showResults(standings, mySlot, isHost) {
    showScreen('results');
    const winner = standings[0];
    el.resultsWinner.textContent = winner
      ? `🏆 1ST // ${winner.name} (${formatRaceTime(winner.finishMs)})`
      : 'RACE COMPLETE';

    el.resultsTable.innerHTML = '';
    for (const row of standings) {
      const roadInfo = ROADS[row.road] || ROADS.wind;
      const tr = document.createElement('tr');
      if (row.slot === mySlot) tr.className = 'is-me';
      tr.innerHTML = `
        <td>#${row.rank}</td>
        <td>${row.name}${row.isBot ? ' [AI]' : ''}</td>
        <td style="color:${roadInfo.color === '#FFD100' ? '#B38600' : roadInfo.color}">${roadInfo.name}</td>
        <td>${row.finished ? formatRaceTime(row.finishMs) : `~${formatRaceTime(row.finishMs)}`}</td>
        <td>${row.trickScore} PTS</td>
      `;
      el.resultsTable.appendChild(tr);
    }

    el.btnRematch.disabled = !isHost;
    el.btnRematch.textContent = isHost ? '🔥 再戰一局 // REMATCH' : '等待房主重開...';
  }

  // Bind Lobby & Results Event Listeners
  el.inputName.addEventListener('change', () => handlers.onLoadoutChange?.(getProfile()));
  el.btnQuickPlay.addEventListener('click', () => handlers.onQuickPlay?.(getProfile()));
  el.btnCreateRoom.addEventListener('click', () =>
    handlers.onCreateRoom?.({
      ...getProfile(),
      targetRacers: Number(el.selectRacersInit.value),
      fillBots: el.toggleBotsInit.checked
    })
  );
  el.btnJoinCode.addEventListener('click', () => {
    const code = el.inputRoomCode.value.trim().toUpperCase();
    if (code) handlers.onJoinRoom?.(code, getProfile());
  });
  el.inputRoomCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') el.btnJoinCode.click();
  });
  el.btnRefreshRooms.addEventListener('click', () => handlers.onRefreshRooms?.());

  el.btnCopyInvite.addEventListener('click', async () => {
    const code = el.roomCodeDisplay.textContent;
    const url = `${location.origin}/?room=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`已複製邀請連結：${url}`);
    } catch {
      showToast(`邀請連結：${url}`);
    }
  });
  el.btnLeaveRoom.addEventListener('click', () => handlers.onLeaveRoom?.());

  el.selectRacersRoom.addEventListener('change', () =>
    handlers.onRoomConfig?.({ targetRacers: Number(el.selectRacersRoom.value) })
  );
  el.toggleBotsRoom.addEventListener('change', () =>
    handlers.onRoomConfig?.({ fillBots: el.toggleBotsRoom.checked })
  );
  el.btnRerollMap?.addEventListener('click', () => handlers.onRerollMap?.());
  el.btnReady.addEventListener('click', () => handlers.onToggleReady?.());
  el.btnStartRace.addEventListener('click', () => handlers.onStartRace?.());
  el.btnRematch.addEventListener('click', () => handlers.onRematch?.());
  el.btnBackLobby.addEventListener('click', () => handlers.onLeaveRoom?.());

  el.btnMuteLobby.addEventListener('click', () => handlers.onToggleMute?.());
  el.btnMuteRace.addEventListener('click', () => handlers.onToggleMute?.());

  el.btnTouchBoost?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    handlers.onTouchBoost?.();
  });
  el.btnTouchTrick?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    handlers.onTouchTrick?.();
  });
  el.btnTouchUlt?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    handlers.onTouchUlt?.();
  });
  el.btnGyroEnable?.addEventListener('click', (e) => {
    e.stopPropagation();
    handlers.onEnableGyro?.();
  });

  renderLoadoutSelectors();

  return {
    getProfile,
    setNetworkStatus,
    updateMuteLabel,
    renderOpenRooms,
    renderRoomState,
    updateTrackZones,
    showScreen,
    showToast,
    setupRacePips,
    showCountdown,
    pushPopup,
    updateRaceHud,
    setBoostToggled,
    setGyroPromptVisible,
    showResults
  };
}
