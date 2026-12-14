import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';

/**
 * Shared time source. In interactive mode time follows the R3F clock; in render
 * mode the capture script sets `manual` and steps `t` frame by frame so every
 * animation is deterministic and loops seamlessly over LOOP seconds.
 */
export const LOOP = 12;
export const nexusClock = { t: 0, manual: false };

export function now(elapsed: number) {
  return nexusClock.manual ? nexusClock.t : elapsed;
}

/** Loop phase in [0,1) for a given number of whole cycles per LOOP. */
export const phase = (t: number, cycles = 1, loop = LOOP) => (((t / loop) * cycles) % 1 + 1) % 1;
export const TAU = Math.PI * 2;

/** useFrame with the shared time (seconds). */
export function useNexusFrame(cb: (t: number, dt: number) => void, priority = 0) {
  const last = useRef(0);
  useFrame((state) => {
    const t = now(state.clock.elapsedTime);
    const dt = Math.max(0, Math.min(0.1, t - last.current));
    last.current = t;
    cb(t, dt);
  }, priority);
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
