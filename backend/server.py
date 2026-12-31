#!/usr/bin/env python3
"""Private, same-origin Workout web app. Run behind Tailscale Serve HTTPS.

Example:
  python3 server.py --db /path/to/workouts.sqlite3 --port 8503 \
      --allowed-host your-mac.your-tailnet.ts.net:8444
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import mimetypes
import os
import re
import sqlite3
import sys
import gzip
from functools import lru_cache
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

from backup_report import backup_status, protection_status
from database import APIError, Database, StorageUnavailable, encode
import app_icons
import server_admin
import device_sessions

MAX_BODY = 2 * 1024 * 1024
STATIC = Path(__file__).with_name("static").resolve()
CSP = "; ".join([
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:", "font-src 'self'", "connect-src 'self'",
    "frame-src https://www.openstreetmap.org/export/embed.html", "worker-src 'self'", "manifest-src 'self'", "object-src 'none'",
    "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
])


def accepts_gzip(value):
    for item in value.lower().split(','):
        parts = [part.strip() for part in item.split(';')]
        if parts[0] == 'gzip':
            try:
                return all(float(part[2:]) > 0 for part in parts[1:] if part.startswith('q='))
            except ValueError:
                return False
    return False


@lru_cache(maxsize=64)
def compressed_static(filename, modified_ns, size):
    # The stat key invalidates edited development assets; cache only public files.
    return gzip.compress(Path(filename).read_bytes(), compresslevel=6, mtime=0)


def strict_json(raw):
    def unique_object(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("Duplicate JSON field")
            result[key] = value
        return result

    def reject_constant(value):
        raise ValueError("Non-finite JSON number")

    return json.loads(raw, object_pairs_hook=unique_object, parse_constant=reject_constant)


class WorkoutServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    # Browsers and the worker fetch the whole shell concurrently through Serve.
    # The default backlog of five resets burst connections before HTTP handling.
    request_queue_size = 64

    def __init__(self, address, db, allowed_hosts=None, static_root=STATIC, time_db=None, accounts_root=None, *, accounts=None):
        self.db = db
        self.accounts = accounts
        if accounts_root:
            from accounts import Accounts
            self.accounts = Accounts(accounts_root, db)
        if self.accounts is not None:
            from presence import Presence
            self.presence = Presence(self.accounts)
        self.time_accounting = None
        if time_db is not None:
            from time_accounting import TimeAccounting
            self.time_accounting = TimeAccounting(db.path, time_db)
        self.static_root = Path(static_root).resolve()
        super().__init__(address, Handler)
        port = self.server_address[1]
        self.allowed_hosts = {f"localhost:{port}", f"127.0.0.1:{port}", *(allowed_hosts or [])}
        self.allowed_hosts = {host.lower() for host in self.allowed_hosts}


    def service_actions(self):
        if self.time_accounting:
            self.time_accounting.tick()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "Workout"
    sys_version = ""

    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def log_message(self, format, *args):
        # Body content and URL query strings may contain workout/private data.
        path = urlsplit(self.path).path if hasattr(self, "path") else ""
        safe_path = path.encode("unicode_escape").decode("ascii")[:200]
        sys.stderr.write(f"{self.log_date_time_string()} {self.command if hasattr(self, 'command') else '?'} {safe_path}\n")

    def _send(self, status, body=b"", content_type="application/json; charset=utf-8", extra=None, cache_control=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache_control or ("no-store" if content_type.startswith("application/json") else "no-cache"))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        policy = CSP
        if content_type.startswith("text/html"):
            document = gzip.decompress(body) if (extra or {}).get("Content-Encoding") == "gzip" else body
            embedded = re.search(rb'<script id="startup-controller"[^>]*>(.*?)</script>', document, re.S)
            if embedded and embedded[1] == (self.server.static_root / "startup.js").read_bytes():
                digest = base64.b64encode(hashlib.sha256(embedded[1]).digest()).decode("ascii")
                policy = policy.replace("script-src 'self' 'wasm-unsafe-eval'", "script-src 'self' 'wasm-unsafe-eval' 'sha256-" + digest + "'")
        self.send_header("Content-Security-Policy", policy)
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()")
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status, payload, extra=None):
        self._send(status, encode(payload), extra=extra)

    def _guard(self, write=False):
        # Loopback binding plus Tailscale Serve is the authentication boundary.
        # These checks additionally prevent browser cross-site requests and DNS
        # rebinding against localhost. X-Workout-Client is not an auth secret.
        hosts = self.headers.get_all("Host", [])
        if len(hosts) != 1 or hosts[0].lower() not in self.server.allowed_hosts:
            raise APIError(403, "host", "This host is not configured for Workout")
        host = hosts[0].lower()
        document_navigation = (
            self.command in {"GET", "HEAD"}
            and (not urlsplit(self.path).path.startswith("/api/") or urlsplit(self.path).path in {"/api/app-update", "/api/open-workout", "/api/app-icon"})
            and self.headers.get("Sec-Fetch-Mode") == "navigate"
            and self.headers.get("Sec-Fetch-Dest") == "document"
        )
        if self.headers.get("Sec-Fetch-Site", "").lower() in {"cross-site", "same-site"} and not document_navigation:
            raise APIError(403, "origin", "Cross-origin requests are not allowed")
        origin = self.headers.get("Origin")
        if origin:
            parsed = urlsplit(origin)
            if parsed.scheme not in {"http", "https"} or parsed.netloc.lower() != host or parsed.path or parsed.query or parsed.fragment:
                raise APIError(403, "origin", "The origin must match this app")
            if parsed.scheme == "http" and parsed.hostname not in {"127.0.0.1", "localhost", "::1"}:
                raise APIError(403, "origin", "Remote access requires HTTPS")
        if write:
            if not origin:
                raise APIError(403, "origin", "Writes require the app origin")
            if self.headers.get("X-Workout-Client") != "workout-web":
                raise APIError(403, "client", "Missing Workout client header")

    def _run(self, callback):
        self.account_row=None
        try:
            callback()
        except APIError as exc:
            row=getattr(self,'account_row',None)
            if row and row['consent'] and self.command=='POST':
                try:
                    self.server.accounts.event(row['id'],'request-failed',{'endpoint':urlsplit(self.path).path,'code':exc.payload.get('error','error')})
                except (StorageUnavailable, APIError):
                    pass
            # Rejecting before reading a request body requires a new connection.
            self.close_connection = True
            self._json(exc.status, exc.payload, {"Connection": "close"})
        except (sqlite3.OperationalError, StorageUnavailable):
            self.close_connection = True
            self._json(503, {"error": "storage_unavailable", "message": "Storage is temporarily unavailable. Your device can retry."}, {"Connection": "close", "Retry-After": "3"})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as exc:
            self.close_connection = True
            # Log only the exception class, never request or SQL data.
            sys.stderr.write(f"Workout request failed: {type(exc).__name__}\n")
            self._json(500, {"error": "internal", "message": "The server could not complete this request"}, {"Connection": "close"})

    def do_GET(self):
        self._run(self._get)

    def do_HEAD(self):
        self._run(self._get)

    def _account(self, *, pairing=False):
        if not self.server.accounts:
            return None, None, self.server.db
        actor, row = self.server.accounts.authenticate(self.headers, pairing=pairing)
        binding=self.headers.get("X-Workout-Workspace")
        if binding and (not self.server.accounts.postgres or binding!=self.server.accounts.sync_id(row)):
            raise APIError(403,"workspace","Reconnect to the original Workout profile.")
        self.account_row = row
        return actor, row, self.server.accounts.database(row)

    def _get(self):
        self._guard()
        path = urlsplit(self.path).path
        if path in {'/api/app-icon', '/api/app-icon-manifest'}:
            icon, space = app_icons.selection(urlsplit(self.path).query)
            if path == '/api/app-icon':
                self._send(200, app_icons.setup_page(icon, space), 'text/html; charset=utf-8', cache_control='no-store')
            else:
                self._send(200, encode(app_icons.manifest(self.server.static_root, icon, space)), 'application/manifest+json', cache_control='no-store')
            return
        manifest_match=re.fullmatch(r"/space/([a-z0-9-]+)/([0-9]+)/manifest.webmanifest",path)
        if manifest_match:
            base=f"/space/{manifest_match[1]}/{manifest_match[2]}/"
            manifest=json.loads((self.server.static_root/'manifest.webmanifest').read_text())
            manifest.update(id=base,start_url=base,scope=base)
            self._send(200,encode(manifest),'application/manifest+json');return
        if path == "/api/accounts/devices":
            actor,row,_=self._account()
            self._json(200, device_sessions.handle(self.server.accounts, actor, row, self.headers))
            return
        if path == "/api/accounts/home":
            auth=self.headers.get('Authorization','')
            if not self.server.accounts or not auth.startswith('Bearer ') or not 7<len(auth)<=207:
                raise APIError(401,'access','Enter your personal access code.')
            with self.server.accounts.connect() as c:
                row=c.execute('SELECT * FROM spaces WHERE token_hash=? AND active AND kind<>?',(self.server.accounts.digest(auth[7:]),'demo')).fetchone()
            if not row:
                raise APIError(401,'access','This account code is unavailable.')
            self._json(200,{'url':self.server.accounts.public(row)['url']})
            return
        if path == "/api/accounts/context":
            actor,row,db=self._account(pairing=True)
            context = self.server.accounts.context(actor,row) if row else {'enabled':False}
            if server_admin.allowed(self.server.accounts, actor, row):
                context['server_admin'] = True
            self._json(200, context)
            return
        if path == "/api/friend-site":
            private=os.environ.get('WORKOUT_PRIVATE_FRIEND_ORIGIN','')
            self._json(200,{'origin':private if re.fullmatch(r'https://[a-zA-Z0-9.-]+(?::[0-9]+)?',private) else ''})
            return
        if path == "/api/health":
            self._json(200, {**self.server.db.health(), 'time_accounting': self.server.time_accounting.status if self.server.time_accounting else {'enabled':False}})
        elif path == "/api/server-admin":
            if not getattr(self.server.accounts, "postgres", False):
                raise APIError(403, "admin", "Server administration requires PostgreSQL.")
            actor, row, _ = self._account()
            self._json(200, server_admin.overview(self.server.accounts, actor, row,
                                                  self._release_version()))
        elif path == "/api/sync-status":
            actor, row, db = self._account()
            health = db.health()
            storage = health.get("storage", "sqlite")
            details = self.headers.get("X-Workout-Integrity") == "sets-v1"
            protection = protection_status() if storage == "postgresql" else {"backup": {"state": "unknown"}}
            self._json(200, {"ok": health["ok"], "storage": storage,
                             "completed": db.completed_versions(sets=details),
                             **({"integrity": "sets-v1"} if details else {}), **protection})
        elif path == "/api/state":
            actor,row,db=self._account()
            data = db.state()
            if self.headers.get("X-Workout-Workspace") and server_admin.allowed(self.server.accounts, actor, row):
                data["server_admin"] = True
            if getattr(db, "postgres", False) and os.environ.get("WORKOUT_BACKUP_STATUS"):
                data["protection"] = protection_status()
            self._json(200, data)
        elif path == "/api/export":
            actor,row,db=self._account()
            if row and row['consent']: self.server.accounts.event(row['id'],'export')
            self._json(200, db.export(), {"Content-Disposition": 'attachment; filename="workout-export.json"'})
        elif path == "/api/app-update":
            # Existing offline workers deliberately bypass /api/. This document
            # must stay reachable even when the cached app predates updates.
            release = self._release_version()
            page = (self.server.static_root / "app-update.html").read_text(encoding="utf-8")
            self._send(200, page.replace("__WORKOUT_RELEASE__", release), "text/html; charset=utf-8", cache_control="no-store")
        elif path == "/api/app-update.js":
            self._send(200, (self.server.static_root / "app-update.js").read_bytes(), "text/javascript; charset=utf-8", cache_control="no-store")
        elif path == "/api/open-workout":
            # A stale worker excludes /api/ from its cache. Serve the current
            # document directly; its versioned asset URLs identify one release.
            self._send(200, (self.server.static_root / "index.html").read_bytes(), "text/html; charset=utf-8", cache_control="no-store")
        elif path == "/api/app-release":
            # Static release metadata only. This route never touches SQL.
            self._json(200, {"version": self._release_version()})
        elif path.startswith("/api/"):
            raise APIError(404, "not_found", "Unknown API endpoint")
        else:
            path = unquote(path)
            if "\x00" in path or "\\" in path or any(part.startswith(".") for part in path.split("/") if part):
                raise APIError(404, "not_found", "File not found")
            candidate = (self.server.static_root / ("index.html" if path == "/" or re.fullmatch(r"/space/[a-z0-9-]+/[0-9]+/",path) else path.lstrip("/"))).resolve()
            if not candidate.is_relative_to(self.server.static_root) or not candidate.is_file():
                raise APIError(404, "not_found", "File not found")
            content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
            if candidate.suffix == ".js":
                content_type = "text/javascript"
            elif candidate.suffix == ".webmanifest":
                content_type = "application/manifest+json"
            if content_type.startswith("text/"):
                content_type += "; charset=utf-8"
            headers = {"Service-Worker-Allowed": "/"} if candidate.name == "sw.js" else {}
            body = candidate.read_bytes()
            if candidate.suffix in {'.js', '.mjs', '.css', '.html', '.json', '.svg'} and len(body) >= 1024:
                headers['Vary'] = 'Accept-Encoding'
                if accepts_gzip(self.headers.get('Accept-Encoding', '')):
                    stat = candidate.stat()
                    body = compressed_static(str(candidate), stat.st_mtime_ns, stat.st_size)
                    headers['Content-Encoding'] = 'gzip'
            immutable = re.fullmatch(r'/(?:anatomy/)?releases/[A-Za-z0-9._-]+/.+', path) or re.fullmatch(r'/anatomy/models/[a-f0-9]{64}\.glb\.gz', path)
            self._send(200, body, content_type, headers, cache_control='public, max-age=31536000, immutable' if immutable else None)

    def _release_version(self):
        try:
            worker = (self.server.static_root / "sw.js").read_text(encoding="utf-8")
        except OSError:
            raise APIError(503, "update_unavailable", "The app update is not ready")
        release = re.search(r"const VERSION=['\"]([A-Za-z0-9._-]+)['\"]", worker)
        if not release:
            raise APIError(503, "update_unavailable", "The app update is not ready")
        return release.group(1)

    def _stream_chat(self, payload, reply):
        started = False

        def send(event):
            nonlocal started
            if not started:
                self.close_connection = True
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-store, no-transform")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Connection", "close")
                self.end_headers()
                started = True
            self.wfile.write(b"data: " + encode(event).encode("utf-8") + b"\n\n")
            self.wfile.flush()

        try:
            result = reply(payload, lambda delta: send({"delta": delta}))
        except APIError as error:
            if not started:
                raise
            send({"error": str(error)})
        else:
            send(result)

    def do_POST(self):
        self._run(self._post)

    def _post(self):
        self._guard(write=True)
        path=urlsplit(self.path).path
        account_request=path in ("/api/accounts/devices","/api/accounts/admin","/api/accounts/update","/api/accounts/presence")
        import_request = path == "/api/history-import"
        if not account_request and not import_request and path not in ("/api/mutate","/api/native-import","/api/community","/api/axo/chat","/api/friends","/api/social-bridge"):
            raise APIError(404, "not_found", "Unknown API endpoint")
        if self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower() != "application/json":
            raise APIError(415, "content_type", "Send application/json")
        if self.headers.get("Transfer-Encoding"):
            raise APIError(400, "request", "Transfer-Encoding is not supported")
        lengths = self.headers.get_all("Content-Length", [])
        try:
            if len(lengths) != 1:
                raise ValueError()
            length = int(lengths[0])
            if length < 1:
                raise ValueError()
        except ValueError:
            raise APIError(400, "request", "A valid Content-Length is required")
        if length > (8 * 1024 * 1024 if import_request or path in ("/api/community","/api/social-bridge") else MAX_BODY):
            raise APIError(413, "too_large", "Import requests must be smaller than 8 MB" if import_request else "Workout changes must be smaller than 2 MB")
        raw = self.rfile.read(length)
        if len(raw) != length:
            raise APIError(400, "request", "Incomplete request body")
        try:
            payload = strict_json(raw.decode("utf-8"))
        except (ValueError, UnicodeError, RecursionError):
            raise APIError(400, "json", "Send a valid JSON object with finite numbers and unique fields")
        if path == "/api/accounts/devices":
            actor,row,_=self._account(pairing=isinstance(payload,dict) and payload.get('action')=='register')
            self._json(200, device_sessions.handle(self.server.accounts,actor,row,self.headers,payload,write=True))
            return

        if path=="/api/social-bridge":
            from social_bridge import authorized,serve
            if not getattr(self.server.accounts,'postgres',False) or not authorized(self.headers):
                raise APIError(403,'access','Private social service required.')
            return self._json(200,serve(self.server,payload))
        actor,row,db=self._account()
        if path == "/api/axo/chat":
            if not row or row['id'] != 'owner' or actor['id'] != 'owner':
                raise APIError(403, "owner", "Axo chat requires the owner account.")
            from axo_chat import reply
            if self.headers.get("Accept") == "text/event-stream":
                return self._stream_chat(payload, reply)
            return self._json(200, reply(payload))
        if account_request:
            if not self.server.accounts: raise APIError(404,'accounts','Accounts are not enabled on this test server.')
            result=self.server.presence.handle(actor,row,payload) if path.endswith('/presence') else self.server.accounts.admin(actor,payload) if path.endswith('/admin') else self.server.accounts.update(actor,row,payload)
            self._json(200,result);return
        if row and row['kind'] in ('real','developer') and not row['consent']:
            raise APIError(403,'setup','Finish alpha setup before syncing changes.')
        if path in ("/api/native-import","/api/community","/api/friends"):
            if not row or not db.postgres or actor['id']!=row['id'] or row['kind']=='demo':
                raise APIError(403,'account','Use your own PostgreSQL account.')
            if path == "/api/friends":
                from friend_invites import handle
                return self._json(200,handle(self.server.accounts,row,payload))
            if path == "/api/community":
                from community import handle
                self._json(200,handle(self.server.accounts,row,payload))
                return
            if not self.headers.get("X-Workout-Workspace"):
                raise APIError(403,"workspace","Link a personal profile first.")
            operations = payload.get("operations") if isinstance(payload,dict) else None
            if not isinstance(operations,list) or not 1<=len(operations)<=32:
                raise APIError(400,"input","Send up to 32 changes.")
            review = payload.get("review_duplicates") is True
            results=[]
            for operation in operations:
                try:
                    result=db.mutate(operation,initial=True,review_duplicates=review)
                except APIError as exc:
                    if exc.payload.get("error") not in ("conflict", "duplicate_candidate") or not exc.payload.get("current"):
                        raise
                    self._json(200,{"results":results,"conflict":{**exc.payload,"op_id":operation["op_id"]}})
                    return
                results.append({"op_id":operation["op_id"],**result})
            self._json(200,{"results":results})
            return
        if import_request:
            from history_import import handle
            result = handle(db, payload)
        else:
            result = db.mutate(payload)
        if row and row['consent']:
            self.server.accounts.event(row['id'],'import' if import_request else 'workout-completed' if payload.get('kind')=='session' and payload.get('entity',{}).get('status')=='completed' else 'saved',{'action':str(payload.get('action',payload.get('kind','')))[:40]},event_id=None if import_request else row['id']+':'+str(payload.get('op_id','')))
        if (not row or row['id']=='owner') and self.server.time_accounting and (payload.get('kind') == 'session' or import_request and payload.get('action') in ['commit', 'review', 'undo']):
            self.server.time_accounting.request()
        self._json(200, result)

    def do_OPTIONS(self):
        self._run(lambda: self._method_not_allowed())

    def do_PUT(self):
        self._run(lambda: self._method_not_allowed())

    do_PATCH = do_PUT
    do_DELETE = do_PUT

    def _method_not_allowed(self):
        self._guard()
        raise APIError(405, "method", "Use GET or POST")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1", choices=["127.0.0.1"], help="Loopback only; use Tailscale Serve for private HTTPS")
    parser.add_argument("--port", type=int, default=8503)
    storage = parser.add_mutually_exclusive_group()
    storage.add_argument("--db", help="SQLite path (default storage)")
    storage.add_argument("--postgres", action="store_true", help="Use PostgreSQL with private accounts via PG* settings")
    parser.add_argument("--container", action="store_true", help="Bind inside the isolated Compose network")
    parser.add_argument("--owner-code", choices=("initial", "rotate"), help="Local PostgreSQL enrollment command")
    parser.add_argument("--allowed-host", action="append", default=[], help="Additional exact Host value, including external port when nonstandard")
    parser.add_argument("--time-db", help="Existing migrated central SQL database for completed-workout accounting")
    parser.add_argument("--accounts-root", help="Private alpha account registry and isolated databases")
    parser.add_argument("--backup", metavar="DESTINATION", help="Create an SQLite online backup then exit")
    args = parser.parse_args()
    accounts = None
    if args.postgres:
        if args.accounts_root or args.backup or args.time_db:
            parser.error("SQLite account, backup and time projection options cannot be used with PostgreSQL.")
        from postgres import PostgresAccounts
        try:
            accounts = PostgresAccounts()
            db = accounts.owner_db
            if args.owner_code:
                token = accounts.issue_initial_code() if args.owner_code == "initial" else accounts.bootstrap()
                if token:
                    print(token)
                return
            db.health()
        except Exception as exc:
            sys.exit(f"PostgreSQL startup failed ({type(exc).__name__}). Check settings and run setup.sh.")
        if args.container:
            args.host = "0.0.0.0"
        public_host = os.environ.get("WORKOUT_ALLOWED_HOST", "").strip()
        if public_host:
            args.allowed_host.append(public_host)
    else:
        if args.container or args.owner_code:
            parser.error("--container and --owner-code require --postgres")
        db = Database(args.db or os.environ.get("WORKOUT_DB", str(Path(__file__).with_name("data") / "workouts.sqlite3")))
    if args.backup:
        print(f"Backup created: {db.backup(args.backup)}")
        return
    server = WorkoutServer((args.host, args.port), db, args.allowed_host, time_db=args.time_db, accounts_root=args.accounts_root, accounts=accounts)
    owner_access = None
    if args.accounts_root and args.allowed_host:
        from owner_access import start
        owner_access = start(server.accounts, 'https://'+args.allowed_host[0])
    print(f"Workout ready at http://{args.host}:{server.server_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        if owner_access: owner_access.shutdown(); owner_access.server_close()


if __name__ == "__main__":
    main()
