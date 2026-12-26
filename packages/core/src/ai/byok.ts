import { type CredentialsStoreOptions, loadLocalCredentials } from "../xapi/credentials.js";
import { BYOK_PROVIDERS, type ByokProviderDriver, PROVIDER_DRIVERS } from "./byok-providers.js";
import {
  BYOK_PROVIDER_IDS,
  type ByokCompletionRequest,
  type ByokProviderId,
  type ByokResponse,
} from "./types.js";

export { BYOK_PROVIDERS };

export interface CreateByokAdapterOptions extends CredentialsStoreOptions {
  readonly fetchFn?: typeof fetch;
}

export type ByokBaseUrlValidation =
  | { readonly ok: true; readonly baseUrl: string }
  | { readonly ok: false; readonly error: string };

export function isByokProviderId(value: string): value is ByokProviderId {
  return (BYOK_PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * Validates that an optional BYOK baseUrl uses HTTPS and targets the provider's official API host.
 * Prevents SSRF and exfiltration of locally stored API keys to untrusted third-party hosts.
 */
export function validateByokBaseUrl(
  provider: ByokProviderId,
  rawBaseUrl: string | undefined,
): ByokBaseUrlValidation {
  const driver = PROVIDER_DRIVERS[provider];
  if (rawBaseUrl === undefined || rawBaseUrl.trim().length === 0) {
    return { ok: true, baseUrl: driver.spec.defaultBaseUrl };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl.trim());
  } catch {
    return {
      ok: false,
      error: `Invalid BYOK baseUrl for ${driver.spec.displayName}: must be a valid HTTPS URL.`,
    };
  }
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      error: `Untrusted BYOK baseUrl for ${driver.spec.displayName}: HTTPS is required.`,
    };
  }
  if (
    parsed.username.length > 0 ||
    parsed.password.length > 0 ||
    parsed.search.length > 0 ||
    parsed.hash.length > 0
  ) {
    return {
      ok: false,
      error: `Invalid BYOK baseUrl for ${driver.spec.displayName}: credentials, query, and hash are not allowed.`,
    };
  }
  if (parsed.hostname.toLowerCase() !== driver.allowedHost) {
    return {
      ok: false,
      error: `Untrusted BYOK baseUrl host "${parsed.hostname}" for ${driver.spec.displayName}; expected "${driver.allowedHost}".`,
    };
  }
  return { ok: true, baseUrl: parsed.toString().replace(/\/+$/u, "") };
}

function resolveProviderApiKey(
  driver: ByokProviderDriver,
  explicitKey: string | undefined,
  credOpts: CredentialsStoreOptions,
): string | undefined {
  if (explicitKey !== undefined && explicitKey.trim().length > 0) {
    return explicitKey.trim();
  }
  return loadLocalCredentials(credOpts).byok?.[driver.credentialKey];
}

function finalizeProviderResponse(
  driver: ByokProviderDriver,
  model: string,
  rawJson: unknown,
): ByokResponse {
  const parsed = driver.parseBody(rawJson);
  if (parsed.content === null) {
    return {
      ok: false,
      mode: "invalid_response",
      provider: driver.spec.id,
      error: `${driver.spec.displayName} returned an unexpected response shape.`,
    };
  }
  return {
    ok: true,
    provider: driver.spec.id,
    model,
    content: parsed.content.trim(),
    usage: parsed.usage,
  };
}

async function executeCompletion(
  fetchFn: typeof fetch,
  credOpts: CredentialsStoreOptions,
  request: ByokCompletionRequest,
): Promise<ByokResponse> {
  const driver = PROVIDER_DRIVERS[request.provider];
  const baseUrlCheck = validateByokBaseUrl(request.provider, request.baseUrl);
  if (!baseUrlCheck.ok) {
    return {
      ok: false,
      mode: "invalid_base_url",
      provider: driver.spec.id,
      error: baseUrlCheck.error,
    };
  }
  const apiKey = resolveProviderApiKey(driver, request.apiKey, credOpts);
  if (apiKey === undefined || apiKey.length === 0) {
    return {
      ok: false,
      mode: "unconfigured",
      provider: driver.spec.id,
      error: `No BYOK API key configured for ${driver.spec.displayName}.`,
    };
  }
  const trimmedModel = request.model?.trim();
  const model =
    trimmedModel !== undefined && trimmedModel.length > 0 ? trimmedModel : driver.spec.defaultModel;
  const reqSpec = driver.buildRequest(baseUrlCheck.baseUrl, model, apiKey, request);
  const response = await fetchFn(reqSpec.url, {
    method: "POST",
    headers: reqSpec.headers,
    body: JSON.stringify(reqSpec.body),
  });
  if (!response.ok) {
    return {
      ok: false,
      mode: "http_error",
      provider: request.provider,
      statusCode: response.status,
      error: `${driver.spec.displayName} API returned HTTP ${String(response.status)}.`,
    };
  }
  return finalizeProviderResponse(driver, model, await response.json());
}

export function createByokAdapter(options: CreateByokAdapterOptions = {}) {
  const fetchFn = options.fetchFn ?? fetch;
  const credOpts: CredentialsStoreOptions = { dataDir: options.dataDir, env: options.env };
  return {
    providers: BYOK_PROVIDERS,
    complete: (request: ByokCompletionRequest) => executeCompletion(fetchFn, credOpts, request),
  };
}

export type ByokAdapter = ReturnType<typeof createByokAdapter>;
