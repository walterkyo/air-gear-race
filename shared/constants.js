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

export const ZONES = [
  {
    index: 0,
    sStart: 0,
    sEnd: 700,
    name: '東雲東中屋頂區',
    enName: 'SHINONOME ROOFTOPS',
    roadColor: '#3A4252',
    curbColor: '#FFD100',
    skyTop: '#244A8E',
    skyBottom: '#FFB36B'
  },
  {
    index: 1,
    sStart: 700,
    sEnd: 1450,
    name: '舊都心立體停車場',
    enName: 'OLD METRO SKY-PARKING',
    roadColor: '#2F343E',
    curbColor: '#00D4FF',
    skyTop: '#1E2A5E',
    skyBottom: '#F27D52'
  },
  {
    index: 2,
    sStart: 1450,
    sEnd: 2150,
    name: '巨型管線與鋼鐵吊臂',
    enName: 'SKYLINE PIPES & CRANES',
    roadColor: '#36323B',
    curbColor: '#FF5E1A',
    skyTop: '#181E46',
    skyBottom: '#E04D6B'
  },
  {
    index: 3,
    sStart: 2150,
    sEnd: TRACK_LENGTH,
    name: '特洛伊木馬高塔 // FIRE~~~!',
    enName: 'TROJAN HORSE TOWER // FIRE!',
    roadColor: '#242730',
    curbColor: '#FF1744',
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

export const BOT_ROSTER = [
  { name: '南樹 // IKUI', road: 'wind', spec: 'balanced' },
  { name: '鱷島亞紀人', road: 'fang', spec: 'speed' },
  { name: '美鞍葛馬', road: 'flame', spec: 'speed' },
  { name: '希姆 // SIMCA', road: 'wind', spec: 'trick' },
  { name: '野山野林檎', road: 'water', spec: 'trick' },
  { name: '佛茶 // BUCCHA', road: 'fang', spec: 'speed' },
  { name: '斯比特 // SPITFIRE', road: 'flame', spec: 'balanced' },
  { name: '皇杞樞 // KURURU', road: 'water', spec: 'balanced' }
];
