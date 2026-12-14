import type {
  ApiErrorEnvelope,
  GenerateBriefRequest,
  GenerateBriefResponse,
} from "./types";

const DEFAULT_TIMEOUT_MS = 35_000;

export class BriefReadyClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    options: { code: string; status: number; retryable: boolean }
  ) {
    super(message);
    this.name = "BriefReadyClientError";
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable;
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:8000";
}

function isValidBriefResponse(data: unknown): data is GenerateBriefResponse {
  if (!data || typeof data !== "object") return false;
  const obj = data as Record<string, unknown>;
  return (
    obj.contract_version === "1.0.0" &&
    typeof obj.original_request === "string" &&
    Array.isArray(obj.findings) &&
    typeof obj.editable_brief === "object" &&
    obj.editable_brief !== null &&
    Array.isArray(obj.deliverables) &&
    Array.isArray(obj.client_questions) &&
    Array.isArray(obj.review_items)
  );
}

function isApiErrorEnvelope(data: unknown): data is ApiErrorEnvelope {
  if (!data || typeof data !== "object") return false;
  const err = (data as Record<string, unknown>).error;
  if (!err || typeof err !== "object") return false;
  const detail = err as Record<string, unknown>;
  return (
    typeof detail.code === "string" &&
    typeof detail.message === "string" &&
    typeof detail.retryable === "boolean"
  );
}

export async function generateBrief(
  payload: GenerateBriefRequest,
  signal?: AbortSignal
): Promise<GenerateBriefResponse> {
  return requestBrief("generate", payload, signal, DEFAULT_TIMEOUT_MS);
}

export async function inspectTechnicalRequirements(payload: GenerateBriefRequest, signal?: AbortSignal) {
  return requestBrief("technical-discovery", payload, signal, 13000);
}

async function requestBrief(
  route: "generate" | "technical-discovery",
  payload: GenerateBriefRequest,
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<GenerateBriefResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new BriefReadyClientError("Request cancelled.", {
        code: "REQUEST_ABORTED",
        status: 0,
        retryable: true,
      });
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1/briefs/${route}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }

    if (!response.ok) {
      if (isApiErrorEnvelope(json)) {
        throw new BriefReadyClientError(json.error.message, {
          code: json.error.code,
          status: response.status,
          retryable: json.error.retryable,
        });
      }
      throw new BriefReadyClientError(
        `Request failed with status ${response.status}. Please retry.`,
        {
          code: "HTTP_ERROR",
          status: response.status,
          retryable: response.status >= 500 || response.status === 429,
        }
      );
    }

    if (!isValidBriefResponse(json)) {
      throw new BriefReadyClientError(
        "Received an unexpected response structure from the server.",
        {
          code: "INVALID_RESPONSE_SHAPE",
          status: response.status,
          retryable: true,
        }
      );
    }

    return json;
  } catch (err) {
    if (err instanceof BriefReadyClientError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new BriefReadyClientError(
        "The request timed out or was cancelled. Please retry.",
        {
          code: "CLIENT_TIMEOUT",
          status: 504,
          retryable: true,
        }
      );
    }
    throw new BriefReadyClientError(
      "Unable to reach the BriefReady backend. Check that the API server is running.",
      {
        code: "NETWORK_ERROR",
        status: 0,
        retryable: true,
      }
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}
