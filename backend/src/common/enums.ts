export enum Role {
  Admin = 'Admin',
  SecurityAnalyst = 'Security Analyst',
  Viewer = 'Viewer',
}

export const RoleGroups = {
  read: [Role.Admin, Role.SecurityAnalyst, Role.Viewer],
  analyst: [Role.Admin, Role.SecurityAnalyst],
  admin: [Role.Admin],
} as const;

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type IncidentStatus = 'active' | 'investigating' | 'contained' | 'resolved' | 'false_positive';
