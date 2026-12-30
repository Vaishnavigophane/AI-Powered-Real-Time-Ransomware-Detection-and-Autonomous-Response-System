import { apiRequest } from "./api";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: "Admin" | "Security Analyst" | "Viewer";
}

interface BackendUser {
  id?: string;
  _id?: string;
  username: string;
  email: string;
  displayName: string;
  role: AuthUser["role"];
}

function mapUser(user: BackendUser): AuthUser {
  return {
    id: user.id ?? user._id ?? "",
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}

export function login(username: string, password: string) {
  return apiRequest<{ accessToken: string; refreshToken: string; user: BackendUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  }).then((session) => ({ accessToken: session.accessToken, refreshToken: session.refreshToken, user: mapUser(session.user) }));
}

export function refresh(refreshToken: string) {
  return apiRequest<{ accessToken: string; refreshToken: string; user: BackendUser }>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  });
}

export function logout(token: string) {
  return apiRequest<{ success: boolean }>("/auth/logout", { method: "POST", token });
}

export function me(token: string) {
  return apiRequest<BackendUser>("/auth/me", { token }).then(mapUser);
}
