import { VECTOR_SIZE } from "../platform/ai";

const SCALE = 127;

export function pack(vector: number[]): string {
  const short = vector.slice(0, VECTOR_SIZE);
  const length = Math.hypot(...short) || 1;
  const bytes = Int8Array.from(short, (value) => Math.round((value / length) * SCALE));
  return btoa(String.fromCharCode(...new Uint8Array(bytes.buffer)));
}

export const unpack = (packed: string) => Int8Array.from(atob(packed), (character) => (character.charCodeAt(0) << 24) >> 24);

export function closeness(a: Int8Array, b: Int8Array): number {
  let total = 0;
  for (let index = 0; index < a.length; index++) total += a[index]! * (b[index] ?? 0);
  return total / (SCALE * SCALE);
}
