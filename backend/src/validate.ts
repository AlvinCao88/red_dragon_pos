import { invalid } from './errors';

type Fields = Record<string, unknown>;

export function asObject(value: unknown): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid();
  return value as Fields;
}

export function asInteger(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw invalid();
  return value;
}

export function asId(value: unknown): number {
  return asInteger(value, 1, Number.MAX_SAFE_INTEGER);
}

export function asCents(value: unknown): number {
  return asInteger(value, 0, 100_000_000);
}

export function asText(value: unknown, maxLength: number, required = false): string {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string') throw invalid();
  const text = value.trim();
  if (text.length > maxLength || (required && !text)) throw invalid();
  return text;
}

export function asBoolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw invalid();
  return value;
}

export function asArray(value: unknown, min: number, max: number): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw invalid();
  return value;
}

export function asOneOf<T extends string>(value: unknown, options: readonly T[]): T {
  if (!options.includes(value as T)) throw invalid();
  return value as T;
}
