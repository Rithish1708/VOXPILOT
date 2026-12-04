export type Role = 'admin' | 'user' | 'parent' | 'child';
export type Domain = 'hospital' | 'industry' | 'construction' | 'family' | 'personal';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type IssueCategory = 'machine_failure' | 'safety_hazard' | 'accident' | 'equipment' | 'other';
export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IssueStatus = 'open' | 'investigating' | 'resolved';
export type RequestStatus = 'pending' | 'approved' | 'denied';
export type CommandType = 'VOLUME_UP' | 'VOLUME_DOWN';
export type CommandStatus = 'pending' | 'delivered' | 'completed' | 'failed' | 'expired';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  domain: Domain;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  domain: Domain;
  assigned_to: string;
  status: TaskStatus;
  created_by: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface EmergencyAlert {
  id: string;
  user_id: string;
  user_name: string;
  location: string;
  message: string;
  status: AlertStatus;
  created_at: string;
  acknowledged_at: string | null;
}

export interface IssueReport {
  id: string;
  user_id: string;
  user_name: string;
  category: IssueCategory;
  domain: Domain;
  description: string;
  severity: IssueSeverity;
  status: IssueStatus;
  created_at: string;
}

export interface ActionRequest {
  id: string;
  child_id: string;
  child_name: string;
  action: 'extra_screen_time' | 'new_app_install' | 'later_bedtime' | 'device_unmute';
  reason: string;
  status: RequestStatus;
  decided_at: string | null;
  created_at: string;
}

export interface DeviceCommand {
  id: string;
  device_id: string;
  command_type: CommandType;
  status: CommandStatus;
  requested_by: string | null;
  result_note: string | null;
  acknowledged_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface ActivityEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  created_at: string;
}
