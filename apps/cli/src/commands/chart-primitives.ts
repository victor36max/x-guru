export function requireObject(value: unknown, label: string): object {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError(`Invalid ChartSpec: ${label} must be an object.`);
  }
  return value;
}

export function requireString(obj: object, key: string, label: string): string {
  const val: unknown = Reflect.get(obj, key);
  if (typeof val !== "string") {
    throw new TypeError(`Invalid ChartSpec: ${label} must be a string.`);
  }
  return val;
}

export function optionalString(obj: object, key: string, label: string): string | undefined {
  const val: unknown = Reflect.get(obj, key);
  if (val === undefined) {
    return undefined;
  }
  if (typeof val !== "string") {
    throw new TypeError(`Invalid ChartSpec: ${label} must be a string.`);
  }
  return val;
}

export function requireNumber(obj: object, key: string, label: string): number {
  const val: unknown = Reflect.get(obj, key);
  if (typeof val !== "number" || !Number.isFinite(val)) {
    throw new TypeError(`Invalid ChartSpec: ${label} must be a finite number.`);
  }
  return val;
}

export function optionalNumber(obj: object, key: string, label: string): number | undefined {
  const val: unknown = Reflect.get(obj, key);
  if (val === undefined) {
    return undefined;
  }
  if (typeof val !== "number" || !Number.isFinite(val)) {
    throw new TypeError(`Invalid ChartSpec: ${label} must be a finite number.`);
  }
  return val;
}

export function optionalBoolean(obj: object, key: string, label: string): boolean | undefined {
  const val: unknown = Reflect.get(obj, key);
  if (val === undefined) {
    return undefined;
  }
  if (typeof val !== "boolean") {
    throw new TypeError(`Invalid ChartSpec: ${label} must be a boolean.`);
  }
  return val;
}

export function optionalEnum<T extends string>(
  obj: object,
  key: string,
  allowed: readonly T[],
  label: string,
): T | undefined {
  const val: unknown = Reflect.get(obj, key);
  if (val === undefined) {
    return undefined;
  }
  for (const item of allowed) {
    if (item === val) {
      return item;
    }
  }
  throw new TypeError(`Invalid ChartSpec: ${label} must be one of ${allowed.join(", ")}.`);
}

export function requireArray(obj: object, key: string, label: string): readonly unknown[] {
  const val: unknown = Reflect.get(obj, key);
  if (!Array.isArray(val)) {
    throw new TypeError(`Invalid ChartSpec: ${label} must be an array.`);
  }
  return val;
}

export function requireStringArray(obj: object, key: string, label: string): readonly string[] {
  return requireArray(obj, key, label).map((item, idx) => {
    if (typeof item !== "string") {
      throw new TypeError(`Invalid ChartSpec: ${label}[${String(idx)}] must be a string.`);
    }
    return item;
  });
}
