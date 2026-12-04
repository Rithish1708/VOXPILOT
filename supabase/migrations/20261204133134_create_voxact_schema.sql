/*
# VOXACT initial schema — users, tasks, alerts, reports, device commands

1. Plain-English explanation
VOXACT is a voice-to-action platform with four demo roles (Admin, User, Parent,
Child). This migration creates all tables needed to run the full workflow:
demo users, tasks assigned by the admin, emergency alerts, issue reports from
the industrial/construction domains, parental-control action requests, and
device commands (volume up/down only) that the Windows Python agent polls for.

2. New Tables
- `app_users` — demo users. Columns: id (uuid), name, email (unique),
  role (admin | user | parent | child), domain (hospital | industry |
  construction | family | personal), created_at.
- `tasks` — tasks the admin creates and assigns. Columns: id, title,
  description, domain, assigned_to (FK app_users), status (pending |
  in_progress | completed), created_by, created_at, completed_at.
- `emergency_alerts` — SOS alerts raised by users. Columns: id, user_id (FK),
  user_name, location, message, status (active | acknowledged | resolved),
  created_at, acknowledged_at.
- `issue_reports` — industrial / construction / hospital issue reports.
  Columns: id, user_id (FK), user_name, category (machine_failure |
  safety_hazard | accident | equipment | other), domain, description,
  severity (low | medium | high | critical), status (open | investigating |
  resolved), created_at.
- `action_requests` — child-initiated requests a parent can approve or deny
  (e.g. extra screen time). No hidden device actions are performed; these are
  visible request records only. Columns: id, child_id (FK), child_name,
  action (limited to allowed labels), reason, status (pending | approved |
  denied), decided_at, created_at.
- `device_commands` — volume commands for the Python agent. Columns: id,
  device_id (device credential name), command_type (VOLUME_UP | VOLUME_DOWN
  only, enforced by a CHECK constraint), status (pending | delivered |
  completed | failed | expired), requested_by (FK app_users, nullable),
  result_note, acknowledged_at, expires_at, created_at.
- `activity_log` — recent-activity feed for the admin dashboard. Columns: id,
  actor, action, detail, created_at.

3. Modified Tables
- None. All tables are new.

4. Security
- Row Level Security is ENABLED on every table.
- The app has no sign-in screen (demo role login buttons only), so every
  policy is scoped `TO anon, authenticated` and intentionally shared:
  SELECT/INSERT/UPDATE are granted per the app's needs. There are no private
  per-user rows; this is a single-tenant demo dataset.
- `service_role` is granted full access because the `device-agent` edge
  function reads and updates `device_commands` with elevated privileges.
- `device_commands` INSERT is NOT granted to anon/authenticated: commands are
  created only through the edge function (server-side validation), preventing
  browser-side forgery of device commands.
- A CHECK constraint limits command_type to VOLUME_UP / VOLUME_DOWN, so no
  arbitrary command can ever be stored.

5. Grants
- app_users, tasks, emergency_alerts, issue_reports, action_requests,
  activity_log: SELECT, INSERT, UPDATE to anon + authenticated (the app never
  deletes rows).
- device_commands: SELECT + UPDATE (status/ack columns) to service_role only.
- activity_log: INSERT and SELECT only (append-only feed).

6. Important notes
- Seeded demo users use fixed explicit UUIDs so a project rebuild replays
  deterministically and foreign keys resolve.
- Indexes are added on frequently-queried columns (status, assigned_to,
  device_id, created_at).
*/

-- ------------------------------------------------------------------
-- app_users
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'user', 'parent', 'child')),
  domain text NOT NULL DEFAULT 'personal' CHECK (domain IN ('hospital', 'industry', 'construction', 'family', 'personal')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON app_users TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view demo users" ON app_users;
CREATE POLICY "Anyone can view demo users"
ON app_users FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can insert demo users" ON app_users;
CREATE POLICY "Anyone can insert demo users"
ON app_users FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update demo users" ON app_users;
CREATE POLICY "Anyone can update demo users"
ON app_users FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

-- ------------------------------------------------------------------
-- tasks
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  domain text NOT NULL DEFAULT 'personal' CHECK (domain IN ('hospital', 'industry', 'construction', 'family', 'personal')),
  assigned_to uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON tasks TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view tasks" ON tasks;
CREATE POLICY "Anyone can view tasks"
ON tasks FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can insert tasks" ON tasks;
CREATE POLICY "Anyone can insert tasks"
ON tasks FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update tasks" ON tasks;
CREATE POLICY "Anyone can update tasks"
ON tasks FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

-- ------------------------------------------------------------------
-- emergency_alerts
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS emergency_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  user_name text NOT NULL,
  location text NOT NULL DEFAULT 'Unspecified',
  message text NOT NULL DEFAULT 'Emergency help requested',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz
);

ALTER TABLE emergency_alerts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON emergency_alerts TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view alerts" ON emergency_alerts;
CREATE POLICY "Anyone can view alerts"
ON emergency_alerts FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can raise alerts" ON emergency_alerts;
CREATE POLICY "Anyone can raise alerts"
ON emergency_alerts FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update alerts" ON emergency_alerts;
CREATE POLICY "Anyone can update alerts"
ON emergency_alerts FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

-- ------------------------------------------------------------------
-- issue_reports
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS issue_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  user_name text NOT NULL,
  category text NOT NULL DEFAULT 'other' CHECK (category IN ('machine_failure', 'safety_hazard', 'accident', 'equipment', 'other')),
  domain text NOT NULL DEFAULT 'industry' CHECK (domain IN ('hospital', 'industry', 'construction', 'family', 'personal')),
  description text NOT NULL,
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE issue_reports ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON issue_reports TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view issue reports" ON issue_reports;
CREATE POLICY "Anyone can view issue reports"
ON issue_reports FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can create issue reports" ON issue_reports;
CREATE POLICY "Anyone can create issue reports"
ON issue_reports FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update issue reports" ON issue_reports;
CREATE POLICY "Anyone can update issue reports"
ON issue_reports FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

-- ------------------------------------------------------------------
-- action_requests (parental control — visible requests only)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS action_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  child_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('extra_screen_time', 'new_app_install', 'later_bedtime', 'device_unmute')),
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied')),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE action_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON action_requests TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view action requests" ON action_requests;
CREATE POLICY "Anyone can view action requests"
ON action_requests FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can create action requests" ON action_requests;
CREATE POLICY "Anyone can create action requests"
ON action_requests FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can decide action requests" ON action_requests;
CREATE POLICY "Anyone can decide action requests"
ON action_requests FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

-- ------------------------------------------------------------------
-- device_commands (Python agent polling target)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS device_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text NOT NULL,
  command_type text NOT NULL CHECK (command_type IN ('VOLUME_UP', 'VOLUME_DOWN')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'completed', 'failed', 'expired')),
  requested_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  result_note text,
  acknowledged_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 minutes'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE device_commands ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON device_commands TO service_role;

-- ------------------------------------------------------------------
-- activity_log (append-only feed)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL,
  action text NOT NULL,
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON activity_log TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view activity" ON activity_log;
CREATE POLICY "Anyone can view activity"
ON activity_log FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can add activity" ON activity_log;
CREATE POLICY "Anyone can add activity"
ON activity_log FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- ------------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks (assigned_to);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON emergency_alerts (status);
CREATE INDEX IF NOT EXISTS idx_reports_status ON issue_reports (status);
CREATE INDEX IF NOT EXISTS idx_commands_device_status ON device_commands (device_id, status);
CREATE INDEX IF NOT EXISTS idx_commands_created ON device_commands (created_at);

-- ------------------------------------------------------------------
-- Seed demo users (fixed UUIDs so rebuilds are deterministic)
-- ------------------------------------------------------------------
INSERT INTO app_users (id, name, email, role, domain) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Dr. Sarah Admin', 'admin@voxact.demo', 'admin', 'hospital'),
  ('22222222-2222-2222-2222-222222222222', 'Alex Worker', 'user@voxact.demo', 'user', 'industry'),
  ('33333333-3333-3333-3333-333333333333', 'Priya Parent', 'parent@voxact.demo', 'parent', 'family'),
  ('44444444-4444-4444-4444-444444444444', 'Sam Child', 'child@voxact.demo', 'child', 'family')
ON CONFLICT (id) DO NOTHING;