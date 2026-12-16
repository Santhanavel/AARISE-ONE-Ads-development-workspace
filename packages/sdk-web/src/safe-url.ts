const PRIVATE_HOSTS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
];

export function isSafeHttpUrl(
  rawUrl: string,
  options?: { allowLocalhost?: boolean },
): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (options?.allowLocalhost && (host === "localhost" || host === "127.0.0.1")) {
      return true;
    }
    if (PRIVATE_HOSTS.some((re) => re.test(host))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
