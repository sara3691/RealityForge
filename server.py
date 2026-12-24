"""Local RealityForge server. The editor and shared presence need only Python 3.10+."""
import argparse
import importlib.util
import json
import math
import re
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

BASE = Path(__file__).resolve().parent
rooms = {}
lock = threading.Lock()
processor = threading.Semaphore(1)


def colmap_ready():
    return all(importlib.util.find_spec(p) is not None for p in ('pycolmap', 'numpy', 'PIL'))


def prune(now):
    for rid in list(rooms):
        if now - rooms[rid]['seen'] > 3600:
            del rooms[rid]


class Handler(BaseHTTPRequestHandler):
    def send_data(self, obj, code=200, mime='application/json'):
        payload = obj if isinstance(obj, bytes) else json.dumps(obj, allow_nan=False, separators=(',', ':')).encode()
        self.send_response(code)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(payload)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ('/', '/RealityForge.html'):
            return self.send_data((BASE / 'RealityForge.html').read_bytes(), mime='text/html; charset=utf-8')
        if path == '/capabilities':
            return self.send_data({'colmap': colmap_ready()})
        if path == '/favicon.ico':
            return self.send_data(b'', 204)
        if re.fullmatch(r'/session/[a-f0-9]{16}', path):
            with lock:
                prune(time.monotonic())
                room = rooms.get(path.split('/')[-1])
            if room:
                return self.send_data(room['scene'])
        self.send_data({'error': 'Not found'}, 404)

    def do_POST(self):
        path = urlsplit(self.path).path
        origin = self.headers.get('Origin')
        if origin and urlsplit(origin).netloc != self.headers.get('Host'):
            return self.send_data({'error': 'Same origin only'}, 403)
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return self.send_data({'error': 'Invalid Content-Length'}, 400)
        if length <= 0 or length > (2048 if path.startswith('/presence/') else 48*1024**2):
            return self.send_data({'error': 'Request too large or empty'}, 413)
        try:
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError('Expected an object')
            now = time.monotonic()
            if path == '/session':
                if not isinstance(data.get('name'), str) or len(data['name']) > 100:
                    raise ValueError('Invalid title')
                scan = data.get('data')
                if scan is not None:
                    if not isinstance(scan, dict) or not isinstance(scan.get('parts'), list):
                        raise ValueError('Invalid scene')
                    if not 1 <= len(scan['parts']) <= 100:
                        raise ValueError('Invalid object count')
                    for part in scan['parts']:
                        if not isinstance(part, dict):
                            raise ValueError('Invalid part')
                        points = part['points']
                        if not isinstance(points, list) or len(points) % 6 or not all(
                                not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(v) and abs(v) < 1e6 for v in points):
                            raise ValueError('Invalid point data')
                with lock:
                    prune(now)
                    if len(rooms) >= 12:
                        raise ValueError('Session limit reached')
                    rid = secrets.token_hex(8)
                    rooms[rid] = {'scene': data, 'people': {}, 'seen': now}
                return self.send_data({'room': rid})
            if re.fullmatch(r'/presence/[a-f0-9]{16}', path):
                uid, pos = data['user'], data['position']
                if not isinstance(uid, str) or not re.fullmatch('[0-9]{1,24}', uid) or not isinstance(pos, list) or len(pos) != 3 or not all(
                        not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(v) and abs(v) < 1e6 for v in pos):
                    raise ValueError('Invalid position')
                with lock:
                    prune(now)
                    room = rooms.get(path.split('/')[-1])
                    if not room:
                        return self.send_data({'error': 'Session expired'}, 404)
                    people = {key: pair for key, pair in room['people'].items() if now-pair[0] < 4}
                    if uid not in people and len(people) >= 16:
                        raise ValueError('Session full')
                    people[uid] = (now, pos)
                    room.update(people=people, seen=now)
                    result = {key: v[1] for key, v in people.items() if key != uid}
                return self.send_data(result)
            if path == '/reconstruct':
                if not colmap_ready():
                    return self.send_data({'error': 'Install the Python scan dependencies first.'}, 503)
                if not processor.acquire(blocking=False):
                    return self.send_data({'error': 'Another reconstruction is in progress.'}, 409)
                try:
                    from reconstruct import reconstruct
                    return self.send_data(reconstruct(data['frames']))
                except Exception as exc:
                    print('Reconstruction error:', repr(exc), flush=True)
                    return self.send_data({'error': 'COLMAP could not reconstruct this clip. Check the server log and try sharper overlapping views.'}, 422)
                finally:
                    processor.release()
            self.send_data({'error': 'Not found'}, 404)
        except (ValueError, KeyError, TypeError, OverflowError):
            self.send_data({'error': 'Invalid request'}, 400)

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', default=8765, type=int)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    url = f'http://{args.host}:{args.port}/'
    print('RealityForge running at', url, flush=True)
    if args.open:
        threading.Timer(.35, lambda: webbrowser.open(url)).start()
    server.serve_forever()

