/** Datos guardados en el navegador. Si el almacenamiento está bloqueado, el juego sigue sin guardar. */
const BEST_KEY = 'arena-shooter-best';
const SHAKE_KEY = 'arena-shooter-shake';

export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin espacio o bloqueado: no vale la pena interrumpir la partida.
  }
}

export const getBestScore = (): number => Number(readStorage(BEST_KEY)) || 0;

/** Guarda el puntaje si supera al mejor. Devuelve true si es un récord nuevo. */
export function saveScore(score: number): boolean {
  if (score <= getBestScore()) return false;
  writeStorage(BEST_KEY, String(score));
  return true;
}

let shake = readStorage(SHAKE_KEY) !== 'off';
export const isShakeOn = (): boolean => shake;
export function toggleShake(): void {
  shake = !shake;
  writeStorage(SHAKE_KEY, shake ? 'on' : 'off');
}
