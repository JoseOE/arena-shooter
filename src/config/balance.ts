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
    maxBullets: 400, // margen para disparo múltiple + cadencia + rebotes
  },

  /**
   * Mejoras entre oleadas. Cada valor es lo que aporta un nivel; los niveles se acumulan.
   * Los textos y cómo se aplica cada una están en src/upgrades.ts.
   */
  upgrades: {
    optionsPerWave: 3, // la pantalla de elección admite hasta 3
    inputDelayMs: 400, // espera antes de aceptar la elección
    /** Niveles máximos. Al menos 3 mejoras deben ser ilimitadas para que siempre haya opciones. */
    maxStacks: {
      multishot: 3,
      bounce: 4,
      pierce: 4,
      fireRate: 4,
      damage: Infinity,
      explosion: 4,
      speed: 4,
      dash: 4,
      lifesteal: Infinity,
      maxHealth: Infinity,
    },
    multishotBullets: 2,
    multishotAngleDeg: 9, // separación entre balas del abanico
    multishotSideDamage: 0.5, // daño de las balas laterales respecto a la central
    bounces: 1,
    pierces: 1,
    fireRateMultiplier: 0.8,
    damage: 0.5,
    explosionRadius: 75, // primer nivel
    explosionRadiusExtra: 20, // niveles siguientes
    explosionDamage: 1,
    explosionDelayMs: 70, // hace visible la reacción en cadena
    speedMultiplier: 1.15,
    dashSpeed: 900,
    dashMs: 150, // también es el tiempo de invulnerabilidad
    dashCooldownMs: 1400,
    dashCooldownMultiplier: 0.75,
    healPerKill: 3,
    bossHealPerDamage: 0.025, // el robo de vida cura healPerKill × esto por cada punto de daño al jefe
    maxHealth: 35,
  },

  /** Valores comunes a todos los enemigos. */
  enemy: {
    spawnTelegraphMs: 650, // aviso visual antes de aparecer
    minSpawnDistance: 180, // distancia mínima al jugador al aparecer
    steerRate: 12, // qué tan rápido corrige su rumbo y se frena tras un empujón (por segundo)
    avoidMargin: 34, // distancia extra a un pilar a la que empieza a rodearlo
  },

  /**
   * Tipos de enemigo. Todos atacan igual: aviso (windupMs) -> ataque -> pausa (recoverMs).
   * healthPerWave acepta decimales: la vida final se redondea hacia abajo.
   */
  enemyTypes: {
    /** Rápido y débil: embiste en línea recta. */
    fast: {
      radius: 13,
      baseSpeed: 130,
      speedPerWave: 8,
      maxSpeed: 210,
      baseHealth: 2,
      healthPerWave: 0.25,
      contactDamage: 15,
      knockbackFromBullet: 140,
      scoreValue: 10,
      attackRange: 120, // distancia al jugador a la que empieza el aviso
      windupMs: 350,
      recoverMs: 400,
      lungeSpeed: 460,
      lungeMs: 260,
    },
    /** Lento y resistente: golpea el suelo a su alrededor. */
    tank: {
      radius: 22,
      baseSpeed: 55,
      speedPerWave: 2,
      maxSpeed: 85,
      baseHealth: 14,
      healthPerWave: 1.5,
      contactDamage: 20,
      knockbackFromBullet: 25,
      scoreValue: 40,
      attackRange: 75,
      windupMs: 750,
      recoverMs: 700,
      slamRadius: 100,
      slamDamage: 30,
    },
    /** Guarda distancia y dispara; la línea de aviso marca la trayectoria exacta. */
    shooter: {
      radius: 14,
      baseSpeed: 90,
      speedPerWave: 4,
      maxSpeed: 140,
      baseHealth: 4,
      healthPerWave: 0.34,
      contactDamage: 10,
      knockbackFromBullet: 110,
      scoreValue: 25,
      attackRange: 420,
      windupMs: 600,
      recoverMs: 250,
      cooldownMs: { min: 1400, max: 2200 }, // espera entre disparos
      preferredDistance: 270,
      distanceTolerance: 40, // dentro de este margen rodea al jugador
      strafeFlipMs: 600, // tiempo mínimo entre cambios de lado al chocar
      bulletSpeed: 270,
      bulletRadius: 6,
      bulletDamage: 12,
      maxBullets: 250, // compartidas con el jefe
      aimLineLength: 300,
    },
  },

  /**
   * Jefe. Repite siempre embestida -> anillo -> lluvia, con un descanso entre ataques.
   * Los valores "growth" se multiplican en cada aparición.
   */
  boss: {
    everyNWaves: 5,
    radius: 40,
    spawn: [0.5, 0.32], // dónde cae, como fracción de la arena
    entranceMs: 2400,
    fallMs: 350, // última parte de la entrada
    pushRadius: 240, // onda al caer y al enfurecerse: empuja sin dañar
    pushSpeed: 520,
    health: 400, // suficiente para ver los tres ataques antes de la segunda fase
    healthGrowth: 1.8,
    damageGrowth: 1.15,
    windupGrowth: 0.9, // avisos más cortos en cada aparición...
    minWindupScale: 0.55, // ...pero nunca menos que esto, ni que los minWindupMs / minDelayMs de cada ataque
    maxRepeats: 4, // tope de embestidas o anillos seguidos
    speed: 70,
    contactDamage: 20,
    scoreValue: 500, // multiplicado por el número de aparición
    restMs: 1300, // descanso entre ataques
    enrageAt: 0.5, // fracción de vida
    enrageMs: 1300,
    enragedRestMs: 750,
    enragedWindupScale: 0.8,
    // Mínimos: 250 ms de reacción + el tiempo de salir de la zona a velocidad base + un margen.
    charge: { windupMs: 900, repeatWindupMs: 800, minWindupMs: 620, speed: 640, damage: 30 },
    ring: {
      windupMs: 950,
      repeatWindupMs: 650,
      bullets: 14,
      bulletsPerAppearance: 2,
      maxBullets: 24,
      bulletSpeed: 220,
      damage: 12,
      aimLineLength: 130,
    },
    rain: {
      marks: 5,
      marksPerAppearance: 1,
      enragedExtraMarks: 3,
      maxMarks: 14,
      intervalMs: 340,
      delayMs: 850,
      minDelayMs: 700,
      radius: 70,
      damage: 22,
    },
  },

  waves: {
    firstWaveCount: 5,
    countIncreasePerWave: 3,
    spawnIntervalMs: 380, // tiempo entre apariciones, de uno en uno, en las primeras oleadas
    /** Desde firstWave llegan en grupos: `size` a la vez y uno más cada wavesPerExtra oleadas. */
    groups: { firstWave: 6, size: 5, wavesPerExtra: 2, intervalMs: 1800 },
    upgradeDelayMs: 1300, // de superar la oleada a elegir mejora
    waveClearBonus: 50, // multiplicado por el número de oleada
    /** Enemigos especiales: 1 en firstWave y uno más cada wavesPerExtra oleadas. El resto son rápidos. */
    specials: {
      tank: { firstWave: 2, wavesPerExtra: 2 },
      shooter: { firstWave: 3, wavesPerExtra: 2 },
    },
    /** Refuerzo que se suma a los especiales de cada tipo desde firstWave, con la misma regla. */
    extraSpecials: { firstWave: 6, wavesPerExtra: 2 },
  },

  feel: {
    shootShake: { durationMs: 45, intensity: 0.0025 },
    hitShake: { durationMs: 70, intensity: 0.004 },
    killShake: { durationMs: 110, intensity: 0.007 },
    playerHurtShake: { durationMs: 220, intensity: 0.014 },
    slamShake: { durationMs: 160, intensity: 0.008 },
    bossShake: { durationMs: 350, intensity: 0.016 },
    bossParticles: 30,
    bossDeathMs: 1100,
    bossDeathBursts: 7,
    hitFlashMs: 60, // destello blanco del enemigo al recibir un golpe
    hitStopMs: 35, // micro-pausa al matar un enemigo
    muzzleFlashMs: 45,
    muzzleParticles: 4,
    hitParticles: 7,
    deathParticles: 22,
    wallSparkParticles: 4,
    dashTrailMs: 220, // duración de cada silueta de la estela
  },

  /**
   * Sprites (public/sprites). Son solo aspecto: las colisiones dependen de los `radius` de cada personaje.
   * `scale` se aplica al dibujo, no al cuerpo físico.
   */
  sprites: {
    centerX: 16.5, // centro del cuerpo en los PNG; el arma sobresale hacia la derecha
    turnSpeed: 20, // giro máximo al cambiar de dirección (radianes por segundo)
    floorFile: 'tile_11',
    floorDarkness: 0.72, // 0-1: oscuro para que destaquen balas y avisos
    ringAlpha: 0.33, // relleno del aro que marca la colisión
    player: { file: 'manBlue_machine', scale: 0.85 },
    enemies: {
      fast: { file: 'zoimbie1_hold', scale: 0.8 },
      tank: { file: 'soldier1_hold', scale: 1.3 },
      shooter: { file: 'hitman1_machine', scale: 0.85 },
    },
    boss: { file: 'robot1_hold', scale: 2.35 },
  },

  /**
   * Sonido. Los volúmenes van de 0 a 1 y se multiplican por el volumen general del jugador.
   * Cada efecto suma capas: un tono o ruido que barre de `from` a `to` Hz durante `ms`.
   */
  audio: {
    musicUrl: 'audio/musica.mp3', // dentro de public/; es opcional
    defaultVolume: 0.7,
    volumeStep: 0.1, // teclas + y -
    musicVolume: 0.35,
    sfxVolume: 0.5,
    pitchVariation: 0.08, // tono aleatorio +/- 8%
    sfx: {
      // minGapMs: tiempo mínimo entre dos sonidos iguales, para que no se amontonen.
      shoot: {
        minGapMs: 40,
        layers: [
          { wave: 'square', from: 880, to: 220, ms: 80, gain: 0.16 },
          { wave: 'noise', from: 5000, to: 900, ms: 50, gain: 0.18 },
        ],
      },
      hit: {
        minGapMs: 45,
        layers: [
          { wave: 'triangle', from: 420, to: 160, ms: 70, gain: 0.4 },
          { wave: 'noise', from: 2600, to: 700, ms: 45, gain: 0.25 },
        ],
      },
      enemyDeath: {
        minGapMs: 50,
        layers: [
          { wave: 'sawtooth', from: 340, to: 50, ms: 230, gain: 0.3 },
          { wave: 'noise', from: 3200, to: 200, ms: 260, gain: 0.5 },
        ],
      },
      playerHurt: {
        minGapMs: 100,
        layers: [
          { wave: 'square', from: 220, to: 70, ms: 260, gain: 0.35 },
          { wave: 'noise', from: 1400, to: 200, ms: 200, gain: 0.5 },
        ],
      },
      playerDeath: {
        minGapMs: 0,
        layers: [
          { wave: 'sawtooth', from: 440, to: 35, ms: 1000, gain: 0.45 },
          { wave: 'noise', from: 4000, to: 80, ms: 900, gain: 0.6 },
        ],
      },
      upgrade: {
        minGapMs: 0,
        layers: [
          { wave: 'triangle', from: 523, to: 523, ms: 160, gain: 0.4 },
          { wave: 'triangle', from: 659, to: 659, ms: 160, gain: 0.4, delayMs: 80 },
          { wave: 'triangle', from: 784, to: 784, ms: 160, gain: 0.4, delayMs: 160 },
          { wave: 'triangle', from: 1047, to: 1047, ms: 380, gain: 0.45, delayMs: 240 },
        ],
      },
      /** Tres toques, a la par de la alarma roja de la entrada (boss.entranceMs / 3). */
      bossAlarm: {
        minGapMs: 0,
        layers: [
          { wave: 'sawtooth', from: 196, to: 294, ms: 520, gain: 0.32 },
          { wave: 'sawtooth', from: 196, to: 294, ms: 520, gain: 0.32, delayMs: 800 },
          { wave: 'sawtooth', from: 196, to: 294, ms: 520, gain: 0.32, delayMs: 1600 },
        ],
      },
      /** Al caer y al enfurecerse. */
      bossRoar: {
        minGapMs: 0,
        layers: [
          { wave: 'sawtooth', from: 130, to: 38, ms: 800, gain: 0.55 },
          { wave: 'square', from: 87, to: 30, ms: 700, gain: 0.3 },
          { wave: 'noise', from: 1800, to: 60, ms: 700, gain: 0.8 },
        ],
      },
      bossAttack: {
        minGapMs: 80,
        layers: [
          { wave: 'sawtooth', from: 170, to: 55, ms: 260, gain: 0.35 },
          { wave: 'noise', from: 1500, to: 150, ms: 240, gain: 0.45 },
        ],
      },
      bossDeath: {
        minGapMs: 0,
        layers: [
          { wave: 'sawtooth', from: 330, to: 28, ms: 1500, gain: 0.5 },
          { wave: 'noise', from: 900, to: 300, ms: 1050, gain: 0.4 },
          { wave: 'noise', from: 5000, to: 50, ms: 1100, gain: 0.9, delayMs: 1150 },
        ],
      },
    },
  },

  /** Menús y pantallas. */
  ui: {
    inputDelayMs: 300, // espera antes de aceptar una elección
    overlayAlpha: 0.8, // velo sobre la partida en pausa y fondo de los menús
    button: { width: 360, height: 48, gap: 14 },
  },

  colors: {
    background: 0x10131a,
    panel: 0x1a1f2b,
    text: 0xe8f6ff,
    wall: 0x3a4257,
    player: 0x4fd1ff,
    bullet: 0xfff27a,
    enemies: { fast: 0xff4d6d, tank: 0xff9f1c, shooter: 0xb36bff },
    enemyBullet: 0xe6a8ff,
    boss: 0xd8dee9,
    bossEnraged: 0xff3b30,
    bossEnragedTint: 0xff7a6e,
    bossBar: 0xff9d5c,
    bossAlarm: 0xff3b30,
    attackWarning: 0xffffff,
    muzzle: 0xfff6c2,
    hpBar: 0x5cff8a,
    hpBarLow: 0xff4d4d,
    hpBarBg: 0x2a2f3d,
  },
} as const;
