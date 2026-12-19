"""Settings for the Gramsaathi MCP server. Secrets come from mcp_server/.env (git-ignored); see .env.example."""
import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

# Same MongoDB as the Gramsaathi backend: schemes are read from it, complaints are written to it.
MONGO_URI = os.getenv("MONGO_URI", "")
DB_NAME   = os.getenv("DB_NAME", "munshi_box")

# Claude sorts a spoken complaint into a ticket (file_complaint only).
ANTHROPIC_KEY = os.getenv("ANTHROPIC_KEY", "")
CLAUDE_MODEL  = os.getenv("CLAUDE_MODEL", "claude-sonnet-4-6")

# ElevenLabs sends this as "Authorization: Bearer <MCP_TOKEN>". Empty = no check (local testing only).
MCP_TOKEN = os.getenv("MCP_TOKEN", "")

# A scheme record older than this is "confirm at office", never "likely" (same rule as the kiosk).
SCHEME_STALE_DAYS = int(os.getenv("SCHEME_STALE_DAYS", "90"))

PORT = int(os.getenv("PORT", "8001"))

# Reminder call after the caller says yes (placed by the backend). 60 s for testing; 604800 = 7 days.
REMINDER_DELAY_SECONDS = int(os.getenv("REMINDER_DELAY_SECONDS", "60"))
