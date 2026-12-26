import type { NextRequest } from "next/server";

export function hasTrustedRequestOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    const requestOrigin = new URL(origin).origin;
    const expectedOrigin = process.env.CLIENT_URL
      ? new URL(process.env.CLIENT_URL).origin
      : new URL(request.url).origin;
    return requestOrigin === expectedOrigin;
  } catch {
    return false;
  }
}
