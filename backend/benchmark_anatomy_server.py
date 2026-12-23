"""Disposable benchmark only: shared 10 Mbit/s link, 80 ms per anatomy request."""
import sys, time, threading
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import server
from database import Database
rate = float(sys.argv[4]) * 1_000_000 / 8
lock = threading.Lock()
next_byte = 0.0
class LimitedWriter:
    def __init__(self, target): self.target = target
    def write(self, data):
        global next_byte
        for start in range(0, len(data), 8192):
            block = data[start:start+8192]
            with lock:
                now = time.monotonic()
                next_byte = max(now, next_byte) + len(block) / rate
                delay = next_byte - now
            time.sleep(delay)
            self.target.write(block)
        return len(data)
    def __getattr__(self, key): return getattr(self.target, key)
Original = server.Handler
class LimitedHandler(Original):
    def _send(self, *args, **kwargs):
        original = self.wfile
        try:
            if '/anatomy/' in self.path:
                time.sleep(.08)
                self.wfile = LimitedWriter(original)
            return super()._send(*args, **kwargs)
        finally: self.wfile = original
server.Handler = LimitedHandler
app = server.WorkoutServer(('127.0.0.1', int(sys.argv[2])), Database(sys.argv[3]), [])
print('Ready', flush=True)
app.serve_forever()
