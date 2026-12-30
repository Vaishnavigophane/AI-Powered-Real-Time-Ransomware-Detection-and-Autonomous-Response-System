import { apiRequest } from "./api";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: "Admin" | "Security Analyst" | "Viewer";
  createdAt?: string;
}

interface BackendUser {
  id?: string;
  _id?: string;
  username: string;
  email: string;
  displayName: string;
  role: AuthUser["role"];
  createdAt?: string;
}

function mapUser(user: BackendUser): AuthUser {
  return {
    id: user.id ?? user._id ?? "",
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function login(username: string, password: string) {
  return apiRequest<{ accessToken: string; refreshToken: string; user: BackendUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  }).then((session) => ({ accessToken: session.accessToken, refreshToken: session.refreshToken, user: mapUser(session.user) }));
}

export function register(payload: { username: string; email: string; displayName: string; password: string }) {
  return apiRequest<{ accessToken: string; refreshToken: string; user: BackendUser }>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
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

export function listUsers() {
  return apiRequest<BackendUser[]>("/auth/users").then((users) => users.map(mapUser));
}

export function updateUserRole(userId: string, role: AuthUser["role"]) {
  return apiRequest<BackendUser>(`/auth/users/${userId}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  }).then(mapUser);
}
