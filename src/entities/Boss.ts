import Phaser from 'phaser';
import { playSfx } from '../audio';
import { BALANCE } from '../config/balance';
import { smoothing } from '../smoothing';
import { textStyle } from '../ui';

const { arena, boss: B, feel: F, colors: C } = BALANCE;

type Point = { x: number; y: number };
type AttackName = 'charge' | 'ring' | 'rain';

/** Siempre en el mismo orden, para que se pueda aprender. */
const ATTACK_ORDER: readonly AttackName[] = ['charge', 'ring', 'rain'];

/** Lo que el jefe necesita de la escena. */
export interface BossHost {
  /** Reloj de la partida: se detiene con la pausa. */
  now(): number;
  player: Phaser.Physics.Arcade.Image;
  pillars: readonly Phaser.Geom.Rectangle[];
  /** Se borra en cada frame antes de actualizar al jefe. */
  warnings: Phaser.GameObjects.Graphics;
  steer(from: Phaser.Physics.Arcade.Image, radius: number): Phaser.Math.Vector2;
  fireBullet(x: number, y: number, dir: Phaser.Math.Vector2, speed: number, damage: number): void;
  clearBullets(): void;
  hurtPlayer(damage: number, from: Point): boolean;
  burst(count: number, x: number, y: number): void;
  onDefeated(x: number, y: number): void;
}

type State =
  | 'entering'
  | 'rest'
  | 'chargeWindup'
  | 'charging'
  | 'ringWindup'
  | 'rain'
  | 'enraging'
  | 'dying';

interface RainMark extends Point {
  startAt: number;
  explodeAt: number;
}

export class Boss {
  readonly sprite: Phaser.Physics.Arcade.Image;

  private readonly maxHealth: number;
  private readonly damageScale: number;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private health: number;
  /** Fracción visible de la barra: se llena durante la entrada. */
  private barFill = { value: 0 };
  private enraged = false;

  private state: State = 'entering';
  private stateEndsAt = Infinity;
  private nextAttack = 0;
  /** Embestidas o anillos que faltan en el ataque actual. */
  private repeatsLeft = 0;
  private windupMs = 0;
  private aim = new Phaser.Math.Vector2(1, 0);
  private chargeDistance = 0;
  private ringAngle = 0;
  private marks: RainMark[] = [];
  private marksLeft = 0;
  private nextMarkAt = 0;
  private lastFlashAt = 0;

  /** `appearance` empieza en 1 y hace más difícil cada aparición. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: BossHost,
    private readonly appearance: number,
  ) {
    this.maxHealth = Math.round(B.health * B.healthGrowth ** (appearance - 1));
    this.damageScale = B.damageGrowth ** (appearance - 1);
    this.health = this.maxHealth;

    this.sprite = scene.physics.add.image(0, 0, 'boss').setDepth(3).setVisible(false);
    const off = this.sprite.width / 2 - B.radius;
    this.sprite.setCircle(B.radius, off, off);
    this.sprite.disableBody(false, true);

    this.bar = scene.add.graphics().setDepth(20);
    this.label = scene.add
      .text(arena.width / 2, arena.height - arena.wallThickness - 40, `COLOSO  NIVEL ${appearance}`, textStyle(16))
      .setFontStyle('bold')
      .setOrigin(0.5)
      .setDepth(20);

    this.enter();
  }

  // ---------------------------------------------------------------- entrada, daño y muerte

  /** Alarma roja, sombra en el suelo y caída desde arriba. No hace daño, solo empuja. */
  private enter(): void {
    playSfx('bossAlarm');
    const { scene, sprite } = this;
    const x = arena.width * B.spawn[0];
    const y = arena.height * B.spawn[1];

    const alarm = scene.add.rectangle(arena.width / 2, arena.height / 2, arena.width, arena.height, C.bossAlarm, 1);
    alarm.setDepth(19).setAlpha(0);
    scene.tweens.add({
      targets: alarm,
      alpha: 0.22,
      duration: B.entranceMs / 6,
      yoyo: true,
      repeat: 2,
      onComplete: () => alarm.destroy(),
    });

    const shadow = scene.add.circle(x, y, B.radius * 1.3, 0x000000, 0.6).setStrokeStyle(2, C.bossAlarm).setScale(0.1);
    scene.tweens.add({ targets: shadow, scale: 1, duration: B.entranceMs });
    scene.tweens.add({ targets: this.barFill, value: 1, duration: B.entranceMs });

    sprite.setPosition(x, -B.radius * 3).setVisible(true).setScale(1.8);
    scene.tweens.add({
      targets: sprite,
      y,
      scale: 1,
      delay: B.entranceMs - B.fallMs,
      duration: B.fallMs,
      ease: 'Quad.easeIn',
      onComplete: () => {
        shadow.destroy();
        sprite.enableBody(true, x, y, true, true);
        this.shockwave();
        this.setState('rest', this.host.now() + B.restMs);
      },
    });
  }

  /** Onda que empuja al jugador sin dañarlo. */
  private shockwave(): void {
    playSfx('bossRoar');
    const { x, y } = this.sprite;
    const { player } = this.host;
    const ring = this.scene.add.circle(x, y, B.pushRadius, C.bossAlarm, 0.2).setStrokeStyle(5, 0xffffff).setScale(0.2);
    this.scene.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    this.scene.cameras.main.shake(F.bossShake.durationMs, F.bossShake.intensity);
    this.host.burst(F.bossParticles, x, y);

    const away = new Phaser.Math.Vector2(player.x - x, player.y - y);
    if (away.length() > B.pushRadius) return;
    if (away.length() === 0) away.set(0, 1);
    (player.body as Phaser.Physics.Arcade.Body).velocity.add(away.normalize().scale(B.pushSpeed));
  }

  /** Devuelve false si es inmune en este momento. */
  takeDamage(amount: number): boolean {
    if (this.state === 'entering' || this.state === 'enraging' || this.state === 'dying') return false;
    const half = this.maxHealth * B.enrageAt;
    this.health -= amount;

    if (!this.enraged && this.health <= half) {
      // No bajar de la mitad: así la segunda fase nunca se salta por exceso de daño.
      this.health = half;
      this.enrage();
      return true;
    }
    if (this.health <= 0) {
      this.die();
      return true;
    }

    // Destello espaciado: con mucha cadencia el jefe quedaría blanco todo el tiempo.
    const now = this.host.now();
    if (now - this.lastFlashAt < F.hitFlashMs * 3) return true;
    this.lastFlashAt = now;
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(F.hitFlashMs, () => this.sprite.active && this.sprite.clearTint());
    return true;
  }

  /** A mitad de vida: interrumpe su ataque, ruge (invulnerable) y cambia de aspecto. */
  private enrage(): void {
    this.enraged = true;
    this.marks = [];
    this.marksLeft = 0;
    this.host.clearBullets();
    this.sprite.setVelocity(0, 0).clearTint().setTexture('boss-enraged');
    this.scene.tweens.add({ targets: this.sprite, scale: 1.2, duration: B.enrageMs / 6, yoyo: true, repeat: 2 });
    this.shockwave();
    this.setState('enraging', this.host.now() + B.enrageMs);
  }

  private die(): void {
    playSfx('bossDeath');
    this.health = 0;
    this.marks = [];
    this.host.clearBullets();
    this.sprite.disableBody(false, false);
    this.setState('dying', Infinity);

    const { x, y } = this.sprite;
    const steps = F.bossDeathBursts;
    this.scene.tweens.add({ targets: this.sprite, angle: '+=360', scale: 0.6, duration: F.bossDeathMs });
    this.scene.time.addEvent({
      delay: F.bossDeathMs / steps,
      repeat: steps - 1,
      callback: () => {
        const r = B.radius;
        this.host.burst(F.bossParticles / 2, x + Phaser.Math.Between(-r, r), y + Phaser.Math.Between(-r, r));
        this.scene.cameras.main.shake(F.killShake.durationMs, F.killShake.intensity);
      },
    });
    this.scene.time.delayedCall(F.bossDeathMs + 50, () => {
      this.host.burst(F.bossParticles * 2, x, y);
      this.scene.cameras.main.shake(F.bossShake.durationMs, F.bossShake.intensity);
      this.sprite.destroy();
      this.bar.destroy();
      this.label.destroy();
      this.host.onDefeated(x, y);
    });
  }

  touchPlayer(): void {
    const damage = this.state === 'charging' ? B.charge.damage : B.contactDamage;
    this.host.hurtPlayer(this.scaled(damage), this.sprite);
  }

  // ---------------------------------------------------------------- ciclo de ataques

  /** `dt` en segundos. */
  update(time: number, dt: number): void {
    this.drawBar();
    if (this.state === 'entering' || this.state === 'dying') return;

    const velocity = (this.sprite.body as Phaser.Physics.Arcade.Body).velocity;
    // Mira hacia donde embiste o, si no, hacia el jugador.
    const charging = this.state === 'chargeWindup' || this.state === 'charging';
    const facing = charging ? this.aim.angle() : Phaser.Math.Angle.BetweenPoints(this.sprite, this.host.player);
    this.sprite.rotation = Phaser.Math.Angle.RotateTo(this.sprite.rotation, facing, BALANCE.sprites.turnSpeed * dt);
    const done = time >= this.stateEndsAt;

    switch (this.state) {
      case 'rest':
        // Momento para castigarlo: solo camina hacia el jugador.
        velocity.lerp(this.host.steer(this.sprite, B.radius).scale(B.speed), smoothing(BALANCE.enemy.steerRate, dt));
        if (done) this.startAttack(time);
        break;
      case 'enraging':
        if (done) {
          this.nextAttack = 0;
          this.startAttack(time);
        }
        break;
      case 'chargeWindup':
        if (done) this.launchCharge(time);
        else this.drawCharge(this.progress(time));
        break;
      case 'charging':
        if (done) this.endCharge(time);
        break;
      case 'ringWindup':
        if (done) this.fireRing(time);
        else this.drawRing(this.progress(time));
        break;
      case 'rain':
        this.updateRain(time);
        break;
    }
  }

  private setState(state: State, endsAt: number): void {
    this.state = state;
    this.stateEndsAt = endsAt;
  }

  private startAttack(time: number): void {
    this.sprite.setVelocity(0, 0);
    const attack = ATTACK_ORDER[this.nextAttack];
    this.nextAttack = (this.nextAttack + 1) % ATTACK_ORDER.length;
    // Embestidas y anillos: 1, +1 enfurecido, +1 cada dos apariciones.
    this.repeatsLeft = Math.min(B.maxRepeats, 1 + (this.enraged ? 1 : 0) + Math.floor((this.appearance - 1) / 2));

    if (attack === 'charge') {
      this.aimCharge(time, B.charge.windupMs);
    } else if (attack === 'ring') {
      // Un rayo apunta al jugador: hay que moverse a un hueco.
      this.ringAngle = Phaser.Math.Angle.BetweenPoints(this.sprite, this.host.player);
      this.beginWindup('ringWindup', time, B.ring.windupMs);
    } else {
      this.marksLeft = Math.min(
        B.rain.maxMarks,
        B.rain.marks + B.rain.marksPerAppearance * (this.appearance - 1) + (this.enraged ? B.rain.enragedExtraMarks : 0),
      );
      this.nextMarkAt = time;
      this.setState('rain', Infinity);
    }
  }

  private rest(time: number): void {
    this.setState('rest', time + (this.enraged ? B.enragedRestMs : B.restMs));
  }

  private beginWindup(state: State, time: number, ms: number, minMs = 0): void {
    this.windupMs = Math.max(minMs, ms * this.windupScale());
    this.setState(state, time + this.windupMs);
  }

  private progress(time: number): number {
    return 1 - (this.stateEndsAt - time) / this.windupMs;
  }

  /** Avisos más cortos en cada aparición y al enfurecerse, con un mínimo esquivable. */
  private windupScale(): number {
    const scale = B.windupGrowth ** (this.appearance - 1) * (this.enraged ? B.enragedWindupScale : 1);
    return Math.max(B.minWindupScale, scale);
  }

  private scaled(damage: number): number {
    return Math.round(damage * this.damageScale);
  }

  // ---------------------------------------------------------------- 1. embestida

  private aimCharge(time: number, windupMs: number): void {
    const { player } = this.host;
    this.aim.set(player.x - this.sprite.x, player.y - this.sprite.y).normalize();
    this.chargeDistance = this.freeDistance(this.aim);
    this.beginWindup('chargeWindup', time, windupMs, B.charge.minWindupMs);
  }

  /** Distancia que puede recorrer antes de chocar con un muro o un pilar. */
  private freeDistance(dir: Phaser.Math.Vector2): number {
    const r = B.radius;
    const min = arena.wallThickness + r;
    const circle = new Phaser.Geom.Circle(0, 0, r - 2);
    const step = 6;
    for (let d = step; ; d += step) {
      const x = this.sprite.x + dir.x * d;
      const y = this.sprite.y + dir.y * d;
      circle.setPosition(x, y);
      const outside = x < min || x > arena.width - min || y < min || y > arena.height - min;
      if (outside || this.host.pillars.some((p) => Phaser.Geom.Intersects.CircleToRectangle(circle, p))) return d - step;
    }
  }

  private drawCharge(progress: number): void {
    const { x, y } = this.sprite;
    const g = this.host.warnings;
    const endX = x + this.aim.x * this.chargeDistance;
    const endY = y + this.aim.y * this.chargeDistance;
    g.lineStyle(B.radius * 2, C.bossAlarm, 0.12 + 0.18 * progress).lineBetween(x, y, endX, endY);
    // La franja interior se ensancha hasta llenar el carril justo al salir.
    g.lineStyle(B.radius * 2 * progress, C.bossAlarm, 0.25).lineBetween(x, y, endX, endY);
    g.lineStyle(3, C.bossAlarm, 0.9).strokeCircle(endX, endY, B.radius);
  }

  private launchCharge(time: number): void {
    playSfx('bossAttack');
    this.sprite.setVelocity(this.aim.x * B.charge.speed, this.aim.y * B.charge.speed);
    this.setState('charging', time + (this.chargeDistance / B.charge.speed) * 1000);
  }

  private endCharge(time: number): void {
    this.sprite.setVelocity(0, 0);
    this.scene.cameras.main.shake(F.slamShake.durationMs, F.slamShake.intensity);
    this.host.burst(F.bossParticles / 2, this.sprite.x + this.aim.x * B.radius, this.sprite.y + this.aim.y * B.radius);
    this.repeatsLeft -= 1;
    if (this.repeatsLeft > 0) this.aimCharge(time, B.charge.repeatWindupMs);
    else this.rest(time);
  }

  // ---------------------------------------------------------------- 2. anillo de balas

  private ringBullets(): number {
    return Math.min(B.ring.maxBullets, B.ring.bullets + B.ring.bulletsPerAppearance * (this.appearance - 1));
  }

  private ringDirections(): Phaser.Math.Vector2[] {
    const n = this.ringBullets();
    return Array.from({ length: n }, (_, i) =>
      new Phaser.Math.Vector2().setToPolar(this.ringAngle + (i / n) * Math.PI * 2),
    );
  }

  private drawRing(progress: number): void {
    const { x, y } = this.sprite;
    const g = this.host.warnings;
    const from = B.radius;
    const to = from + B.ring.aimLineLength * progress;
    g.lineStyle(3, C.enemyBullet, 0.3 + 0.6 * progress);
    for (const d of this.ringDirections()) g.lineBetween(x + d.x * from, y + d.y * from, x + d.x * to, y + d.y * to);
    g.lineStyle(3, C.attackWarning, progress).strokeCircle(x, y, B.radius * (1.8 - 0.8 * progress));
  }

  private fireRing(time: number): void {
    playSfx('bossAttack');
    const { x, y } = this.sprite;
    for (const d of this.ringDirections()) {
      this.host.fireBullet(x + d.x * B.radius, y + d.y * B.radius, d, B.ring.bulletSpeed, this.scaled(B.ring.damage));
    }
    this.scene.cameras.main.shake(F.hitShake.durationMs, F.hitShake.intensity);
    this.repeatsLeft -= 1;
    if (this.repeatsLeft <= 0) {
      this.rest(time);
      return;
    }
    // El siguiente anillo sale por los huecos del anterior.
    this.ringAngle += Math.PI / this.ringBullets();
    this.beginWindup('ringWindup', time, B.ring.repeatWindupMs);
  }

  // ---------------------------------------------------------------- 3. lluvia de impactos

  private updateRain(time: number): void {
    if (this.marksLeft > 0 && time >= this.nextMarkAt) {
      this.addMark(time);
      this.marksLeft -= 1;
      this.nextMarkAt = time + B.rain.intervalMs;
    }

    const g = this.host.warnings;
    const R = B.rain.radius;
    const landed = this.marks.filter((m) => time >= m.explodeAt);
    this.marks = this.marks.filter((m) => time < m.explodeAt);
    for (const m of this.marks) {
      const progress = (time - m.startAt) / (m.explodeAt - m.startAt);
      g.fillStyle(C.bossAlarm, 0.12).fillCircle(m.x, m.y, R);
      g.fillStyle(C.bossAlarm, 0.3).fillCircle(m.x, m.y, R * progress);
      g.lineStyle(2, C.bossAlarm, 0.9).strokeCircle(m.x, m.y, R);
    }
    for (const m of landed) this.explodeMark(m);

    if (this.marksLeft === 0 && this.marks.length === 0) this.rest(time);
  }

  /** Cae sobre el jugador; enfurecido, una de cada dos cae hacia donde se dirige. */
  private addMark(time: number): void {
    const { player } = this.host;
    const delayMs = Math.max(B.rain.minDelayMs, B.rain.delayMs * this.windupScale());
    const lead = this.enraged && this.marksLeft % 2 === 0 ? delayMs / 1000 : 0;
    const v = (player.body as Phaser.Physics.Arcade.Body).velocity;
    const m = arena.wallThickness;
    this.marks.push({
      x: Phaser.Math.Clamp(player.x + v.x * lead, m, arena.width - m),
      y: Phaser.Math.Clamp(player.y + v.y * lead, m, arena.height - m),
      startAt: time,
      explodeAt: time + delayMs,
    });
  }

  private explodeMark(m: RainMark): void {
    playSfx('bossAttack');
    const blast = this.scene.add.circle(m.x, m.y, B.rain.radius, C.bossAlarm, 0.5).setStrokeStyle(4, 0xffffff).setDepth(2);
    this.scene.tweens.add({ targets: blast, scale: 1.1, alpha: 0, duration: 240, onComplete: () => blast.destroy() });
    this.scene.cameras.main.shake(F.killShake.durationMs, F.killShake.intensity);
    const { player } = this.host;
    if (Phaser.Math.Distance.BetweenPoints(m, player) <= B.rain.radius) {
      this.host.hurtPlayer(this.scaled(B.rain.damage), m);
    }
  }

  // ---------------------------------------------------------------- barra de vida

  private drawBar(): void {
    const w = 520;
    const h = 14;
    const x = arena.width / 2 - w / 2;
    const y = arena.height - arena.wallThickness - 26;
    const pct = (this.health / this.maxHealth) * this.barFill.value;
    const g = this.bar.clear();
    g.fillStyle(C.hpBarBg).fillRect(x, y, w, h);
    g.fillStyle(this.enraged ? C.bossEnraged : C.bossBar).fillRect(x, y, w * pct, h);
    // Marca del punto en que se enfurece.
    g.fillStyle(0xffffff, 0.8).fillRect(x + w * B.enrageAt - 1, y, 2, h);
    g.lineStyle(2, C.text, 0.8).strokeRect(x, y, w, h);
  }
}
