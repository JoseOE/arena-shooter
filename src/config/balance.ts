/**
 * Todos los valores de balance y "game feel" en un solo lugar.
 * Cambia números aquí; ninguna escena debería tener constantes de juego propias.
 */
export const BALANCE = {
  arena: {
    width: 960,
    height: 640,
    wallThickness: 24,
    /** Pilares interiores: [x, y] como fracción de la arena, [ancho, alto] en px. */
    pillars: [
      [0.25, 0.3, 48, 48],
      [0.75, 0.3, 48, 48],
      [0.25, 0.7, 48, 48],
      [0.75, 0.7, 48, 48],
    ] as ReadonlyArray<readonly [number, number, number, number]>,
  },

  player: {
    radius: 14,
    speed: 240, // px/s
    acceleration: 2200, // qué tan rápido alcanza la velocidad máxima
    drag: 1800, // frenado al soltar las teclas
    maxHealth: 100,
    invulnerableMs: 600, // tras recibir daño
    knockbackOnHit: 320, // empujón al recibir daño
  },

  weapon: {
    fireRateMs: 110, // tiempo mínimo entre disparos (mantener clic = automático)
    bulletSpeed: 820,
    bulletDamage: 1,
    bulletLifetimeMs: 900,
    bulletRadius: 4,
    spreadDeg: 4, // dispersión aleatoria +/- grados
    recoil: 60, // empujón hacia atrás del jugador por disparo
    muzzleOffset: 22, // distancia del centro del jugador al cañón
    maxBullets: 60,
  },

  enemy: {
    radius: 13,
    baseSpeed: 95,
    speedPerWave: 8, // velocidad extra por oleada
    maxSpeed: 200,
    baseHealth: 3,
    healthEveryNWaves: 3, // +1 de vida cada N oleadas
    contactDamage: 15,
    knockbackFromBullet: 140,
    scoreValue: 10,
    spawnTelegraphMs: 650, // aviso visual antes de aparecer
    minSpawnDistance: 180, // distancia mínima al jugador al aparecer
    steerLerp: 0.08, // qué tan rápido corrige su rumbo (0-1)
    avoidMargin: 34, // distancia extra a un pilar a la que empieza a rodearlo
  },

  waves: {
    firstWaveCount: 5,
    countIncreasePerWave: 3,
    spawnIntervalMs: 380, // tiempo entre apariciones dentro de una oleada
    timeBetweenWavesMs: 1800,
    waveClearBonus: 50, // multiplicado por el número de oleada
  },

  feel: {
    shootShake: { durationMs: 45, intensity: 0.0025 },
    hitShake: { durationMs: 70, intensity: 0.004 },
    killShake: { durationMs: 110, intensity: 0.007 },
    playerHurtShake: { durationMs: 220, intensity: 0.014 },
    hitFlashMs: 60, // destello blanco del enemigo al recibir un golpe
    hitStopMs: 35, // micro-pausa al matar un enemigo
    muzzleFlashMs: 45,
    muzzleParticles: 4,
    hitParticles: 7,
    deathParticles: 22,
    wallSparkParticles: 4,
  },

  colors: {
    background: 0x10131a,
    floorGrid: 0x1a1f2b,
    wall: 0x3a4257,
    player: 0x4fd1ff,
    playerGun: 0xe8f6ff,
    bullet: 0xfff27a,
    enemy: 0xff4d6d,
    enemyDeath: 0xff8fa3,
    spawnWarning: 0xff4d6d,
    muzzle: 0xfff6c2,
    hpBar: 0x5cff8a,
    hpBarLow: 0xff4d4d,
    hpBarBg: 0x2a2f3d,
  },
} as const;
