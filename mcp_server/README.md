# Gramsaathi MCP server

A small Flask app that gives the ElevenLabs phone agent ("gramsaathi") Gramsaathi's own data.
It is separate from the main backend so you can deploy it on its own server. It uses the **same MongoDB**,
so the schemes it reads and the complaints it files are the same ones the kiosk, dashboard and `/track` page use.

| Tool | What it does |
|---|---|
| `find_schemes` | Facts about the family → schemes they likely get, ones to confirm at the office, what to ask next |
| `scheme_details` | One scheme: who qualifies, documents to carry, where to apply, monthly amount |
| `track_complaint` | Ticket number (GRV-XXXXXX) → status, office handling it now, reply-by date, helpline |
| `file_complaint` | The caller's problem → a new ticket routed to the right office (uses Claude) |

Endpoints: `POST /mcp` (also `POST /`) for MCP, `GET /health` for uptime checks. Port 8001, like the
Hackoverflow tutor MCP server.

## Files

| File | |
|---|---|
| `app.py` | Flask app: MCP protocol (Streamable HTTP, JSON responses), token check, `/health` |
| `tools.py` | The four tools |
| `rules_engine.py`, `routing.py` | Copied from `backend/services/`. If you change the rules there, copy them here again |
| `complaints.py` | Files and reads tickets, in the same format as the backend |
| `config.py`, `db.py` | Settings from `.env`, MongoDB connection |

## Settings (`.env`)

Copy `.env.example` to `.env` and fill it in. Never commit `.env`.

| Name | |
|---|---|
| `MONGO_URI`, `DB_NAME` | Same as the backend |
| `ANTHROPIC_KEY`, `CLAUDE_MODEL` | For `file_complaint` |
| `MCP_TOKEN` | Optional, empty by default (no authorization). If you set it, ElevenLabs must send `Authorization: Bearer <MCP_TOKEN>` |
| `ELEVENLABS_API_KEY`, `AGENT_ID`, `AGENT_PHONE_NUMBER_ID` | Same names as Hackoverflow. Kept here for when you move the "Call me" endpoint to this server; the MCP tools don't use them |
| `PORT` | Default 8001 |

## Run locally

```
cd mcp_server
python -m venv .venv
.venv\Scripts\activate          (Linux/macOS: source .venv/bin/activate)
pip install -r requirements.txt
python app.py
```

Check it: `curl http://localhost:8001/health` should return `{"ok": true, "db": "up", "auth": false}`.

## Deploy on your server

**Option A: gunicorn**

```
pip install -r requirements.txt
gunicorn -w 2 -b 0.0.0.0:8001 app:app
```

Put it behind nginx (or Caddy) with HTTPS. ElevenLabs needs an `https://` address. A simple nginx block:

```
location /mcp {
    proxy_pass http://127.0.0.1:8001/mcp;
    proxy_set_header Host $host;
    proxy_read_timeout 60s;
}
```

To keep it running, use systemd, for example `/etc/systemd/system/gramsaathi-mcp.service`:

```
[Unit]
Description=Gramsaathi MCP server
After=network.target

[Service]
WorkingDirectory=/opt/gramsaathi/mcp_server
ExecStart=/opt/gramsaathi/mcp_server/.venv/bin/gunicorn -w 2 -b 127.0.0.1:8001 app:app
Restart=always

[Install]
WantedBy=multi-user.target
```

**Option B: Docker**

```
docker build -t gramsaathi-mcp .
docker run -d --name gramsaathi-mcp --env-file .env -p 8001:8001 --restart unless-stopped gramsaathi-mcp
```

MongoDB Atlas: add your server's IP under Network Access, or the connection will time out.

## Connect it in ElevenLabs

Agent `gramsaathi` → Tools / Integrations → **Add MCP server**:

- **URL:** `https://<your-domain>/mcp`
- **Transport:** Streamable HTTP
- **Headers:** none (only needed if you set `MCP_TOKEN`)
- Let `find_schemes`, `scheme_details` and `track_complaint` run without approval.

The system prompt and other agent settings are in `backend/ELEVENLABS_AGENT.md`.

## Quick test

```
curl -s https://<your-domain>/mcp -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"find_schemes","arguments":{"state":"Andhra Pradesh","age":65,"household_bpl":true}}}'
```
