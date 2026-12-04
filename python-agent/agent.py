"""
VOXACT Windows Device Agent
===========================
Runs on a Windows laptop and polls the VOXACT backend for pending volume
commands. It executes ONLY VOLUME_UP / VOLUME_DOWN using the Windows volume
API. It never runs shell commands, and it never accepts arbitrary payloads.

Setup (on the Windows laptop):
  1. Install Python 3.10+ from python.org (tick "Add Python to PATH").
  2. In Command Prompt:
       pip install requests pycaw comtypes
  3. Set your device credentials below (must match the backend's
     DEVICE_CREDENTIALS map in supabase/functions/device-agent/index.ts).
  4. Run:
       python agent.py

The agent prints every poll and command so you can follow along live during
the demo.
"""

import time
import sys

import requests

try:
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    from comtypes import CLSCTX_ALL
    from ctypes import cast, POINTER
except ImportError:
    print("Missing dependency. Run:  pip install requests pycaw comtypes")
    sys.exit(1)

# ---------------------------------------------------------------------------
# CONFIGURATION — demo credentials. Replace before real deployment.
# These MUST match DEVICE_CREDENTIALS in supabase/functions/device-agent/index.ts
# ---------------------------------------------------------------------------
DEVICE_ID = "voxact-laptop-01"
DEVICE_KEY = "voxact-demo-secret-01"

# Public backend URL of this project's device-agent edge function.
API_URL = "https://YOUR_PROJECT_REF.supabase.co/functions/v1/device-agent"

POLL_INTERVAL_SECONDS = 3
REQUEST_TIMEOUT_SECONDS = 15

HEADERS = {
    "X-Device-Id": DEVICE_ID,
    "X-Device-Key": DEVICE_KEY,
    "Content-Type": "application/json",
}

ALLOWED_COMMANDS = {"VOLUME_UP", "VOLUME_DOWN"}
VOLUME_STEP = 0.05  # 5% per command


def get_volume_interface():
    device = AudioUtilities.GetSpeakers()
    interface = device.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
    return cast(interface, POINTER(IAudioEndpointVolume))


def apply_command(command_type, volume_iface):
    """Apply ONLY a known volume command. Anything else is rejected."""
    if command_type not in ALLOWED_COMMANDS:
        raise ValueError("Rejected: command type not allowed")

    current = volume_iface.GetMasterVolumeLevelScalar()
    if command_type == "VOLUME_UP":
        new_level = min(1.0, current + VOLUME_STEP)
    else:
        new_level = max(0.0, current - VOLUME_STEP)

    volume_iface.SetMasterVolumeLevelScalar(new_level, None)
    return int(round(new_level * 100))


def main():
    print("=" * 60)
    print("VOXACT Device Agent")
    print(f"Device ID : {DEVICE_ID}")
    print(f"API URL   : {API_URL}")
    print("=" * 60)

    volume_iface = get_volume_interface()
    current_percent = int(round(volume_iface.GetMasterVolumeLevelScalar() * 100))
    print(f"Current system volume: {current_percent}%")
    print("Polling for commands... (Ctrl+C to stop)\n")

    while True:
        try:
            response = requests.get(API_URL, headers=HEADERS, timeout=REQUEST_TIMEOUT_SECONDS)

            if response.status_code == 401:
                print("!! Authentication failed — check DEVICE_ID / DEVICE_KEY.")
                time.sleep(POLL_INTERVAL_SECONDS * 4)
                continue
            if response.status_code != 200:
                print(f"!! Unexpected status {response.status_code}: {response.text[:200]}")
                time.sleep(POLL_INTERVAL_SECONDS)
                continue

            body = response.json()
            command = body.get("command")

            if not command:
                time.sleep(POLL_INTERVAL_SECONDS)
                continue

            command_id = command.get("id")
            command_type = command.get("command_type")
            print(f"--> Received command {command_type} ({command_id})")

            try:
                new_percent = apply_command(command_type, volume_iface)
                ack = requests.post(
                    API_URL,
                    headers=HEADERS,
                    json={
                        "command_id": command_id,
                        "status": "completed",
                        "result_note": f"Volume set to {new_percent}%",
                    },
                    timeout=REQUEST_TIMEOUT_SECONDS,
                )
                print(f"    Volume changed to {new_percent}%  (ack status {ack.status_code})")
            except Exception as exc:
                requests.post(
                    API_URL,
                    headers=HEADERS,
                    json={
                        "command_id": command_id,
                        "status": "failed",
                        "result_note": str(exc)[:200],
                    },
                    timeout=REQUEST_TIMEOUT_SECONDS,
                )
                print(f"    Command failed: {exc}")

        except requests.exceptions.ConnectionError:
            print("!! Cannot reach the backend. Retrying...")
        except Exception as exc:
            print(f"!! Error: {exc}")

        time.sleep(POLL_INTERVAL_SECONDS)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nAgent stopped.")
