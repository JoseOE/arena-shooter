import Phaser from 'phaser';
import { BALANCE } from '../config/balance';

const { arena, player: P, weapon: W, enemy: E, waves: WV, feel: F, colors: C } = BALANCE;

type Img = Phaser.Physics.Arcade.Image;

const PILLARS = arena.pillars;

export class GameScene extends Phaser.Scene {
  private player!: Img;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private bullets!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.Physics.Arcade.Group;
  private keys!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;

  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private gore!: Phaser.GameObjects.Particles.ParticleEmitter;
  private playerBits!: Phaser.GameObjects.Particles.ParticleEmitter;
  private muzzleFlash!: Phaser.GameObjects.Image;

  private hud!: {
    score: Phaser.GameObjects.Text;
    wave: Phaser.GameObjects.Text;
    hpBar: Phaser.GameObjects.Graphics;
    banner: Phaser.GameObjects.Text;
  };

  // Estado (se reinicia en create, ya que la escena se reutiliza al reiniciar)
  private health = 0;
  private score = 0;
  private wave = 0;
  private toSpawn = 0;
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
    this.health = P.maxHealth;
    this.score = 0;
    this.wave = 0;
    this.toSpawn = 0;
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

  update(time: number, delta: number): void {
    // Hit-stop: congelar la física unos milisegundos para dar peso a los golpes.
    if (this.physics.world.isPaused) {
      if (time < this.hitStopUntil || this.dead) return;
      this.physics.world.resume();
    }
    if (this.dead) return;

    const dt = delta / 1000;
    this.updatePlayer(time, dt);
    this.updateEnemies();
    this.updateBullets(time);
    this.checkWaveCleared();
  }

  // ---------------------------------------------------------------- setup

  /** Genera todas las texturas con figuras geométricas (sin assets externos). */
  private makeTextures(): void {
    if (this.textures.exists('player')) return;
    const g = this.add.graphics();

    // Jugador: círculo + cañón apuntando a la derecha (rotación 0).
    const ps = 48;
    g.fillStyle(C.playerGun).fillRect(ps / 2, ps / 2 - 4, W.muzzleOffset, 8);
    g.fillStyle(C.player).fillCircle(ps / 2, ps / 2, P.radius);
    g.lineStyle(2, 0xffffff, 0.6).strokeCircle(ps / 2, ps / 2, P.radius - 3);
    g.generateTexture('player', ps, ps);
    g.clear();

    // Enemigo: rombo.
    const es = E.radius * 2 + 6;
    const c = es / 2;
    g.fillStyle(C.enemy).fillPoints(
      [
        new Phaser.Geom.Point(c, 0),
        new Phaser.Geom.Point(es, c),
        new Phaser.Geom.Point(c, es),
        new Phaser.Geom.Point(0, c),
      ],
      true,
    );
    g.fillStyle(0x000000, 0.35).fillCircle(c, c, E.radius * 0.4);
    g.generateTexture('enemy', es, es);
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

  private drawFloor(): void {
    const g = this.add.graphics().setDepth(-10);
    g.lineStyle(1, C.floorGrid, 1);
    for (let x = 0; x <= arena.width; x += 40) g.lineBetween(x, 0, x, arena.height);
    for (let y = 0; y <= arena.height; y += 40) g.lineBetween(0, y, arena.width, y);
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
    this.gore = this.add
      .particles(0, 0, 'particle', {
        ...base,
        lifespan: { min: 250, max: 600 },
        speed: { min: 80, max: 360 },
        scale: { start: 1.4, end: 0 },
        rotate: { min: 0, max: 360 },
        tint: [C.enemy, C.enemyDeath, 0xffffff],
      })
      .setDepth(8);
    this.playerBits = this.add
      .particles(0, 0, 'particle', {
        ...base,
        lifespan: { min: 300, max: 800 },
        speed: { min: 60, max: 300 },
        tint: [C.player, 0xffffff],
      })
      .setDepth(8);

    this.muzzleFlash = this.add.image(0, 0, 'muzzle').setDepth(6).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
  }

  private createHud(): void {
    const style = { fontFamily: 'monospace', fontSize: '20px', color: '#e8f6ff' };
    const t = arena.wallThickness;
    this.hud = {
      score: this.add.text(t + 12, t + 8, '', style).setDepth(20),
      wave: this.add.text(arena.width - t - 12, t + 8, '', style).setOrigin(1, 0).setDepth(20),
      hpBar: this.add.graphics().setDepth(20),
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
    }) as GameScene['keys'];
    this.input.mouse?.disableContextMenu();
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.enemies, this.walls);
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.overlap(this.bullets, this.walls, (b) => this.onBulletWall(b as Img));
    this.physics.add.overlap(this.bullets, this.enemies, (b, e) => this.onBulletEnemy(b as Img, e as Img));
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.onPlayerTouched(e as Img));
  }

  // ---------------------------------------------------------------- loop

  private updatePlayer(time: number, dt: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const ix = (this.keys.right.isDown ? 1 : 0) - (this.keys.left.isDown ? 1 : 0);
    const iy = (this.keys.down.isDown ? 1 : 0) - (this.keys.up.isDown ? 1 : 0);
    const input = new Phaser.Math.Vector2(ix, iy).normalize();
    const target = input.clone().scale(P.speed);
    const rate = (input.lengthSq() > 0 ? P.acceleration : P.drag) * dt;

    // Acercar la velocidad actual a la deseada (permite que retroceso y empujones decaigan suavemente).
    const v = body.velocity.clone();
    const diff = target.subtract(v);
    if (diff.length() <= rate) v.add(diff);
    else v.add(diff.normalize().scale(rate));
    body.setVelocity(v.x, v.y);

    const pointer = this.input.activePointer;
    this.player.rotation = Phaser.Math.Angle.Between(this.player.x, this.player.y, pointer.worldX, pointer.worldY);

    if (pointer.leftButtonDown() && time - this.lastShotAt >= W.fireRateMs) {
      this.shoot(time);
    }

    // Parpadeo durante la invulnerabilidad.
    this.player.setAlpha(time < this.invulnerableUntil ? (Math.floor(time / 60) % 2 ? 0.35 : 1) : 1);
  }

  private updateEnemies(): void {
    const speed = Math.min(E.baseSpeed + E.speedPerWave * (this.wave - 1), E.maxSpeed);
    for (const obj of this.enemies.getChildren()) {
      const e = obj as Img;
      if (!e.active) continue;
      // Pequeño suavizado para que los empujones de las balas se noten.
      const body = e.body as Phaser.Physics.Arcade.Body;
      const desired = this.steer(e).scale(speed);
      body.velocity.lerp(desired, E.steerLerp);
      e.rotation += 0.04;
    }
  }

  /** Dirección hacia el jugador, rodeando los pilares que estén en el camino. */
  private steer(e: Img): Phaser.Math.Vector2 {
    const toPlayer = new Phaser.Math.Vector2(this.player.x - e.x, this.player.y - e.y);
    const dir = toPlayer.clone().normalize();
    for (const [fx, fy, pw, ph] of PILLARS) {
      const away = new Phaser.Math.Vector2(e.x - fx * arena.width, e.y - fy * arena.height);
      const reach = Math.max(pw, ph) / 2 + E.radius + E.avoidMargin;
      const dist = away.length();
      if (dist > reach || dist === 0) continue;
      away.normalize();
      // Solo si el pilar está delante (entre el enemigo y el jugador).
      if (dir.dot(away) > -0.2) continue;
      // Tangente: el lado que acerca al jugador; desempate estable por enemigo.
      let side = Math.sign(away.x * toPlayer.y - away.y * toPlayer.x);
      if (side === 0) side = e.getData('side') as number;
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
    const angle = this.player.rotation + Phaser.Math.DegToRad(Phaser.Math.FloatBetween(-W.spreadDeg, W.spreadDeg));
    const mx = this.player.x + Math.cos(this.player.rotation) * W.muzzleOffset;
    const my = this.player.y + Math.sin(this.player.rotation) * W.muzzleOffset;

    const b = this.bullets.get(mx, my) as Img | null;
    if (!b) return;
    this.lastShotAt = time;

    b.enableBody(true, mx, my, true, true);
    b.setCircle(W.bulletRadius);
    b.setDepth(4);
    b.setData('dieAt', time + W.bulletLifetimeMs);
    this.physics.velocityFromRotation(angle, W.bulletSpeed, (b.body as Phaser.Physics.Arcade.Body).velocity);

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

  private onBulletWall(b: Img): void {
    if (!b.active) return;
    const v = (b.body as Phaser.Physics.Arcade.Body).velocity;
    this.burst(this.sparks, F.wallSparkParticles, b.x, b.y, Phaser.Math.RadToDeg(Math.atan2(-v.y, -v.x)), 70);
    this.killBullet(b);
  }

  private onBulletEnemy(b: Img, e: Img): void {
    if (!b.active || !e.active) return;
    const v = (b.body as Phaser.Physics.Arcade.Body).velocity.clone().normalize();
    this.killBullet(b);

    const hp = (e.getData('hp') as number) - W.bulletDamage;
    e.setData('hp', hp);

    // Empujón en dirección de la bala.
    const eb = e.body as Phaser.Physics.Arcade.Body;
    eb.velocity.add(v.clone().scale(E.knockbackFromBullet));

    this.burst(this.gore, F.hitParticles, e.x, e.y, Phaser.Math.RadToDeg(Math.atan2(v.y, v.x)), 50);

    if (hp <= 0) {
      this.killEnemy(e);
      return;
    }

    // Destello blanco.
    e.setTintFill(0xffffff);
    this.time.delayedCall(F.hitFlashMs, () => e.active && e.clearTint());
    this.cameras.main.shake(F.hitShake.durationMs, F.hitShake.intensity);
  }

  private killEnemy(e: Img): void {
    const { x, y } = e;
    e.destroy();
    this.burst(this.gore, F.deathParticles, x, y);
    this.cameras.main.shake(F.killShake.durationMs, F.killShake.intensity);
    this.hitStop(F.hitStopMs);

    // Anillo expansivo.
    const ring = this.add.circle(x, y, E.radius, 0xffffff, 0).setStrokeStyle(3, 0xffffff).setDepth(7);
    this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 220, onComplete: () => ring.destroy() });

    this.addScore(E.scoreValue, x, y);
  }

  private onPlayerTouched(e: Img): void {
    if (this.dead || this.time.now < this.invulnerableUntil) return;

    this.health = Math.max(0, this.health - E.contactDamage);
    this.invulnerableUntil = this.time.now + P.invulnerableMs;

    const away = new Phaser.Math.Vector2(this.player.x - e.x, this.player.y - e.y).normalize();
    (this.player.body as Phaser.Physics.Arcade.Body).velocity.add(away.clone().scale(P.knockbackOnHit));
    (e.body as Phaser.Physics.Arcade.Body).velocity.add(away.clone().scale(-P.knockbackOnHit));

    this.player.setTintFill(0xff4d4d);
    this.time.delayedCall(90, () => this.player.clearTint());
    this.burst(this.playerBits, 10, this.player.x, this.player.y);
    this.cameras.main.shake(F.playerHurtShake.durationMs, F.playerHurtShake.intensity);
    this.cameras.main.flash(120, 255, 60, 60, true);
    this.refreshHud();

    if (this.health <= 0) this.die();
  }

  private die(): void {
    this.dead = true;
    this.physics.world.pause();
    this.burst(this.playerBits, 40, this.player.x, this.player.y);
    this.player.setVisible(false);
    this.cameras.main.shake(400, 0.02);
    this.time.delayedCall(900, () => {
      this.cameras.main.fadeOut(300);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
        this.scene.start('GameOver', { score: this.score, wave: this.wave }),
      );
    });
  }

  private killBullet(b: Img): void {
    b.disableBody(true, true);
  }

  // ---------------------------------------------------------------- waves

  private startNextWave(): void {
    this.wave += 1;
    this.toSpawn = WV.firstWaveCount + WV.countIncreasePerWave * (this.wave - 1);
    this.waveTransition = false;
    this.refreshHud();
    this.showBanner(`OLEADA ${this.wave}`);

    this.time.addEvent({
      delay: WV.spawnIntervalMs,
      repeat: this.toSpawn - 1,
      callback: () => {
        if (this.dead) return;
        this.toSpawn -= 1;
        this.telegraphSpawn();
      },
    });
  }

  private checkWaveCleared(): void {
    if (this.waveTransition || this.toSpawn > 0 || this.pendingSpawns > 0) return;
    if (this.enemies.countActive(true) > 0) return;

    this.waveTransition = true;
    const bonus = WV.waveClearBonus * this.wave;
    this.addScore(bonus);
    this.showBanner(`¡OLEADA SUPERADA!  +${bonus}`);
    this.time.delayedCall(WV.timeBetweenWavesMs, () => !this.dead && this.startNextWave());
  }

  /** Muestra un aviso en el punto de aparición y crea el enemigo al terminar. */
  private telegraphSpawn(): void {
    const { x, y } = this.findSpawnPoint();
    this.pendingSpawns += 1;

    const marker = this.add.circle(x, y, E.radius * 1.6, C.spawnWarning, 0.15).setStrokeStyle(2, C.spawnWarning).setDepth(1);
    marker.setScale(1.6);
    this.tweens.add({
      targets: marker,
      scale: 0.6,
      duration: E.spawnTelegraphMs,
      ease: 'Quad.easeIn',
      onComplete: () => {
        marker.destroy();
        this.pendingSpawns -= 1;
        if (!this.dead) this.spawnEnemy(x, y);
      },
    });
  }

  private spawnEnemy(x: number, y: number): void {
    const e = this.physics.add.image(x, y, 'enemy');
    this.enemies.add(e);
    const off = e.width / 2 - E.radius;
    e.setCircle(E.radius, off, off);
    e.setDepth(3);
    e.setData('side', Math.random() < 0.5 ? -1 : 1);
    e.setData('hp', E.baseHealth + Math.floor((this.wave - 1) / E.healthEveryNWaves));
    e.setScale(0.2);
    this.tweens.add({ targets: e, scale: 1, duration: 140, ease: 'Back.easeOut' });
  }

  private findSpawnPoint(): { x: number; y: number } {
    const m = arena.wallThickness + E.radius + 6;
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
    this.hitStopUntil = this.time.now + ms;
    this.physics.world.pause();
  }

  private addScore(points: number, x?: number, y?: number): void {
    this.score += points;
    this.refreshHud();
    this.tweens.add({ targets: this.hud.score, scale: 1.25, duration: 60, yoyo: true });
    if (x !== undefined && y !== undefined) {
      const t = this.add
        .text(x, y, `+${points}`, { fontFamily: 'monospace', fontSize: '16px', color: '#fff27a' })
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
    const pct = this.health / P.maxHealth;
    g.fillStyle(C.hpBarBg).fillRect(x, y, w, h);
    g.fillStyle(pct > 0.3 ? C.hpBar : C.hpBarLow).fillRect(x, y, w * pct, h);
    g.lineStyle(2, 0xe8f6ff, 0.8).strokeRect(x, y, w, h);
  }
}
