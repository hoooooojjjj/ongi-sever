import { ServiceError } from "../../../platform/common/service-error";
export async function callGeminiJson(
  body: unknown,
  key: string,
  model: string,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        redirect: "error",
        signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
      },
    );
  } catch {
    throw new ServiceError(
      signal.aborted ? "ANALYSIS_TIMEOUT" : "ANALYSIS_NETWORK",
    );
  }
  if (!response.ok)
    throw new ServiceError(
      response.status === 401 || response.status === 403
        ? "ANALYSIS_AUTH"
        : response.status === 429
          ? "ANALYSIS_RATE_OR_QUOTA"
          : "ANALYSIS_PROVIDER_ERROR",
    );
  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new ServiceError("ANALYSIS_INVALID_OUTPUT");
  }
  if (signal.aborted) throw new ServiceError("ANALYSIS_TIMEOUT");
  if (
    data.candidates?.length !== 1 ||
    data.candidates[0].finishReason !== "STOP"
  )
    throw new ServiceError("ANALYSIS_BLOCKED_OR_TRUNCATED");
  try {
    return JSON.parse(
      data.candidates[0].content.parts
        .filter((p: any) => !p.thought && typeof p.text === "string")
        .map((p: any) => p.text)
        .join(""),
    );
  } catch {
    throw new ServiceError("ANALYSIS_INVALID_OUTPUT");
  }
}
