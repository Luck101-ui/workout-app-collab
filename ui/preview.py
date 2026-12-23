"""Serve only UI reference files and authored static assets on loopback. No app API."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path=unquote(urlsplit(self.path).path)
        if path=='/':self.path='/ui/gallery.html';path=self.path
        candidate=(ROOT/path.lstrip('/')).resolve()
        allowed=(candidate.is_relative_to(ROOT/'ui') or candidate.is_relative_to((ROOT/'static').resolve())) and candidate.is_file() and not {'releases','vendor'}.intersection(candidate.relative_to(ROOT).parts)
        if not allowed:self.send_error(404);return
        super().do_GET()
    def do_HEAD(self):self.send_error(405)
    def log_message(self,*args):pass
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--port',type=int,default=8514);args=p.parse_args()
    print(f'UI gallery: http://127.0.0.1:{args.port}/',flush=True)
    ThreadingHTTPServer(('127.0.0.1',args.port),lambda *a,**k:Handler(*a,directory=str(ROOT),**k)).serve_forever()
