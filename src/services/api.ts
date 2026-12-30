const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = RequestInit & { token?: string };
interface RenewedSession { accessToken: string; refreshToken: string }

let refreshInFlight: Promise<RenewedSession | null> | null = null;

function refreshSession(refreshToken: string): Promise<RenewedSession | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${API_URL}/auth/refresh`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        return response.ok ? await response.json() as RenewedSession : null;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const send = (token?: string) => {
    const headers = new Headers(options.headers);
    headers.set("content-type", "application/json");
    const activeToken = token ?? options.token ?? localStorage.getItem("sentra_access_token");
    if (activeToken) headers.set("authorization", `Bearer ${activeToken}`);
    return fetch(`${API_URL}${path}`, { ...options, headers });
  };

  let res = await send();
  const authRouteWithoutRefresh = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"].includes(path);
  if (res.status === 401 && !authRouteWithoutRefresh && typeof window !== "undefined") {
    const refreshToken = localStorage.getItem("sentra_refresh_token");
    if (refreshToken) {
      const session = await refreshSession(refreshToken);
      if (session) {
        localStorage.setItem("sentra_access_token", session.accessToken);
        localStorage.setItem("sentra_refresh_token", session.refreshToken);
        res = await send(session.accessToken);
      } else {
        localStorage.removeItem("sentra_access_token");
        localStorage.removeItem("sentra_refresh_token");
        localStorage.removeItem("sentra_user");
        window.dispatchEvent(new Event("sentra:session-expired"));
      }
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, await res.text());
  }
  return (await res.json()) as T;
}

