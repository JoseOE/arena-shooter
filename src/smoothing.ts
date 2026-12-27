/**
 * Factor para acercar un valor a su objetivo con `lerp` en un frame de `dt` segundos.
 * Da el mismo resultado por segundo en cualquier monitor, a 60 o a 144 Hz.
 */
export const smoothing = (ratePerSecond: number, dt: number): number => 1 - Math.exp(-ratePerSecond * dt);
