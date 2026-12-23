"""Local-only owner enrollment; this port is never published through Tailscale."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from html import escape
import threading

def start(accounts,host_url,port=8506):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def page(self,body,status=200):
            raw=('<!doctype html><html><meta name="viewport" content="width=device-width"><title>Workout owner access</title><body><h1>Workout owner access</h1>'+body+'</body></html>').encode()
            self.send_response(status);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.send_header('Referrer-Policy','no-referrer');self.send_header('X-Frame-Options','DENY');self.end_headers();self.wfile.write(raw)
        def do_GET(self):
            if self.headers.get('Host') not in (f'127.0.0.1:{port}',f'localhost:{port}'):self.page('Use localhost on the Mac.',403);return
            self.page('<p>Issue administrator access for this browser. This replaces the previous administrator code; other owner devices will need the new link. Tester access is unchanged.</p><form method="post"><button>Issue owner access</button></form>')
        def do_POST(self):
            if self.headers.get('Host') not in (f'127.0.0.1:{port}',f'localhost:{port}') or self.headers.get('Origin') not in (f'http://127.0.0.1:{port}',f'http://localhost:{port}'):
                self.page('Open this page directly on the Mac.',403);return
            token=accounts.bootstrap()
            self.page('<p>Keep this link private. It also opens your profile on your other devices.</p><a href="'+escape(host_url+'/#access='+token,quote=True)+'">Open my developer profile</a>')
    server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return server
