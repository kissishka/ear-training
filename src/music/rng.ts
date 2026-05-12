/**
 * Seeded mulberry32 PRNG.
 *
 * `mulberry32(seed)` returns an `Rng` function that produces a deterministic
 * sequence of floats in [0, 1). Given the same seed, the sequence is always
 * identical — ensuring that `generateMelody` satisfies AC-2 determinism.
 */
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  // Treat seed as an unsigned 32-bit integer
  let s = seed >>> 0;
  return function (): number {
    s += 0x6d2b79f5;
    let z = s;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
