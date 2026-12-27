import Phaser from 'phaser';
import { playSfx } from '../audio';
import { BALANCE } from '../config/balance';
import { Boss } from '../entities/Boss';
import { createStats, rollUpgrades, type PlayerStats, type Upgrade, type UpgradeLevels } from '../upgrades';
import { smoothing } from '../smoothing';
import { isShakeOn } from '../storage';
import { onEscape, textStyle } from '../ui';
import type { GameResult } from './GameOverScene';
import type { UpgradeSceneData } from './UpgradeScene';

const { arena, player: P, weapon: W, upgrades: U, enemy: E, enemyTypes: ET, boss: B, waves: WV, feel: F, sprites: SP, colors: C } = BALANCE;

type Img = Phaser.Physics.Arcade.Image;

type EnemyKind = keyof typeof ET;
const ENEMY_KINDS = Object.keys(ET) as EnemyKind[];

/** Todos los enemigos siguen el mismo ciclo; 'windup' es el aviso previo al ataque. */
interface EnemyState {
  kind: EnemyKind;
  hp: number;
  /** Lado preferido (-1 o 1) para rodear pilares y al jugador. */
  side: number;
  phase: 'move' | 'windup' | 'attack' | 'recover';
  phaseEndsAt: number;
  nextAttackAt: number;
  nextFlipAt: number;
  /** Dirección del ataque, fijada al empezar el aviso. */
  aim: Phaser.Math.Vector2;
}

const stateOf = (e: Img) => e.getData('state') as EnemyState;

const PILLARS = arena.pillars;
const PILLAR_RECTS = PILLARS.map(
  ([fx, fy, w, h]) => new Phaser.Geom.Rectangle(fx * arena.width - w / 2, fy * arena.height - h / 2, w, h),
);

export class GameScene extends Phaser.Scene {
  private player!: Img;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private bullets!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.Physics.Arcade.Group;
  private enemyBullets!: Phaser.Physics.Arcade.Group;
  private boss?: Boss;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'dash', Phaser.Input.Keyboard.Key>;

  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private gore!: Record<EnemyKind, Phaser.GameObjects.Particles.ParticleEmitter>;
  private playerBits!: Phaser.GameObjects.Particles.ParticleEmitter;
  private muzzleFlash!: Phaser.GameObjects.Image;
  /** Avisos de ataque: se redibuja en cada frame. */
  private warnings!: Phaser.GameObjects.Graphics;

  private hud!: {
    score: Phaser.GameObjects.Text;
    wave: Phaser.GameObjects.Text;
    hpBar: Phaser.GameObjects.Graphics;
    dashBar: Phaser.GameObjects.Graphics;
    banner: Phaser.GameObjects.Text;
  };

  // Estado (se reinicia en create, ya que la escena se reutiliza al reiniciar)
  /** Milisegundos jugados. Es el reloj de la partida: a diferencia de this.time.now, se detiene con la pausa. */
  private clock = 0;
  private kills = 0;
  private stats: PlayerStats = createStats();
  private levels: UpgradeLevels = {};
  private dashUntil = 0;
  private dashReadyAt = 0;
  private health = 0;
  private score = 0;
  private wave = 0;
  private spawnQueue: EnemyKind[] = [];
  private pendingSpawns = 0;
  private lastShotAt = 0;
  private invulnerableUntil = 0;
  private hitStopUntil = 0;
  private waveTransition = false;
  private dead = false;

  constructor() {
    super('Game');
  }


  create(): void {
    this.clock = 0;
    this.kills = 0;
    this.stats = createStats();
    this.levels = {};
    this.dashUntil = 0;
    this.dashReadyAt = 0;
    this.health = this.stats.maxHealth;
    this.score = 0;
    this.wave = 0;
    this.boss = undefined;
    this.spawnQueue = [];
    this.pendingSpawns = 0;
    this.lastShotAt = 0;
    this.invulnerableUntil = 0;
    this.hitStopUntil = 0;
    this.waveTransition = false;
    this.dead = false;

    this.makeTextures();
    this.drawFloor();
    this.createWalls();
    this.createPlayer();
    this.createGroups();
    this.createEffects();
    this.createHud();
    this.setupInput();
    this.setupCollisions();

    this.cameras.main.fadeIn(250);
    this.startNextWave();
  }

  update(_time: number, delta: number): void {
    if (!isShakeOn()) this.cameras.main.shakeEffect.reset();
    if (!this.dead) this.clock += delta;
    const time = this.clock;
    // Hit-stop: congelar la física unos milisegundos para dar peso a los golpes.
    if (this.physics.world.isPaused) {
      if (time < this.hitStopUntil || this.dead) return;
      this.physics.world.resume();
    }
    if (this.dead) return;

    const dt = delta / 1000;
    this.updatePlayer(time, dt);
    this.updateEnemies(time, dt);
    if (this.dead) return;
    this.boss?.update(time, dt);
    if (this.dead) {
      this.warnings.clear();
      return;
    }
    this.updateBullets(time);
    this.checkWaveCleared();
  }

  // ---------------------------------------------------------------- setup

  /** Compone los personajes a partir de sus sprites y genera balas y efectos por código. */
  private makeTextures(): void {
    if (this.textures.exists('player')) return;
    const g = this.add.graphics();

    this.makeCharacter('player', SP.player, P.radius, C.player);
    for (const kind of ENEMY_KINDS) {
      this.makeCharacter(`enemy-${kind}`, SP.enemies[kind], ET[kind].radius, C.enemies[kind]);
    }
    this.makeCharacter('boss', SP.boss, B.radius, C.boss);
    this.makeCharacter('boss-enraged', SP.boss, B.radius, C.bossEnraged, C.bossEnragedTint);

    // Bala enemiga: más grande que la del jugador y con centro blanco.
    const er = ET.shooter.bulletRadius;
    g.fillStyle(C.enemyBullet).fillCircle(er, er, er);
    g.fillStyle(0xffffff).fillCircle(er, er, er * 0.45);
    g.generateTexture('enemy-bullet', er * 2, er * 2);
    g.clear();

    // Bala.
    const bs = W.bulletRadius * 2;
    g.fillStyle(C.bullet).fillCircle(bs / 2, bs / 2, W.bulletRadius);
    g.generateTexture('bullet', bs, bs);
    g.clear();

    // Partícula (cuadrado blanco, se tiñe en el emisor).
    g.fillStyle(0xffffff).fillRect(0, 0, 6, 6);
    g.generateTexture('particle', 6, 6);
    g.clear();

    // Destello del cañón.
    g.fillStyle(C.muzzle).fillCircle(16, 16, 16);
    g.generateTexture('muzzle', 32, 32);
    g.destroy();
  }

  /**
   * Textura cuadrada con un aro del tamaño exacto de la colisión y el sprite encima.
   * El cuerpo del personaje queda en el centro, mirando a la derecha (rotación 0).
   */
  private makeCharacter(
    key: string,
    { file, scale }: { file: string; scale: number },
    radius: number,
    ringColor: number,
    tint?: number,
  ): void {
    const image = this.textures.get(file).getSourceImage() as HTMLImageElement;
    const w = image.width * scale;
    const h = image.height * scale;
    const left = SP.centerX * scale;
    // Mitad del lado: lo que más sobresale del centro, con margen para el borde del aro.
    const c = Math.ceil(Math.max(radius, left, w - left, h / 2)) + 2;
    const texture = this.textures.createCanvas(key, c * 2, c * 2)!;
    const ctx = texture.getContext();
    const css = (color: number) => Phaser.Display.Color.IntegerToColor(color).rgba;

    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, c - left, c - h / 2, w, h);
    if (tint !== undefined) {
      // Multiplicar tiñe también lo transparente; volver a recortar con la silueta.
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = css(tint);
      ctx.fillRect(0, 0, c * 2, c * 2);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(image, c - left, c - h / 2, w, h);
    }

    // El aro va detrás del sprite.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = css(ringColor);
    ctx.stroke();
    ctx.globalAlpha = SP.ringAlpha;
    ctx.fillStyle = css(ringColor);
    ctx.fill();
    texture.refresh();
  }

  private drawFloor(): void {
    const { width, height } = arena;
    this.add.tileSprite(0, 0, width, height, SP.floorFile).setOrigin(0).setDepth(-10);
    this.add.rectangle(0, 0, width, height, C.background, SP.floorDarkness).setOrigin(0).setDepth(-10);
  }

  private createWalls(): void {
    const t = arena.wallThickness;
    const w = arena.width;
    const h = arena.height;
    this.walls = this.physics.add.staticGroup();
    const rects: Array<[number, number, number, number]> = [
      [w / 2, t / 2, w, t],
      [w / 2, h - t / 2, w, t],
      [t / 2, h / 2, t, h],
      [w - t / 2, h / 2, t, h],
      ...PILLARS.map(([fx, fy, pw, ph]) => [fx * w, fy * h, pw, ph] as [number, number, number, number]),
    ];
    for (const [x, y, rw, rh] of rects) {
      const r = this.add.rectangle(x, y, rw, rh, C.wall).setStrokeStyle(2, 0x5a6480);
      this.walls.add(r);
    }
  }

  private createPlayer(): void {
    this.player = this.physics.add.image(arena.width / 2, arena.height / 2, 'player');
    const off = this.player.width / 2 - P.radius;
    this.player.setCircle(P.radius, off, off);
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(5);
  }

  private createGroups(): void {
    this.bullets = this.physics.add.group({
      classType: Phaser.Physics.Arcade.Image,
      defaultKey: 'bullet',
      maxSize: W.maxBullets,
    });
    this.enemies = this.physics.add.group();
    this.enemyBullets = this.physics.add.group({
      classType: Phaser.Physics.Arcade.Image,
      defaultKey: 'enemy-bullet',
      maxSize: ET.shooter.maxBullets,
    });
  }

  private createEffects(): void {
    const base = {
      lifespan: { min: 180, max: 420 },
      scale: { start: 1, end: 0 },
      alpha: { start: 1, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    };
    this.sparks = this.add
      .particles(0, 0, 'particle', { ...base, speed: { min: 120, max: 340 }, tint: [C.bullet, 0xffffff] })
      .setDepth(8);
    const goreFor = (kind: EnemyKind) =>
      this.add
        .particles(0, 0, 'particle', {
          ...base,
          lifespan: { min: 250, max: 600 },
          speed: { min: 80, max: 360 },
          scale: { start: 1.4, end: 0 },
          rotate: { min: 0, max: 360 },
          tint: [C.enemies[kind], 0xffffff],
        })
        .setDepth(8);
    this.gore = { fast: goreFor('fast'), tank: goreFor('tank'), shooter: goreFor('shooter') };
    this.playerBits = this.add
      .particles(0, 0, 'particle', {
        ...base,
        lifespan: { min: 300, max: 800 },
        speed: { min: 60, max: 300 },
        tint: [C.player, 0xffffff],
      })
      .setDepth(8);

    this.muzzleFlash = this.add.image(0, 0, 'muzzle').setDepth(6).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
    this.warnings = this.add.graphics().setDepth(2);
  }

  private createHud(): void {
    const style = textStyle(20);
    const t = arena.wallThickness;
    this.hud = {
      score: this.add.text(t + 12, t + 8, '', style).setDepth(20),
      wave: this.add.text(arena.width - t - 12, t + 8, '', style).setOrigin(1, 0).setDepth(20),
      hpBar: this.add.graphics().setDepth(20),
      dashBar: this.add.graphics().setDepth(20),
      banner: this.add
        .text(arena.width / 2, arena.height / 2 - 90, '', { ...style, fontSize: '42px', fontStyle: 'bold' })
        .setOrigin(0.5)
        .setDepth(20)
        .setAlpha(0),
    };
    this.refreshHud();
  }

  private setupInput(): void {
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      dash: Phaser.Input.Keyboard.KeyCodes.SPACE,
    }) as GameScene['keys'];
    this.input.mouse?.disableContextMenu();
    onEscape(this, () => this.pauseGame());
    this.events.off(Phaser.Scenes.Events.RESUME, this.onResume, this);
    this.events.on(Phaser.Scenes.Events.RESUME, this.onResume, this);
  }

  private pauseGame(): void {
    if (this.dead) return;
    this.scene.pause();
    this.scene.launch('Pause');
  }

  /** En pausa no llegan los eventos de soltar tecla: evita que alguna quede "pegada". */
  private onResume(): void {
    this.input.keyboard?.resetKeys();
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.enemies, this.walls);
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.overlap(this.bullets, this.walls, (b, w) => this.onBulletWall(b as Img, w as Img));
    this.physics.add.overlap(this.enemyBullets, this.walls, (b) => this.hitWall(b as Img));
    this.physics.add.overlap(this.player, this.enemyBullets, (_p, b) => this.onPlayerShot(b as Img));
    this.physics.add.overlap(this.bullets, this.enemies, (b, e) => this.onBulletEnemy(b as Img, e as Img));
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.onPlayerTouched(e as Img));
  }

  // ---------------------------------------------------------------- loop

  private updatePlayer(time: number, dt: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const ix = (this.keys.right.isDown ? 1 : 0) - (this.keys.left.isDown ? 1 : 0);
    const iy = (this.keys.down.isDown ? 1 : 0) - (this.keys.up.isDown ? 1 : 0);
    const input = new Phaser.Math.Vector2(ix, iy).normalize();
    this.updateDash(time, input);

    if (time >= this.dashUntil) {
      const target = input.clone().scale(this.stats.speed);
      const rate = (input.lengthSq() > 0 ? P.acceleration : P.drag) * dt;

      // Acercar la velocidad actual a la deseada (permite que retroceso y empujones decaigan suavemente).
      const v = body.velocity.clone();
      const diff = target.subtract(v);
      if (diff.length() <= rate) v.add(diff);
      else v.add(diff.normalize().scale(rate));
      body.setVelocity(v.x, v.y);
    }

    const pointer = this.input.activePointer;
    this.player.rotation = Phaser.Math.Angle.Between(this.player.x, this.player.y, pointer.worldX, pointer.worldY);

    const nextShotAt = this.lastShotAt + this.stats.fireRateMs;
    if (pointer.leftButtonDown() && time >= nextShotAt) {
      // Conservar lo que sobró del frame: si no, a pocos Hz se dispararía más lento.
      this.lastShotAt = Math.max(nextShotAt, time - dt * 1000);
      this.shoot(time);
    }

    // Parpadeo durante la invulnerabilidad.
    this.player.setAlpha(time < this.invulnerableUntil ? (Math.floor(time / 60) % 2 ? 0.35 : 1) : 1);
  }

  /** Impulso hacia donde se mueve el jugador o, si está quieto, hacia donde apunta. */
  private updateDash(time: number, input: Phaser.Math.Vector2): void {
    const pressed = Phaser.Input.Keyboard.JustDown(this.keys.dash);
    const cooldown = this.stats.dashCooldownMs;
    if (cooldown === 0) return;

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (time < this.dashUntil) {
      this.addDashGhost();
    } else if (this.dashUntil > 0) {
      // Fin del dash: volver a la velocidad normal sin deslizarse.
      this.dashUntil = 0;
      body.velocity.limit(this.stats.speed);
    } else if (pressed && time >= this.dashReadyAt) {
      const dir = input.lengthSq() > 0 ? input : new Phaser.Math.Vector2().setToPolar(this.player.rotation);
      body.setVelocity(dir.x * U.dashSpeed, dir.y * U.dashSpeed);
      this.dashUntil = time + U.dashMs;
      this.dashReadyAt = time + cooldown;
      this.invulnerableUntil = Math.max(this.invulnerableUntil, this.dashUntil);
    }

    // Barra de recarga bajo la de vida.
    const ready = Phaser.Math.Clamp(1 - (this.dashReadyAt - time) / cooldown, 0, 1);
    const w = 220;
    const x = arena.width / 2 - w / 2;
    const y = arena.wallThickness + 31;
    const g = this.hud.dashBar.clear();
    g.fillStyle(C.hpBarBg).fillRect(x, y, w, 5);
    g.fillStyle(C.player, ready < 1 ? 0.5 : 1).fillRect(x, y, w * ready, 5);
  }

  private addDashGhost(): void {
    const { x, y, rotation } = this.player;
    const ghost = this.add.image(x, y, 'player').setRotation(rotation).setAlpha(0.4).setDepth(4);
    this.tweens.add({ targets: ghost, alpha: 0, duration: F.dashTrailMs, onComplete: () => ghost.destroy() });
  }

  private updateEnemies(time: number, dt: number): void {
    this.warnings.clear();
    // Copia: un ataque puede modificar el grupo durante el recorrido.
    for (const obj of [...this.enemies.getChildren()]) {
      const e = obj as Img;
      if (!e.active) continue;
      const s = stateOf(e);
      const T = ET[s.kind];
      const velocity = (e.body as Phaser.Physics.Arcade.Body).velocity;
      // Los enemigos miran hacia donde atacan o caminan; el tirador, siempre al jugador.
      let facing = s.aim.angle();

      if (s.phase === 'move') {
        const speed = Math.min(T.baseSpeed + T.speedPerWave * (this.wave - 1), T.maxSpeed);
        const dir = s.kind === 'shooter' ? this.keepDistance(e, s, time) : this.steer(e, T.radius, s.side);
        facing = dir.angle();
        // Pequeño suavizado para que los empujones de las balas se noten.
        velocity.lerp(dir.scale(speed), smoothing(E.steerRate, dt));
        if (this.canAttack(e, s, time)) {
          s.phase = 'windup';
          s.phaseEndsAt = time + T.windupMs;
          s.aim.set(this.player.x - e.x, this.player.y - e.y).normalize();
        }
      } else if (s.phase === 'attack') {
        // Embestida en curso: conserva su velocidad hasta que termine.
        if (time >= s.phaseEndsAt) this.recover(s, time);
      } else {
        velocity.lerp(Phaser.Math.Vector2.ZERO, smoothing(E.steerRate * 2, dt));
        if (s.phase === 'recover') {
          if (time >= s.phaseEndsAt) s.phase = 'move';
        } else if (time >= s.phaseEndsAt) {
          this.attack(e, s, time);
          if (this.dead) return;
        } else {
          this.drawWarning(e, s, 1 - (s.phaseEndsAt - time) / T.windupMs);
        }
      }

      if (s.kind !== 'shooter') e.rotation = Phaser.Math.Angle.RotateTo(e.rotation, facing, SP.turnSpeed * dt);
      else if (s.phase === 'windup') e.rotation = s.aim.angle();
      else e.rotation = Phaser.Math.Angle.Between(e.x, e.y, this.player.x, this.player.y);
    }
  }

  private canAttack(e: Img, s: EnemyState, time: number): boolean {
    if (time < s.nextAttackAt) return false;
    if (Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) > ET[s.kind].attackRange) return false;
    return this.seesPlayer(e);
  }

  /** Sin pilares entre el enemigo y el jugador. */
  private seesPlayer(e: Img): boolean {
    const line = new Phaser.Geom.Line(e.x, e.y, this.player.x, this.player.y);
    return !PILLAR_RECTS.some((r) => Phaser.Geom.Intersects.LineToRectangle(line, r));
  }

  /** Se acerca si está lejos o no ve al jugador, se aleja si está cerca y, si no, lo rodea. */
  private keepDistance(e: Img, s: EnemyState, time: number): Phaser.Math.Vector2 {
    const S = ET.shooter;
    const away = new Phaser.Math.Vector2(e.x - this.player.x, e.y - this.player.y);
    const dist = away.length();
    if (dist > S.preferredDistance + S.distanceTolerance || !this.seesPlayer(e)) return this.steer(e, S.radius, s.side);

    if (!(e.body as Phaser.Physics.Arcade.Body).blocked.none && time >= s.nextFlipAt) {
      s.side *= -1;
      s.nextFlipAt = time + S.strafeFlipMs;
    }
    away.normalize();
    const around = new Phaser.Math.Vector2(-away.y * s.side, away.x * s.side);
    return dist < S.preferredDistance - S.distanceTolerance ? away.add(around.scale(0.5)).normalize() : around;
  }

  private recover(s: EnemyState, time: number): void {
    s.phase = 'recover';
    s.phaseEndsAt = time + ET[s.kind].recoverMs;
  }

  /** Dibuja el aviso de ataque; `progress` va de 0 a 1. */
  private drawWarning(e: Img, s: EnemyState, progress: number): void {
    const g = this.warnings;
    const color = C.enemies[s.kind];
    const { radius } = ET[s.kind];
    // Anillo que se cierra sobre el enemigo: común a los tres.
    g.lineStyle(2, C.attackWarning, 0.4 + 0.6 * progress).strokeCircle(e.x, e.y, radius * (2.2 - progress));

    if (s.kind === 'tank') {
      // Área del golpe: el relleno llega al borde justo al golpear.
      const R = ET.tank.slamRadius;
      g.fillStyle(color, 0.12).fillCircle(e.x, e.y, R);
      g.fillStyle(color, 0.25).fillCircle(e.x, e.y, R * progress);
      g.lineStyle(2, color, 0.9).strokeCircle(e.x, e.y, R);
      return;
    }

    // Trayectoria de la embestida o de la bala.
    const length = s.kind === 'fast' ? (ET.fast.lungeSpeed * ET.fast.lungeMs) / 1000 : ET.shooter.aimLineLength;
    g.lineStyle(s.kind === 'fast' ? radius : 2, color, 0.2 + 0.5 * progress);
    g.lineBetween(e.x, e.y, e.x + s.aim.x * length, e.y + s.aim.y * length);
    if (s.kind === 'shooter') {
      const r = ET.shooter.bulletRadius * progress;
      g.fillStyle(C.enemyBullet).fillCircle(e.x + s.aim.x * (radius + 6), e.y + s.aim.y * (radius + 6), r);
    }
  }

  /** Dirección hacia el jugador, rodeando los pilares que estén en el camino. */
  private steer(e: Img, radius: number, preferredSide: number): Phaser.Math.Vector2 {
    const toPlayer = new Phaser.Math.Vector2(this.player.x - e.x, this.player.y - e.y);
    const dir = toPlayer.clone().normalize();
    for (const [fx, fy, pw, ph] of PILLARS) {
      const away = new Phaser.Math.Vector2(e.x - fx * arena.width, e.y - fy * arena.height);
      const reach = Math.max(pw, ph) / 2 + radius + E.avoidMargin;
      const dist = away.length();
      if (dist > reach || dist === 0) continue;
      away.normalize();
      // Solo si el pilar está delante (entre el enemigo y el jugador).
      if (dir.dot(away) > -0.2) continue;
      // Tangente: el lado que acerca al jugador; desempate estable por enemigo.
      let side = Math.sign(away.x * toPlayer.y - away.y * toPlayer.x);
      if (side === 0) side = preferredSide;
      const tangent = new Phaser.Math.Vector2(-away.y * side, away.x * side);
      const weight = 1.5 - dist / reach;
      dir.add(tangent.scale(weight * 1.5)).add(away.scale(weight * 0.3)).normalize();
    }
    return dir;
  }

  private updateBullets(time: number): void {
    for (const obj of this.bullets.getChildren()) {
      const b = obj as Img;
      if (b.active && time >= (b.getData('dieAt') as number)) this.killBullet(b);
    }
  }

  // ---------------------------------------------------------------- combat

  private shoot(time: number): void {
    playSfx('shoot');
    const angle = this.player.rotation + Phaser.Math.DegToRad(Phaser.Math.FloatBetween(-W.spreadDeg, W.spreadDeg));
    const mx = this.player.x + Math.cos(this.player.rotation) * W.muzzleOffset;
    const my = this.player.y + Math.sin(this.player.rotation) * W.muzzleOffset;

    // Abanico centrado en la dirección de tiro.
    const count = this.stats.bulletsPerShot;
    for (let i = 0; i < count; i++) {
      const b = this.bullets.get(mx, my) as Img | null;
      if (!b) break;
      const fromCenter = i - (count - 1) / 2;
      const offset = Phaser.Math.DegToRad(fromCenter * U.multishotAngleDeg);
      b.enableBody(true, mx, my, true, true);
      b.setCircle(W.bulletRadius);
      b.setDepth(4);
      b.setData({
        dieAt: time + W.bulletLifetimeMs,
        damage: this.stats.bulletDamage * (fromCenter === 0 ? 1 : U.multishotSideDamage),
        bounces: this.stats.bounces,
        pierces: this.stats.pierces,
        hit: new Set<Img>(), // para no dañar dos veces al enemigo que está atravesando
      });
      this.physics.velocityFromRotation(angle + offset, W.bulletSpeed, (b.body as Phaser.Physics.Arcade.Body).velocity);
    }

    // Retroceso.
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.velocity.x -= Math.cos(angle) * W.recoil;
    body.velocity.y -= Math.sin(angle) * W.recoil;

    // Destello del cañón + chispas.
    this.muzzleFlash
      .setPosition(mx, my)
      .setVisible(true)
      .setScale(Phaser.Math.FloatBetween(0.45, 0.7))
      .setRotation(angle);
    this.time.delayedCall(F.muzzleFlashMs, () => this.muzzleFlash.setVisible(false));
    this.burst(this.sparks, F.muzzleParticles, mx, my, Phaser.Math.RadToDeg(angle), 30);

    this.cameras.main.shake(F.shootShake.durationMs, F.shootShake.intensity);
  }

  private onBulletWall(b: Img, wall: Img): void {
    if (!b.active) return;
    const bounces = b.getData('bounces') as number;
    if (bounces <= 0) {
      this.hitWall(b);
      return;
    }

    // Rebotar en el eje con menos penetración y sacar la bala del muro.
    const body = b.body as Phaser.Physics.Arcade.Body;
    const w = wall.body as Phaser.Physics.Arcade.StaticBody;
    const v = body.velocity;
    const px = v.x > 0 ? body.right - w.left : w.right - body.left;
    const py = v.y > 0 ? body.bottom - w.top : w.bottom - body.top;
    if (px < py) {
      body.position.x -= Math.sign(v.x) * px;
      v.x *= -1;
    } else {
      body.position.y -= Math.sign(v.y) * py;
      v.y *= -1;
    }
    body.updateCenter();

    b.setData('bounces', bounces - 1);
    b.setData('dieAt', this.clock + W.bulletLifetimeMs);
    (b.getData('hit') as Set<Img>).clear();
    this.burst(this.sparks, F.wallSparkParticles, b.x, b.y, Phaser.Math.RadToDeg(v.angle()), 70);
  }

  private hitWall(b: Img): void {
    if (!b.active) return;
    const v = (b.body as Phaser.Physics.Arcade.Body).velocity;
    this.burst(this.sparks, F.wallSparkParticles, b.x, b.y, Phaser.Math.RadToDeg(Math.atan2(-v.y, -v.x)), 70);
    this.killBullet(b);
  }

  private onBulletEnemy(b: Img, e: Img): void {
    const v = (b.body as Phaser.Physics.Arcade.Body).velocity.clone().normalize();
    if (!this.registerHit(b, e)) return;
    if (this.damageEnemy(e, b.getData('damage') as number, v)) this.hitStop(F.hitStopMs);
  }

  private onBulletBoss(b: Img, boss: Boss): void {
    const { x, y } = b;
    if (!this.registerHit(b, boss.sprite)) return;
    this.burst(this.sparks, F.hitParticles, x, y);
    playSfx('hit');
    const damage = b.getData('damage') as number;
    if (boss.takeDamage(damage)) this.heal(this.stats.healPerKill * U.bossHealPerDamage * damage);
  }

  /** Gasta la bala o una perforación. Devuelve false si este impacto no cuenta. */
  private registerHit(b: Img, target: Img): boolean {
    if (!b.active || !target.active) return false;
    const hit = b.getData('hit') as Set<Img>;
    if (hit.has(target)) return false;
    hit.add(target);
    const pierces = b.getData('pierces') as number;
    if (pierces > 0) b.setData('pierces', pierces - 1);
    else this.killBullet(b);
    return true;
  }

  /** Daña y empuja a un enemigo en la dirección `v`. Devuelve true si murió. */
  private damageEnemy(e: Img, damage: number, v: Phaser.Math.Vector2): boolean {
    const s = stateOf(e);
    s.hp -= damage;

    const eb = e.body as Phaser.Physics.Arcade.Body;
    eb.velocity.add(v.clone().scale(ET[s.kind].knockbackFromBullet));

    this.burst(this.gore[s.kind], F.hitParticles, e.x, e.y, Phaser.Math.RadToDeg(Math.atan2(v.y, v.x)), 50);

    if (s.hp <= 0) {
      this.killEnemy(e);
      return true;
    }

    playSfx('hit');
    // Destello blanco.
    e.setTintFill(0xffffff);
    this.time.delayedCall(F.hitFlashMs, () => e.active && e.clearTint());
    this.cameras.main.shake(F.hitShake.durationMs, F.hitShake.intensity);
    return false;
  }

  private killEnemy(e: Img): void {
    this.kills += 1;
    playSfx('enemyDeath');
    const { x, y } = e;
    const { kind } = stateOf(e);
    e.destroy();
    this.burst(this.gore[kind], F.deathParticles, x, y);
    this.cameras.main.shake(F.killShake.durationMs, F.killShake.intensity);

    // Anillo expansivo.
    const ring = this.add.circle(x, y, ET[kind].radius, 0xffffff, 0).setStrokeStyle(3, 0xffffff).setDepth(7);
    this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 220, onComplete: () => ring.destroy() });

    this.addScore(ET[kind].scoreValue, x, y);
    this.heal(this.stats.healPerKill);
    if (this.stats.explosionRadius > 0) this.time.delayedCall(U.explosionDelayMs, () => this.explode(x, y));
  }

  /** Daña a los enemigos cercanos; los que mueren explotan a su vez. */
  private explode(x: number, y: number): void {
    if (this.dead) return;
    const R = this.stats.explosionRadius;
    const blast = this.add.circle(x, y, R, C.bullet, 0.3).setStrokeStyle(3, C.bullet).setDepth(2).setScale(0.3);
    this.tweens.add({ targets: blast, scale: 1, alpha: 0, duration: 240, onComplete: () => blast.destroy() });

    // Copia: las muertes modifican el grupo durante el recorrido.
    for (const obj of [...this.enemies.getChildren()]) {
      const e = obj as Img;
      const away = new Phaser.Math.Vector2(e.x - x, e.y - y);
      if (e.active && away.length() <= R + ET[stateOf(e).kind].radius) {
        this.damageEnemy(e, U.explosionDamage, away.normalize());
      }
    }
  }

  private heal(amount: number): void {
    if (this.dead || amount <= 0) return;
    this.health = Math.min(this.stats.maxHealth, this.health + amount);
    this.refreshHud();
  }

  /** Ejecuta el ataque al terminar el aviso. */
  private attack(e: Img, s: EnemyState, time: number): void {
    if (s.kind === 'fast') {
      s.phase = 'attack';
      s.phaseEndsAt = time + ET.fast.lungeMs;
      e.setVelocity(s.aim.x * ET.fast.lungeSpeed, s.aim.y * ET.fast.lungeSpeed);
      return;
    }

    this.recover(s, time);
    if (s.kind === 'tank') {
      this.slam(e);
    } else {
      s.nextAttackAt = time + this.shooterCooldown();
      this.enemyShoot(e, s.aim);
    }
  }

  private slam(e: Img): void {
    const R = ET.tank.slamRadius;
    const ring = this.add.circle(e.x, e.y, R, C.enemies.tank, 0.35).setStrokeStyle(4, 0xffffff).setDepth(2);
    this.tweens.add({ targets: ring, scale: 1.1, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
    this.cameras.main.shake(F.slamShake.durationMs, F.slamShake.intensity);
    if (Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) <= R) {
      this.hurtPlayer(ET.tank.slamDamage, e);
    }
  }

  private enemyShoot(e: Img, aim: Phaser.Math.Vector2): void {
    const S = ET.shooter;
    this.fireEnemyBullet(e.x + aim.x * S.radius, e.y + aim.y * S.radius, aim, S.bulletSpeed, S.bulletDamage);
  }

  private fireEnemyBullet(x: number, y: number, dir: Phaser.Math.Vector2, speed: number, damage: number): void {
    const b = this.enemyBullets.get(x, y) as Img | null;
    if (!b) return;
    b.enableBody(true, x, y, true, true);
    b.setCircle(ET.shooter.bulletRadius);
    b.setDepth(4);
    b.setData('damage', damage);
    b.setVelocity(dir.x * speed, dir.y * speed);
  }

  private clearEnemyBullets(): void {
    for (const b of this.enemyBullets.getChildren()) if (b.active) this.killBullet(b as Img);
  }

  private shooterCooldown(): number {
    return Phaser.Math.Between(ET.shooter.cooldownMs.min, ET.shooter.cooldownMs.max);
  }

  private onPlayerTouched(e: Img): void {
    if (!e.active) return;
    if (!this.hurtPlayer(ET[stateOf(e).kind].contactDamage, e)) return;
    const away = new Phaser.Math.Vector2(e.x - this.player.x, e.y - this.player.y).normalize();
    (e.body as Phaser.Physics.Arcade.Body).velocity.add(away.scale(P.knockbackOnHit));
  }

  private onPlayerShot(b: Img): void {
    if (!b.active) return;
    this.hurtPlayer(b.getData('damage') as number, b);
    this.killBullet(b);
  }

  /** Daña y empuja al jugador lejos de `from`. Devuelve false si era invulnerable. */
  private hurtPlayer(damage: number, from: { x: number; y: number }): boolean {
    if (this.dead || this.clock < this.invulnerableUntil) return false;

    this.health = Math.max(0, this.health - damage);
    this.invulnerableUntil = this.clock + P.invulnerableMs;

    const away = new Phaser.Math.Vector2(this.player.x - from.x, this.player.y - from.y).normalize();
    (this.player.body as Phaser.Physics.Arcade.Body).velocity.add(away.scale(P.knockbackOnHit));

    this.player.setTintFill(0xff4d4d);
    this.time.delayedCall(90, () => this.player.clearTint());
    this.burst(this.playerBits, 10, this.player.x, this.player.y);
    this.cameras.main.shake(F.playerHurtShake.durationMs, F.playerHurtShake.intensity);
    this.cameras.main.flash(120, 255, 60, 60, true);
    this.refreshHud();

    if (this.health <= 0) this.die();
    else playSfx('playerHurt');
    return true;
  }

  private die(): void {
    playSfx('playerDeath');
    this.dead = true;
    this.warnings.clear();
    this.physics.world.pause();
    this.burst(this.playerBits, 40, this.player.x, this.player.y);
    this.player.setVisible(false);
    this.cameras.main.shake(400, 0.02);
    const result: GameResult = { score: this.score, wave: this.wave, kills: this.kills, timeMs: this.clock };
    this.time.delayedCall(900, () => {
      this.cameras.main.fadeOut(300);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
        this.scene.start('GameOver', result),
      );
    });
  }

  private killBullet(b: Img): void {
    b.disableBody(true, true);
  }

  // ---------------------------------------------------------------- waves

  private startNextWave(): void {
    this.wave += 1;
    this.waveTransition = false;
    this.refreshHud();
    if (this.wave % B.everyNWaves === 0) {
      this.startBossFight(this.wave / B.everyNWaves);
      return;
    }
    this.spawnQueue = this.buildWave(this.wave);
    this.showBanner(`OLEADA ${this.wave}`);

    const G = WV.groups;
    const grouped = this.wave >= G.firstWave;
    const size = grouped ? G.size + Math.floor((this.wave - G.firstWave) / G.wavesPerExtra) : 1;
    this.time.addEvent({
      delay: grouped ? G.intervalMs : WV.spawnIntervalMs,
      startAt: grouped ? G.intervalMs - WV.spawnIntervalMs : 0, // el primer grupo no se hace esperar
      repeat: Math.ceil(this.spawnQueue.length / size) - 1,
      callback: () => {
        if (this.dead) return;
        for (const kind of this.spawnQueue.splice(-size)) this.telegraphSpawn(kind);
      },
    });
  }

  /** Oleada de jefe: aparece solo él. `appearance` es 1 la primera vez. */
  private startBossFight(appearance: number): void {
    this.showBanner('¡PELIGRO!  SE ACERCA EL COLOSO');
    const boss = new Boss(
      this,
      {
        now: () => this.clock,
        player: this.player,
        pillars: PILLAR_RECTS,
        warnings: this.warnings,
        steer: (from, radius) => this.steer(from, radius, 1),
        fireBullet: (x, y, dir, speed, damage) => this.fireEnemyBullet(x, y, dir, speed, damage),
        clearBullets: () => this.clearEnemyBullets(),
        hurtPlayer: (damage, from) => this.hurtPlayer(damage, from),
        burst: (count, x, y) => this.burst(this.sparks, count, x, y),
        onDefeated: (x, y) => {
          this.boss = undefined;
          this.kills += 1;
          this.addScore(B.scoreValue * appearance, x, y);
        },
      },
      appearance,
    );
    this.boss = boss;
    this.physics.add.collider(boss.sprite, this.walls);
    this.physics.add.overlap(boss.sprite, this.bullets, (_s, b) => this.onBulletBoss(b as Img, boss));
    this.physics.add.overlap(this.player, boss.sprite, () => boss.touchPlayer());
  }

  /** Reparte los tipos de la oleada en orden aleatorio; el total no cambia, solo la mezcla. */
  private buildWave(wave: number): EnemyKind[] {
    const total = WV.firstWaveCount + WV.countIncreasePerWave * (wave - 1);
    const countFor = ({ firstWave, wavesPerExtra }: { firstWave: number; wavesPerExtra: number }) =>
      wave < firstWave ? 0 : 1 + Math.floor((wave - firstWave) / wavesPerExtra);
    const specials = (['tank', 'shooter'] as const).flatMap((kind) =>
      Array<EnemyKind>(countFor(WV.specials[kind]) + countFor(WV.extraSpecials)).fill(kind),
    );
    const fast = Array<EnemyKind>(Math.max(0, total - specials.length)).fill('fast');
    return Phaser.Utils.Array.Shuffle([...specials, ...fast]);
  }

  private checkWaveCleared(): void {
    if (this.waveTransition || this.spawnQueue.length > 0 || this.pendingSpawns > 0) return;
    if (this.enemies.countActive(true) > 0 || this.boss) return;

    this.waveTransition = true;
    const bonus = WV.waveClearBonus * this.wave;
    this.addScore(bonus);
    this.showBanner(`¡OLEADA SUPERADA!  +${bonus}`);
    // Sin balas pendientes: nadie debe morir después de ganar ni al volver de la pausa.
    this.clearEnemyBullets();
    this.time.delayedCall(WV.upgradeDelayMs, () => !this.dead && this.offerUpgrades());
  }

  /** Pausa la partida hasta que el jugador elija una mejora. */
  private offerUpgrades(): void {
    const data: UpgradeSceneData = {
      options: rollUpgrades(this.levels),
      levels: this.levels,
      onPick: (upgrade) => {
        this.applyUpgrade(upgrade);
        this.startNextWave();
      },
    };
    this.scene.pause();
    this.scene.launch('Upgrade', data);
  }

  private applyUpgrade(upgrade: Upgrade): void {
    const previousMax = this.stats.maxHealth;
    upgrade.apply(this.stats);
    this.levels[upgrade.id] = (this.levels[upgrade.id] ?? 0) + 1;
    this.heal(this.stats.maxHealth - previousMax);
  }

  /** Muestra un aviso en el punto de aparición y crea el enemigo al terminar. */
  private telegraphSpawn(kind: EnemyKind): void {
    const { radius } = ET[kind];
    const color = C.enemies[kind];
    const { x, y } = this.findSpawnPoint(radius);
    this.pendingSpawns += 1;

    const marker = this.add.circle(x, y, radius * 1.6, color, 0.15).setStrokeStyle(2, color).setDepth(1);
    marker.setScale(1.6);
    this.tweens.add({
      targets: marker,
      scale: 0.6,
      duration: E.spawnTelegraphMs,
      ease: 'Quad.easeIn',
      onComplete: () => {
        marker.destroy();
        this.pendingSpawns -= 1;
        if (!this.dead) this.spawnEnemy(kind, x, y);
      },
    });
  }

  private spawnEnemy(kind: EnemyKind, x: number, y: number): void {
    const T = ET[kind];
    const e = this.physics.add.image(x, y, `enemy-${kind}`);
    this.enemies.add(e);
    const off = e.width / 2 - T.radius;
    e.setCircle(T.radius, off, off);
    e.setDepth(3);
    const state: EnemyState = {
      kind,
      hp: Math.floor(T.baseHealth + T.healthPerWave * (this.wave - 1)),
      side: Math.random() < 0.5 ? -1 : 1,
      phase: 'move',
      phaseEndsAt: 0,
      nextAttackAt: kind === 'shooter' ? this.clock + this.shooterCooldown() : 0,
      nextFlipAt: 0,
      aim: new Phaser.Math.Vector2(),
    };
    e.setData('state', state);
    e.setScale(0.2);
    this.tweens.add({ targets: e, scale: 1, duration: 140, ease: 'Back.easeOut' });
  }

  private findSpawnPoint(radius: number): { x: number; y: number } {
    const m = arena.wallThickness + radius + 6;
    for (let i = 0; i < 40; i++) {
      const x = Phaser.Math.Between(m, arena.width - m);
      const y = Phaser.Math.Between(m, arena.height - m);
      if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) < E.minSpawnDistance) continue;
      const blocked = PILLARS.some(([fx, fy, pw, ph]) => {
        const r = new Phaser.Geom.Rectangle(fx * arena.width - pw / 2 - m, fy * arena.height - ph / 2 - m, pw + m * 2, ph + m * 2);
        return r.contains(x, y);
      });
      if (!blocked) return { x, y };
    }
    // Respaldo: esquina opuesta al jugador.
    return {
      x: this.player.x < arena.width / 2 ? arena.width - m : m,
      y: this.player.y < arena.height / 2 ? arena.height - m : m,
    };
  }

  // ---------------------------------------------------------------- juice & HUD

  /** Explosión de partículas; si se da `angleDeg`, sale en un cono alrededor de esa dirección. */
  private burst(
    emitter: Phaser.GameObjects.Particles.ParticleEmitter,
    count: number,
    x: number,
    y: number,
    angleDeg?: number,
    coneDeg = 360,
  ): void {
    if (angleDeg === undefined) emitter.setEmitterAngle({ min: 0, max: 360 });
    else emitter.setEmitterAngle({ min: angleDeg - coneDeg / 2, max: angleDeg + coneDeg / 2 });
    emitter.explode(count, x, y);
  }

  private hitStop(ms: number): void {
    this.hitStopUntil = this.clock + ms;
    this.physics.world.pause();
  }

  private addScore(points: number, x?: number, y?: number): void {
    this.score += points;
    this.refreshHud();
    this.tweens.add({ targets: this.hud.score, scale: 1.25, duration: 60, yoyo: true });
    if (x !== undefined && y !== undefined) {
      const t = this.add
        .text(x, y, `+${points}`, textStyle(16, C.bullet))
        .setOrigin(0.5)
        .setDepth(15);
      this.tweens.add({ targets: t, y: y - 30, alpha: 0, duration: 550, onComplete: () => t.destroy() });
    }
  }

  private showBanner(text: string): void {
    const b = this.hud.banner;
    this.tweens.killTweensOf(b);
    b.setText(text).setAlpha(0).setScale(0.8);
    this.tweens.add({
      targets: b,
      alpha: 1,
      scale: 1,
      duration: 220,
      ease: 'Back.easeOut',
      hold: 900,
      yoyo: true,
    });
  }

  private refreshHud(): void {
    this.hud.score.setText(`PUNTOS ${this.score}`);
    this.hud.wave.setText(`OLEADA ${this.wave}`);

    const g = this.hud.hpBar.clear();
    const w = 220;
    const h = 14;
    const x = arena.width / 2 - w / 2;
    const y = arena.wallThickness + 12;
    const pct = this.health / this.stats.maxHealth;
    g.fillStyle(C.hpBarBg).fillRect(x, y, w, h);
    g.fillStyle(pct > 0.3 ? C.hpBar : C.hpBarLow).fillRect(x, y, w * pct, h);
    g.lineStyle(2, C.text, 0.8).strokeRect(x, y, w, h);
  }
}
