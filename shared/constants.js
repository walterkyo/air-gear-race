export const FIXED_DT = 1 / 60;
export const SNAPSHOT_HZ = 20;
export const SNAPSHOT_INTERVAL_TICKS = 3; // 60 / 20 = 3
export const TRACK_LENGTH = 2800;
export const FIRE_ZONE_S = 2150;
export const MAX_PLAYERS = 8;
export const MIN_RACERS = 2;

export const PHASE = {
  LOBBY: 0,
  COUNTDOWN: 1,
  RACING: 2,
  FINISHED: 3
};

export const ROAD_IDS = ['wind', 'flame', 'fang', 'water'];

export const ROADS = {
  wind: {
    id: 'wind',
    index: 0,
    name: '風之道',
    enName: 'WING ROAD',
    regalia: '無限空域 // Bagram',
    regaliaShort: '無限空域',
    color: '#00D4FF',
    accent: '#90F1FF',
    suitColor: '#12263A',
    passiveDesc: '空中靈活操縱 & 氣流牽引強化',
    ultDesc: '3.2s 反重力空域滑翔 + 上升氣流 + 風渦亂流尾跡',
    ultDuration: 3.2,
    stats: {
      airControlMul: 1.38,
      slipstreamMul: 1.32,
      boostPowerMul: 1.0,
      boostDrainMul: 1.0,
      wallGrindSpeedBonus: 0,
      glassBonusMul: 1.0,
      turbulenceResist: 0.15,
      landWindowBonus: 0.0
    }
  },
  flame: {
    id: 'flame',
    index: 1,
    name: '炎之道',
    enName: 'FLAME ROAD',
    regalia: '炎之軌跡 // Ignis',
    regaliaShort: '炎之軌跡',
    color: '#FF4500',
    accent: '#FFD100',
    suitColor: '#2A1215',
    passiveDesc: '超載加速爆發 & 延時驅動推進',
    ultDesc: '3.0s 炎獄全速衝刺 + 寬域高溫亂流尾跡干擾對手',
    ultDuration: 3.0,
    stats: {
      airControlMul: 1.0,
      slipstreamMul: 1.0,
      boostPowerMul: 1.28,
      boostDrainMul: 0.80,
      wallGrindSpeedBonus: 1.5,
      glassBonusMul: 1.15,
      turbulenceResist: 0.1,
      landWindowBonus: 0.0
    }
  },
  fang: {
    id: 'fang',
    index: 2,
    name: '牙之道',
    enName: 'FANG ROAD',
    regalia: '血牙衝擊波 // Bloody Fang',
    regaliaShort: '血牙衝擊波',
    color: '#FF1744',
    accent: '#FFFFFF',
    suitColor: '#1A131C',
    passiveDesc: '貼牆/欄杆極速 + 玻璃幕牆粉碎加速',
    ultDesc: '45m 前方血牙衝擊波震飛對手 + 2.2s 破風猛衝',
    ultDuration: 2.2,
    stats: {
      airControlMul: 1.02,
      slipstreamMul: 1.0,
      boostPowerMul: 1.08,
      boostDrainMul: 1.0,
      wallGrindSpeedBonus: 7.5,
      glassBonusMul: 1.9,
      turbulenceResist: 0.25,
      landWindowBonus: 0.0
    }
  },
  water: {
    id: 'water',
    index: 3,
    name: '水之道',
    enName: 'WATER ROAD',
    regalia: '氣流支配 // Jade Flow',
    regaliaShort: '氣流支配',
    color: '#00C2A8',
    accent: '#A8FFF0',
    suitColor: '#0E2424',
    passiveDesc: '亂流完全抗性 & 完美著地判定放寬',
    ultDesc: '3.5s 水流噴射推進 + 驅動能源全滿回充',
    ultDuration: 3.5,
    stats: {
      airControlMul: 1.15,
      slipstreamMul: 1.15,
      boostPowerMul: 1.05,
      boostDrainMul: 0.9,
      wallGrindSpeedBonus: 2.0,
      glassBonusMul: 1.0,
      turbulenceResist: 0.92,
      landWindowBonus: 0.16
    }
  }
};

export const SPEC_IDS = ['balanced', 'speed', 'trick'];

export const SPECS = {
  speed: {
    id: 'speed',
    index: 0,
    name: '速度型',
    enName: 'SPEED SPEC',
    desc: '最高直線與貼牆極速，空中轉體較沉穩',
    baseTopSpeed: 47,
    boostTopBonus: 14.5,
    accelMul: 1.08,
    airSpinMul: 0.86,
    trickGaugeMul: 0.92,
    landWindowMul: 0.94,
    steerMul: 0.96
  },
  trick: {
    id: 'trick',
    index: 1,
    name: '技巧型',
    enName: 'TRICK SPEC',
    desc: '高倍率特技能量與靈活空翻，極速略低',
    baseTopSpeed: 43,
    boostTopBonus: 13.0,
    accelMul: 1.02,
    airSpinMul: 1.32,
    trickGaugeMul: 1.35,
    landWindowMul: 1.18,
    steerMul: 1.15
  },
  balanced: {
    id: 'balanced',
    index: 2,
    name: '平衡型',
    enName: 'BALANCED SPEC',
    desc: '全能均衡配重，極速與特技手感兼顧',
    baseTopSpeed: 45,
    boostTopBonus: 14.0,
    accelMul: 1.05,
    airSpinMul: 1.05,
    trickGaugeMul: 1.1,
    landWindowMul: 1.05,
    steerMul: 1.05
  }
};

export const SCENE_THEMES = {
  subway: {
    id: 'subway',
    name: '01. 廢棄地鐵與地下隧道',
    shortName: '廢棄地鐵',
    enName: 'SUBWAYS & TUNNELS',
    roadColor: '#232730',
    curbColor: '#FFB300',
    accentColor: '#FF6B00',
    skyTop: '#0F1320',
    skyBottom: '#2B2233',
    wallStyle: 'graffiti_arch'
  },
  highway: {
    id: 'highway',
    name: '02. 深夜高架橋與都市公路',
    shortName: '深夜高架橋',
    enName: 'MIDNIGHT HIGHWAY',
    roadColor: '#1E2430',
    curbColor: '#00FF9D',
    accentColor: '#00D4FF',
    skyTop: '#0B132B',
    skyBottom: '#1C2E52',
    wallStyle: 'billboard'
  },
  rooftops: {
    id: 'rooftops',
    name: '03. 天台與摩天大樓群',
    shortName: '摩天大樓',
    enName: 'SKYSCRAPER SPIRES',
    roadColor: '#2A303C',
    curbColor: '#FFD100',
    accentColor: '#FF5E1A',
    skyTop: '#1A346B',
    skyBottom: '#FF9E5E',
    wallStyle: 'skyscraper_climb'
  },
  dock: {
    id: 'dock',
    name: '04. 工業區與集裝箱碼頭',
    shortName: '貨櫃碼頭',
    enName: 'CONTAINER DOCKS',
    roadColor: '#282C34',
    curbColor: '#FF5E1A',
    accentColor: '#FFD100',
    skyTop: '#1C304A',
    skyBottom: '#E07A5F',
    wallStyle: 'billboard'
  },
  alleys: {
    id: 'alleys',
    name: '05. 舊區小巷與疊樓梯',
    shortName: '舊區小巷',
    enName: 'OLD TOWN ALLEYS',
    roadColor: '#26232B',
    curbColor: '#FF2BD6',
    accentColor: '#FFD100',
    skyTop: '#1B1630',
    skyBottom: '#D65A6F',
    wallStyle: 'graffiti_arch'
  },
  bridge: {
    id: 'bridge',
    name: '06. 半空懸吊式軌道大橋',
    shortName: '懸吊大橋',
    enName: 'SUSPENSION BRIDGE',
    roadColor: '#1F2937',
    curbColor: '#00D4FF',
    accentColor: '#38BDF8',
    skyTop: '#163566',
    skyBottom: '#78B6E8',
    wallStyle: 'glass_facade'
  },
  reservoir: {
    id: 'reservoir',
    name: '07. 地下水路與排水巨塔',
    shortName: '地下水路',
    enName: 'UNDERGROUND RESERVOIR',
    roadColor: '#192830',
    curbColor: '#00E5FF',
    accentColor: '#00FF9D',
    skyTop: '#0B1D26',
    skyBottom: '#1F4959',
    wallStyle: 'parking'
  },
  amusement: {
    id: 'amusement',
    name: '08. 廢棄遊樂場與摩天輪',
    shortName: '廢棄遊樂場',
    enName: 'ABANDONED AMUSEMENT PARK',
    roadColor: '#252036',
    curbColor: '#00FFE0',
    accentColor: '#FF2BD6',
    skyTop: '#1E2D5A',
    skyBottom: '#B8749E',
    wallStyle: 'billboard'
  },
  cyber: {
    id: 'cyber',
    name: '09. 虛擬世界與電網數據流',
    shortName: '電網數據流',
    enName: 'VIRTUAL CYBER WORLD',
    roadColor: '#0D1326',
    curbColor: '#00F0FF',
    accentColor: '#FF00A0',
    skyTop: '#060918',
    skyBottom: '#1B1142',
    wallStyle: 'cyber'
  },
  tropaeum: {
    id: 'tropaeum',
    name: '10. 終極之塔・空之玉座',
    shortName: 'FIRE! 空之玉座',
    enName: 'TROPAEUM // FIRE~~~!',
    roadColor: '#1A1423',
    curbColor: '#FF1744',
    accentColor: '#FFD100',
    skyTop: '#14112B',
    skyBottom: '#FF3D57',
    wallStyle: 'skyscraper_climb'
  }
};

export const SCENE_THEME_POOL = ['subway', 'highway', 'rooftops', 'dock', 'alleys', 'bridge', 'reservoir', 'amusement', 'cyber'];

export const ZONES = [
  {
    index: 0,
    sStart: 0,
    sEnd: 700,
    name: '東雲東中屋頂區',
    shortName: '屋頂',
    enName: 'SHINONOME ROOFTOPS',
    roadColor: '#3A4252',
    curbColor: '#FFD100',
    accentColor: '#FF5E1A',
    skyTop: '#244A8E',
    skyBottom: '#FFB36B'
  },
  {
    index: 1,
    sStart: 700,
    sEnd: 1450,
    name: '舊都心立體停車場',
    shortName: '停車場',
    enName: 'OLD METRO SKY-PARKING',
    roadColor: '#2F343E',
    curbColor: '#00D4FF',
    accentColor: '#00FF9D',
    skyTop: '#1E2A5E',
    skyBottom: '#F27D52'
  },
  {
    index: 2,
    sStart: 1450,
    sEnd: 2150,
    name: '巨型管線與鋼鐵吊臂',
    shortName: '管線吊臂',
    enName: 'SKYLINE PIPES & CRANES',
    roadColor: '#36323B',
    curbColor: '#FF5E1A',
    accentColor: '#FFD100',
    skyTop: '#181E46',
    skyBottom: '#E04D6B'
  },
  {
    index: 3,
    sStart: 2150,
    sEnd: TRACK_LENGTH,
    name: '特洛伊木馬高塔 // FIRE~~~!',
    shortName: 'FIRE!',
    enName: 'TROJAN HORSE TOWER // FIRE!',
    roadColor: '#242730',
    curbColor: '#FF1744',
    accentColor: '#FFD100',
    skyTop: '#14112B',
    skyBottom: '#FF3D57'
  }
];

// Input bitmasks (sent in 16-bit field)
export const INPUT_FWD = 1 << 0;
export const INPUT_BACK = 1 << 1;
export const INPUT_LEFT = 1 << 2;
export const INPUT_RIGHT = 1 << 3;
export const INPUT_JUMP = 1 << 4;
export const INPUT_BOOST = 1 << 5;
export const INPUT_TRICK1 = 1 << 6;
export const INPUT_TRICK2 = 1 << 7;
export const INPUT_ULT = 1 << 8;

// Racer state bitmasks (16-bit flags in snapshot)
export const STATE_BOOST = 1 << 0;
export const STATE_WALL_L = 1 << 1;
export const STATE_WALL_R = 1 << 2;
export const STATE_GRIND = 1 << 3;
export const STATE_AIR = 1 << 4;
export const STATE_GLIDE = 1 << 5;
export const STATE_ULT = 1 << 6;
export const STATE_SLIPSTREAM = 1 << 7;
export const STATE_TURBULENCE = 1 << 8;
export const STATE_STAGGER = 1 << 9;
export const STATE_FIRE = 1 << 10;
export const STATE_FINISHED = 1 << 11;
export const STATE_BOT = 1 << 12;

export const TRICK_TYPE = {
  NONE: 0,
  SPIN_360: 1,
  CORKSCREW: 2,
  GRIND_STYLE: 3
};

export const EVENT = {
  GLASS_BREAK: 1,
  ULTIMATE: 2,
  FANG_HIT: 3,
  PERFECT_LAND: 4,
  HARD_LAND: 5,
  TRICK: 6,
  WIND_TUNNEL: 7,
  FINISH: 8
};

// 8 original playable riders (8.5-head manga proportions, built procedurally in src/scene/characters.js)
export const CHARACTERS = {
  jin: { name: '迅', enName: 'JIN', road: 'wind', spec: 'balanced', color: '#FF7A1A', tagline: '銀髮疾風・街頭領跑者' },
  mio: { name: '澪', enName: 'MIO', road: 'water', spec: 'trick', color: '#9B5CFF', tagline: '薄荷馬尾・空中花式' },
  rei: { name: '零', enName: 'REI', road: 'wind', spec: 'speed', color: '#FFD100', tagline: '黃雨衣・極速短髮' },
  tetsu: { name: '鐵', enName: 'TETSU', road: 'fang', spec: 'balanced', color: '#7C8B3A', tagline: '辮髮巨漢・重裝衝撞' },
  kage: { name: '影', enName: 'KAGE', road: 'fang', spec: 'speed', color: '#E0203A', tagline: '面罩忍者・無聲突襲' },
  hana: { name: '華', enName: 'HANA', road: 'water', spec: 'trick', color: '#00C2B8', tagline: '雙髻少女・水流滑行' },
  ryu: { name: '龍', enName: 'RYU', road: 'flame', spec: 'balanced', color: '#10A85A', tagline: '長大衣・翠焰之道' },
  nova: { name: 'NOVA', enName: 'NOVA', road: 'flame', spec: 'speed', color: '#FF2BD6', tagline: '義體騎士・重力推進' }
};
export const CHARACTER_IDS = Object.keys(CHARACTERS);

export function sanitizeCharId(id, fallbackIndex = 0) {
  if (typeof id === 'string' && CHARACTERS[id]) return id;
  return CHARACTER_IDS[((fallbackIndex % CHARACTER_IDS.length) + CHARACTER_IDS.length) % CHARACTER_IDS.length];
}

export const BOT_ROSTER = CHARACTER_IDS.map((id) => ({
  char: id,
  name: `${CHARACTERS[id].name} // ${CHARACTERS[id].enName}`.replace('NOVA // NOVA', 'NOVA'),
  road: CHARACTERS[id].road,
  spec: CHARACTERS[id].spec
}));
