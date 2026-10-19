export enum Role {
  Admin = 'Admin',
  SocAnalyst = 'SOC Analyst',
  SecurityUser = 'Security User',
}

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type IncidentStatus = 'active' | 'investigating' | 'contained' | 'resolved' | 'false_positive';
