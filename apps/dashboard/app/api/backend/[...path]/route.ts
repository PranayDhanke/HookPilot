import { NextRequest, NextResponse } from "next/server";
import {
  createSignedContext,
  getDashboardSession,
  sessionCookieNames,
} from "@/lib/session";

const API_BASE = (
  process.env.HOOKPILOT_API_URL || "http://localhost:3000"
).replace(/\/$/, "");
const SESSION_TTL_SECONDS = 15 * 60;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonError(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

function setSessionCookies(
  response: NextResponse,
  token: string,
  context: unknown,
) {
  const secure = process.env.NODE_ENV === "production";
  const common = {
    httpOnly: true,
    secure,
    sameSite: "strict" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
  response.cookies.set(sessionCookieNames.token, token, common);
  response.cookies.set(
    sessionCookieNames.context,
    createSignedContext(token, context),
    common,
  );
}

function clearSession(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production";
  for (const name of Object.values(sessionCookieNames)) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure,
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
  }
}

async function handle(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const segments = (await context.params).path;
  const path = segments.join("/");
  const method = request.method.toUpperCase();
  const isAuth =
    (path === "auth/login" || path === "auth/register") && method === "POST";
  const isKeysList = path === "api-keys" && method === "GET";
  const isKeysCreate = path === "api-keys" && method === "POST";
  const revokeMatch = path.match(/^api-keys\/([^/]+)\/revoke$/);
  const isKeyRevoke =
    !!revokeMatch &&
    uuidPattern.test(revokeMatch[1] ?? "") &&
    method === "POST";
  const isEnvironmentChange = path === "environment/change" && method === "PUT";
  const workspaceCollection = path === "workspaces" && ["GET", "POST"].includes(method);
  const workspaceActive = path === "workspaces/active" && method === "PUT";
  const workspaceItem = /^workspaces\/[0-9a-f-]{36}$/i.test(path) && ["GET", "PATCH"].includes(method);
  const environmentList = path === "workspaces/environments" && method === "GET";
  const destinationCollection = path === "destinations" && ["GET", "POST"].includes(method);
  const destinationItem = /^destinations\/[0-9a-f-]{36}$/i.test(path) && ["GET", "PATCH", "DELETE"].includes(method);
  const destinationSubresource = /^destinations\/[0-9a-f-]{36}\/(test|subscriptions)$/.test(path) && ((path.endsWith("/test") && method === "POST") || (path.endsWith("/subscriptions") && ["GET", "PUT"].includes(method)));
  const eventCollection = path === "events" && method === "GET";
  const dashboardEventPublish = path === "events/dashboard" && method === "POST";
  const eventTypes = path === "events/types" && method === "GET";
  const eventTypesResource = path === "event-types" && method === "GET";
  const eventItem = /^events\/[0-9a-f-]{36}$/i.test(path) && ["GET", "PATCH", "DELETE"].includes(method);
  const deliveryCollection = path === "deliveries" && method === "GET";
  const deliveryItem = /^deliveries\/[0-9a-f-]{36}$/i.test(path) && method === "GET";
  const deliveryAttempts = /^deliveries\/[0-9a-f-]{36}\/attempts$/i.test(path) && method === "GET";
  const deliveryReplay = /^deliveries\/[0-9a-f-]{36}\/replay$/i.test(path) && method === "POST";
  const isContextChange = isEnvironmentChange || workspaceActive;

  if (
    !(
      isAuth ||
      isKeysList ||
      isKeysCreate ||
      isKeyRevoke ||
      isEnvironmentChange ||
      workspaceCollection || workspaceItem || workspaceActive || environmentList ||
      destinationCollection || destinationItem || destinationSubresource || eventCollection || dashboardEventPublish || eventTypes || eventTypesResource || eventItem || deliveryCollection || deliveryItem || deliveryAttempts || deliveryReplay
    )
  ) {
    return jsonError(
      "This dashboard action is not available in the current API.",
      404,
    );
  }

  if (!["GET", "HEAD"].includes(method)) {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin)
      return jsonError("Request origin could not be verified.", 403);
  }

  const token = request.cookies.get(sessionCookieNames.token)?.value;
  if (!isAuth && !token)
    return jsonError("Your session has expired. Please sign in again.", 401);

  let body: string | undefined;
  if (!["GET", "HEAD"].includes(method)) {
    body = await request.text();
  }

  try {
    const upstream = await fetch(`${API_BASE}/api/v1/${path}${request.nextUrl.search}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(!isAuth && token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });

    const payload: unknown = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const response = NextResponse.json(
        payload ?? {
          success: false,
          message: "The API returned an unreadable response.",
        },
        { status: upstream.status },
      );
      if (upstream.status === 401 && !isAuth) clearSession(response);
      return response;
    }

    if (isAuth) {
      const envelope = payload as {
        success?: boolean;
        data?: Record<string, unknown>;
        message?: string;
      } | null;
      const authToken = envelope?.data?.token;
      if (typeof authToken !== "string" || !authToken || !envelope?.data) {
        return jsonError(
          "The API response did not include a valid session. Please contact your administrator.",
          502,
        );
      }
      const { token: _token, ...safeContext } = envelope.data;
      const response = NextResponse.json(
        { ...envelope, data: safeContext },
        { status: upstream.status },
      );
      setSessionCookies(response, authToken, safeContext);
      return response;
    }

    if (isContextChange && token) {
      const response = NextResponse.json(payload, { status: upstream.status });
      const currentContext = await getDashboardSession();
      const data = (payload as { data?: Record<string, unknown> } | null)?.data;
      if (currentContext && data) {
        setSessionCookies(response, token, { ...currentContext, ...data });
      }
      return response;
    }

    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return jsonError(
      "Could not reach the HookPilot API. Check the dashboard API URL and try again.",
      502,
    );
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
