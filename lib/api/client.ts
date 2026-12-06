/**
 * Minimal client for the phone-numbers API (https://github.com/qsweber/phone-numbers).
 *
 * The site's CloudFront distribution proxies /api/* to the API, so by default the client calls
 * the same origin at /api/v1. Set NEXT_PUBLIC_API_URL to call another base URL instead, e.g.
 * https://phonenumbers-dev.quinnweber.com/api/v1 from the local dev server.
 */

export interface MatchResponse {
  input: string;
  match: string;
}

const getBaseUrl = (): string => process.env.NEXT_PUBLIC_API_URL || "/api/v1";

/**
 * Fire-and-forget request to wake the API before the user submits. This absorbs a Lambda cold
 * start while the user is still typing.
 */
export const warmUp = (): void => {
  fetch(`${getBaseUrl()}/ping`).catch(() => {
    // Best effort: a failed warm-up shouldn't affect the page.
  });
};

export const getMatch = async (phoneNumber: string): Promise<MatchResponse> => {
  const url = `${getBaseUrl()}/match?value=${encodeURIComponent(phoneNumber)}`;
  const response = await fetch(url);

  if (!response.ok) {
    let message = `API request failed: ${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) {
        message = body.error;
      }
    } catch {
      // Non-JSON error body; keep the status-based message.
    }
    throw new Error(message);
  }

  return response.json();
};
