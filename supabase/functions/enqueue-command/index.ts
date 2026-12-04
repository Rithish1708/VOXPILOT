// VOXACT enqueue-command API
// Creates volume commands for a device. Server-side validation only:
// command_type must be VOLUME_UP or VOLUME_DOWN, and duplicate pending
// commands for the same device + type are rejected. No arbitrary commands.
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const COMMAND_TTL_MS = 2 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const body = await req.json().catch(() => null);
    if (!body) return json({ error: "Invalid JSON body" }, 400);

    const deviceId = typeof body.device_id === "string" ? body.device_id.trim() : "";
    const commandType = body.command_type;
    const requestedBy = typeof body.requested_by === "string" ? body.requested_by : null;

    if (!deviceId) return json({ error: "device_id is required" }, 400);
    if (commandType !== "VOLUME_UP" && commandType !== "VOLUME_DOWN") {
      return json({ error: "command_type must be VOLUME_UP or VOLUME_DOWN" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Expire stale pending commands first.
    const now = new Date().toISOString();
    await supabase
      .from("device_commands")
      .update({ status: "expired", result_note: "Command expired before pickup" })
      .eq("device_id", deviceId)
      .eq("status", "pending")
      .lt("expires_at", now);

    // Duplicate-command protection: one pending command of a type per device.
    const { data: existing, error: dupError } = await supabase
      .from("device_commands")
      .select("id")
      .eq("device_id", deviceId)
      .eq("command_type", commandType)
      .eq("status", "pending")
      .gte("expires_at", now)
      .maybeSingle();

    if (dupError) return json({ error: dupError.message }, 500);
    if (existing) {
      return json({ error: "A volume command is already waiting to be picked up by this device." }, 409);
    }

    const { data, error } = await supabase
      .from("device_commands")
      .insert({
        device_id: deviceId,
        command_type: commandType,
        requested_by: requestedBy,
        expires_at: new Date(Date.now() + COMMAND_TTL_MS).toISOString(),
      })
      .select("id, command_type, status, expires_at")
      .single();

    if (error) return json({ error: error.message }, 500);
    return json({ command: data });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Unexpected error" }, 500);
  }
});
