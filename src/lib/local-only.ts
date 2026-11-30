const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);

function hostname(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    return end === -1 ? null : trimmed.slice(1, end);
  }
  const colonCount = (trimmed.match(/:/g) ?? []).length;
  return colonCount === 1 ? trimmed.slice(0, trimmed.lastIndexOf(":")) : trimmed;
}

function isLocalAddress(value: string): boolean {
  const normalized = hostname(value);
  return normalized !== null && LOCAL_HOSTNAMES.has(normalized);
}

export function isLocalhostRequest(request: Request): boolean {
  const host = hostname(request.headers.get("host")) ?? hostname(new URL(request.url).hostname);
  if (!host || !LOCAL_HOSTNAMES.has(host)) return false;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded !== null) {
    const addresses = forwarded.split(",").map((value) => value.trim()).filter(Boolean);
    if (addresses.length === 0 || addresses.some((address) => !isLocalAddress(address))) return false;
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp !== null && !isLocalAddress(realIp)) return false;

  return true;
}
