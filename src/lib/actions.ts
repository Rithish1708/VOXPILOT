import { supabase } from './supabase';
import type { AppUser, CommandType, Domain, IssueCategory, IssueSeverity } from './types';
import { logActivity } from './activity';

function enqueueUrl() {
  return `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/enqueue-command`;
}

async function enqueueCommand(deviceId: string, commandType: CommandType, requestedBy: string | null) {
  const response = await fetch(enqueueUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_id: deviceId, command_type: commandType, requested_by: requestedBy }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error ?? `Command request failed (${response.status})`);
  }
  if (!body?.command?.id) throw new Error('Unexpected response from command service');
  return body.command as { id: string };
}

export async function raiseEmergencyAlert(
  user: AppUser,
  location: string,
  message: string,
): Promise<void> {
  const { error } = await supabase.from('emergency_alerts').insert({
    user_id: user.id,
    user_name: user.name,
    location: location.trim() || 'Unspecified',
    message: message.trim() || 'Emergency help requested',
  });
  if (error) throw new Error(error.message);
  await logActivity(user.name, 'Emergency alert raised', message || user.domain);
}

export async function reportIssue(
  user: AppUser,
  args: { category: IssueCategory; domain: Domain; description: string; severity: IssueSeverity },
): Promise<void> {
  const description = args.description.trim();
  if (!description) throw new Error('Please describe the issue before submitting.');
  const { error } = await supabase.from('issue_reports').insert({
    user_id: user.id,
    user_name: user.name,
    category: args.category,
    domain: args.domain,
    description,
    severity: args.severity,
  });
  if (error) throw new Error(error.message);
  await logActivity(user.name, 'Issue reported', `${args.category.replace('_', ' ')} — ${description.slice(0, 60)}`);
}

export async function sendVolumeCommand(
  user: AppUser,
  commandType: CommandType,
  deviceId: string,
): Promise<void> {
  await enqueueCommand(deviceId, commandType, user.id);
  await logActivity(user.name, `Device command: ${commandType}`, `Sent to ${deviceId}`);
}

export async function createTask(
  admin: AppUser,
  args: { title: string; description: string; domain: Domain; assignedTo: string },
): Promise<void> {
  const title = args.title.trim();
  if (!title) throw new Error('Task title is required.');
  const { error } = await supabase.from('tasks').insert({
    title,
    description: args.description.trim(),
    domain: args.domain,
    assigned_to: args.assignedTo,
    created_by: admin.id,
  });
  if (error) throw new Error(error.message);
  await logActivity(admin.name, 'Task created', title);
}

export async function updateTaskStatus(taskId: string, status: 'pending' | 'in_progress' | 'completed') {
  const { error } = await supabase
    .from('tasks')
    .update({ status, completed_at: status === 'completed' ? new Date().toISOString() : null })
    .eq('id', taskId);
  if (error) throw new Error(error.message);
}

export async function updateAlertStatus(alertId: string, status: 'acknowledged' | 'resolved') {
  const { error } = await supabase
    .from('emergency_alerts')
    .update({ status, acknowledged_at: status === 'acknowledged' ? new Date().toISOString() : null })
    .eq('id', alertId);
  if (error) throw new Error(error.message);
}

export async function updateIssueStatus(issueId: string, status: 'open' | 'investigating' | 'resolved') {
  const { error } = await supabase.from('issue_reports').update({ status }).eq('id', issueId);
  if (error) throw new Error(error.message);
}

export async function createActionRequest(child: AppUser, action: string, reason: string) {
  const { error } = await supabase.from('action_requests').insert({
    child_id: child.id,
    child_name: child.name,
    action,
    reason: reason.trim(),
  });
  if (error) throw new Error(error.message);
  await logActivity(child.name, 'Action requested', action.replace(/_/g, ' '));
}

export async function decideActionRequest(requestId: string, status: 'approved' | 'denied') {
  const { error } = await supabase
    .from('action_requests')
    .update({ status, decided_at: new Date().toISOString() })
    .eq('id', requestId);
  if (error) throw new Error(error.message);
}
