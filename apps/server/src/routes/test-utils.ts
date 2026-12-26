export function jsonReq(path: string, method: string, body?: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readJsonObj(res: Response): Promise<Record<string, unknown>> {
  const parsed: unknown = await res.json();
  if (!isRecord(parsed)) {
    throw new Error("Expected JSON object response.");
  }
  return parsed;
}

export async function readEntityId(res: Response, key: string): Promise<string> {
  const obj = await readJsonObj(res);
  const entity = obj[key];
  if (!isRecord(entity) || typeof entity["id"] !== "string") {
    throw new Error(`Expected ${key}.id string in response.`);
  }
  return entity["id"];
}

export async function readStringField(res: Response, key: string): Promise<string> {
  const obj = await readJsonObj(res);
  const value = obj[key];
  if (typeof value !== "string") {
    throw new TypeError(`Expected string field "${key}" in response.`);
  }
  return value;
}

export function decodeChunk(chunk: { readonly value?: Uint8Array }): string {
  return new TextDecoder().decode(chunk.value);
}

export function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve();
    }, ms);
  });
}
