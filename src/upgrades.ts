import Phaser from 'phaser';
import { BALANCE } from './config/balance';

const { player: P, weapon: W, upgrades: U, colors: C } = BALANCE;

/** Valores del jugador que cambian con las mejoras. Se crean de nuevo en cada partida. */
export interface PlayerStats {
  maxHealth: number;
  speed: number;
  fireRateMs: number;
  bulletDamage: number;
  bulletsPerShot: number;
  bounces: number;
  pierces: number;
  healPerKill: number;
  /** 0 = todavía no tiene dash. */
  dashCooldownMs: number;
  /** 0 = los enemigos no explotan. */
  explosionRadius: number;
}

export const createStats = (): PlayerStats => ({
  maxHealth: P.maxHealth,
  speed: P.speed,
  fireRateMs: W.fireRateMs,
  bulletDamage: W.bulletDamage,
  bulletsPerShot: 1,
  bounces: 0,
  pierces: 0,
  healPerKill: 0,
  dashCooldownMs: 0,
  explosionRadius: 0,
});

export interface Upgrade {
  id: keyof typeof U.maxStacks;
  name: string;
  description: string;
  color: number;
  /** Se llama una vez por cada nivel, así que debe sumar o multiplicar, no asignar. */
  apply(stats: PlayerStats): void;
}

const percent = (multiplier: number) => Math.round(Math.abs(multiplier - 1) * 100);

/** Amarillo: armas. Azul: movimiento. Verde: vida. */
export const UPGRADES: readonly Upgrade[] = [
  {
    id: 'multishot',
    name: 'Disparo triple',
    description: `+${U.multishotBullets} balas laterales por disparo, con ${percent(U.multishotSideDamage)}% menos daño`,
    color: C.bullet,
    apply: (s) => (s.bulletsPerShot += U.multishotBullets),
  },
  {
    id: 'bounce',
    name: 'Balas rebotantes',
    description: `Las balas rebotan +${U.bounces} vez en los muros`,
    color: C.bullet,
    apply: (s) => (s.bounces += U.bounces),
  },
  {
    id: 'pierce',
    name: 'Balas perforantes',
    description: `Las balas atraviesan +${U.pierces} enemigo`,
    color: C.bullet,
    apply: (s) => (s.pierces += U.pierces),
  },
  {
    id: 'fireRate',
    name: 'Más cadencia',
    description: `${percent(U.fireRateMultiplier)}% menos espera entre disparos`,
    color: C.bullet,
    apply: (s) => (s.fireRateMs *= U.fireRateMultiplier),
  },
  {
    id: 'damage',
    name: 'Más daño',
    description: `+${percent(1 + U.damage / W.bulletDamage)}% del daño base por bala`,
    color: C.bullet,
    apply: (s) => (s.bulletDamage += U.damage),
  },
  {
    id: 'explosion',
    name: 'Muerte explosiva',
    description: 'Los enemigos explotan al morir y dañan a los cercanos. Más radio por nivel',
    color: C.bullet,
    apply: (s) => (s.explosionRadius += s.explosionRadius === 0 ? U.explosionRadius : U.explosionRadiusExtra),
  },
  {
    id: 'speed',
    name: 'Más velocidad',
    description: `Te mueves ${percent(U.speedMultiplier)}% más rápido`,
    color: C.player,
    apply: (s) => (s.speed *= U.speedMultiplier),
  },
  {
    id: 'dash',
    name: 'Dash',
    description: `ESPACIO: impulso invulnerable. Cada nivel extra recarga ${percent(U.dashCooldownMultiplier)}% más rápido`,
    color: C.player,
    apply: (s) =>
      (s.dashCooldownMs = s.dashCooldownMs === 0 ? U.dashCooldownMs : s.dashCooldownMs * U.dashCooldownMultiplier),
  },
  {
    id: 'lifesteal',
    name: 'Robo de vida',
    description: `Recuperas +${U.healPerKill} de vida por enemigo eliminado, y poco a poco al herir al jefe`,
    color: C.hpBar,
    apply: (s) => (s.healPerKill += U.healPerKill),
  },
  {
    id: 'maxHealth',
    name: 'Más vida',
    description: `+${U.maxHealth} de vida máxima, y te cura lo mismo`,
    color: C.hpBar,
    apply: (s) => (s.maxHealth += U.maxHealth),
  },
];

/** Nivel actual de cada mejora en la partida. */
export type UpgradeLevels = Partial<Record<Upgrade['id'], number>>;

/** Opciones al azar, sin repetir y sin las que ya están al máximo. */
export function rollUpgrades(levels: UpgradeLevels): Upgrade[] {
  const available = UPGRADES.filter((u) => (levels[u.id] ?? 0) < U.maxStacks[u.id]);
  return Phaser.Utils.Array.Shuffle(available).slice(0, U.optionsPerWave);
}
