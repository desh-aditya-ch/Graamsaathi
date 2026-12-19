"""Gramsaathi MCP server: a small Flask app the ElevenLabs phone agent connects to.

  POST /mcp      MCP over Streamable HTTP (stateless, JSON responses). Tools: see tools.py.
  GET  /health   For your load balancer / uptime check.

Run locally:   python app.py                      (port 8001)
Production:    gunicorn -w 2 -b 0.0.0.0:8001 app:app
"""
import hmac, json

from flask import Flask, Response, jsonify, request

import config
from tools import HANDLERS, TOOLS

PROTOCOLS = ("2025-06-18", "2025-03-26", "2024-11-05")
INSTRUCTIONS = ("Gramsaathi welfare data: schemes, documents, complaints. Speak results to the caller simply, in their "
                "language; never read out JSON or ids.")

app = Flask(__name__)


def _authorised() -> bool:
    if not config.MCP_TOKEN:
        return True
    h = request.headers.get("Authorization", "")
    sent = h[7:] if h.lower().startswith("bearer ") else request.headers.get("X-Gramsaathi-Token", "")
    return hmac.compare_digest(sent.encode(), config.MCP_TOKEN.encode())


def _rpc(msg: dict) -> dict | None:
    """One JSON-RPC message -> its response, or None for a notification (no reply)."""
    mid, method, params = msg.get("id"), msg.get("method"), msg.get("params") or {}
    if mid is None:
        return None
    ok = lambda result: {"jsonrpc": "2.0", "id": mid, "result": result}
    err = lambda code, text: {"jsonrpc": "2.0", "id": mid, "error": {"code": code, "message": text}}

    if method == "initialize":
        want = params.get("protocolVersion")
        return ok({"protocolVersion": want if want in PROTOCOLS else PROTOCOLS[0],
                   "capabilities": {"tools": {"listChanged": False}},
                   "serverInfo": {"name": "gramsaathi", "version": "1.0.0"},
                   "instructions": INSTRUCTIONS})
    if method == "ping":
        return ok({})
    if method == "tools/list":
        return ok({"tools": TOOLS})
    if method == "tools/call":
        name, args = params.get("name"), params.get("arguments") or {}
        fn = HANDLERS.get(name)
        if not fn:
            return err(-32602, f"Unknown tool: {name}")
        app.logger.info("tool %s %s", name, sorted(args))   # argument names only: no caller details in logs
        try:
            out, is_err = fn(args), False
        except Exception as e:
            app.logger.exception("tool %s failed: %s", name, e)
            out = {"error": "This did not work just now. Say sorry and offer to try again in a minute, "
                            "or to visit the Gramsaathi kiosk."}
            is_err = True
        return ok({"content": [{"type": "text", "text": json.dumps(out, ensure_ascii=False, default=str)}],
                   "isError": is_err})
    return err(-32601, f"Method not found: {method}")


@app.route("/mcp", methods=["POST", "GET", "DELETE"])
@app.route("/", methods=["POST"])
def mcp():
    if request.method != "POST":
        return Response(status=405, headers={"Allow": "POST"})   # no server-initiated stream
    if not _authorised():
        return jsonify({"jsonrpc": "2.0", "id": None, "error": {"code": -32001, "message": "Unauthorized"}}), 401
    body = request.get_json(silent=True)
    if body is None:
        return jsonify({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}), 400
    if isinstance(body, list):                                   # batch (protocol 2025-03-26)
        out = [r for r in (_rpc(m) for m in body if isinstance(m, dict)) if r]
        return (jsonify(out), 200) if out else Response(status=202)
    if not isinstance(body, dict):
        return jsonify({"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid request"}}), 400
    r = _rpc(body)
    return (jsonify(r), 200) if r else Response(status=202)


@app.get("/health")
def health():
    try:
        from db import db
        db.command("ping")
        return jsonify({"ok": True, "db": "up", "auth": bool(config.MCP_TOKEN)})
    except Exception:
        return jsonify({"ok": False, "db": "down"}), 503


if __name__ == "__main__":
    if not config.MCP_TOKEN:
        print("WARNING: MCP_TOKEN is empty, so anyone can call /mcp. Set it in .env before deploying.")
    app.run(host="0.0.0.0", port=config.PORT)
