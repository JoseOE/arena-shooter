import Phaser from 'phaser';
import { BALANCE } from './config/balance';
import { readStorage, writeStorage } from './storage';

const { audio: A } = BALANCE;

export type SfxName = keyof typeof A.sfx;

/** Una capa de un efecto: un tono o ruido filtrado que barre de `from` a `to` Hz. */
interface SfxLayer {
  wave: OscillatorType | 'noise';
  from: number;
  to: number;
  ms: number;
  gain: number;
  delayMs?: number;
}

const SFX: Record<SfxName, { minGapMs: number; layers: readonly SfxLayer[] }> = A.sfx;
const SETTINGS_KEY = 'arena-shooter-audio';

interface Bus {
  ctx: AudioContext;
  input: AudioNode;
  noise: AudioBuffer;
}

let bus: Bus | undefined;
const lastPlayedAt: Partial<Record<SfxName, number>> = {};

/** Prepara efectos, música y controles. Todo pasa por el volumen general de Phaser. */
export function initAudio(game: Phaser.Game): void {
  const { sound } = game;
  setupControls(sound);
  // Sin Web Audio el juego sigue, pero en silencio.
  if (!(sound instanceof Phaser.Sound.WebAudioSoundManager)) return;

  const ctx = sound.context;
  // El compresor evita que se sature cuando coinciden muchos efectos.
  const input = ctx.createDynamicsCompressor();
  input.connect(sound.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  bus = { ctx, input, noise };
  void startMusic(ctx, sound.destination);
}

// ---------------------------------------------------------------- efectos

export function playSfx(name: SfxName): void {
  // Antes del primer clic o tecla el navegador bloquea el audio: no acumular efectos.
  if (!bus || bus.ctx.state !== 'running') return;
  const { ctx, input, noise } = bus;
  const now = ctx.currentTime;
  const { layers, minGapMs } = SFX[name];
  if (now - (lastPlayedAt[name] ?? -Infinity) < minGapMs / 1000) return;
  lastPlayedAt[name] = now;

  // La misma variación para todas las capas, para no desafinar los acordes.
  const pitch = 1 + Phaser.Math.FloatBetween(-A.pitchVariation, A.pitchVariation);

  for (const layer of layers) {
    const start = now + (layer.delayMs ?? 0) / 1000;
    const end = start + layer.ms / 1000;

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(layer.gain * A.sfxVolume, start + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    envelope.connect(input);

    let source: AudioScheduledSourceNode;
    let frequency: AudioParam;
    if (layer.wave === 'noise') {
      const buffer = ctx.createBufferSource();
      buffer.buffer = noise;
      buffer.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      buffer.connect(filter).connect(envelope);
      source = buffer;
      frequency = filter.frequency;
    } else {
      const oscillator = ctx.createOscillator();
      oscillator.type = layer.wave;
      oscillator.connect(envelope);
      source = oscillator;
      frequency = oscillator.frequency;
    }
    frequency.setValueAtTime(layer.from * pitch, start);
    frequency.exponentialRampToValueAtTime(layer.to * pitch, end);
    source.start(start);
    source.stop(end);
  }
}

// ---------------------------------------------------------------- música

/** Carga la música en segundo plano. Si falta o está dañada, el juego sigue sin ella. */
async function startMusic(ctx: AudioContext, destination: AudioNode): Promise<void> {
  try {
    const response = await fetch(A.musicUrl);
    // Vite responde con la página del juego (200, text/html) si el archivo no existe.
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || type.startsWith('text/')) throw new Error('no existe el archivo');

    const source = ctx.createBufferSource();
    source.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = A.musicVolume;
    source.connect(gain).connect(destination);
    source.start();
  } catch (error) {
    console.info(`Sin música (${A.musicUrl}):`, error instanceof Error ? error.message : error);
  }
}

// ---------------------------------------------------------------- volumen y silencio

/** Ajustes actuales; para cambiarlos, usar las funciones de abajo. */
export const audioSettings = loadSettings();
/** Aplica y guarda los ajustes. Se define al iniciar el audio. */
let applySettings = (): void => {};

function loadSettings(): { volume: number; muted: boolean } {
  try {
    const saved = JSON.parse(readStorage(SETTINGS_KEY) ?? '{}');
    const volume = Number(saved.volume ?? A.defaultVolume);
    return { volume: Number.isFinite(volume) ? Phaser.Math.Clamp(volume, 0, 1) : A.defaultVolume, muted: saved.muted === true };
  } catch {
    return { volume: A.defaultVolume, muted: false };
  }
}

export function toggleMute(): void {
  audioSettings.muted = !audioSettings.muted;
  applySettings();
}

function setVolume(volume: number): void {
  audioSettings.volume = Phaser.Math.Clamp(volume, 0, 1);
  audioSettings.muted = false;
  applySettings();
}

export function changeVolume(direction: -1 | 1): void {
  setVolume(audioSettings.volume + direction * A.volumeStep);
}

/** Botón y deslizador de index.html, más las teclas M, + y -. */
function setupControls(sound: Phaser.Game['sound']): void {
  const panel = document.querySelector<HTMLElement>('#audio')!;
  const button = panel.querySelector('button')!;
  const slider = panel.querySelector('input')!;

  applySettings = () => {
    const { volume, muted } = audioSettings;
    sound.volume = volume;
    sound.mute = muted;
    slider.value = String(Math.round(volume * 100));
    panel.classList.toggle('muted', muted);
    button.setAttribute('aria-pressed', String(muted));
    writeStorage(SETTINGS_KEY, JSON.stringify(audioSettings));
  };

  // Que usar el control no cuente como clic de disparo ni se quede con el teclado.
  panel.addEventListener('mousedown', (e) => e.stopPropagation());
  button.addEventListener('click', () => {
    toggleMute();
    button.blur();
  });
  slider.addEventListener('input', () => setVolume(Number(slider.value) / 100));
  slider.addEventListener('change', () => slider.blur());

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM' && !e.repeat) toggleMute();
    else if (e.key === '+') changeVolume(1);
    else if (e.key === '-') changeVolume(-1);
  });
  applySettings();
}
