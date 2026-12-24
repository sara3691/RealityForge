import io
import json
import unittest
from server import Handler, rooms, prune


class Request:
    def __init__(self, raw):
        self.input = io.BytesIO(raw)
        self.output = bytearray()

    def makefile(self, *args, **kw):
        return self.input

    def sendall(self, content):
        self.output.extend(content)


def request(path, data=None, origin='http://localhost'):
    body = json.dumps(data).encode() if data is not None else b''
    method = 'POST' if data is not None else 'GET'
    raw = (f'{method} {path} HTTP/1.1\r\nHost: localhost\r\nOrigin: {origin}\r\n'
           f'Content-Length: {len(body)}\r\n\r\n').encode() + body
    conn = Request(raw)
    Handler(conn, ('127.0.0.1', 50000), None)
    header, content = bytes(conn.output).split(b'\r\n\r\n', 1)
    return int(header.split()[1]), json.loads(content) if 'application/json' in header.decode() else content


class SessionTest(unittest.TestCase):
    def setUp(self):
        rooms.clear()

    def test_two_users(self):
        scene = {'name': 'Room', 'data': {'parts': [{'points': [1, 2, 3, 128, 254, 80]}]}}
        rid = request('/session', scene)[1]['room']
        self.assertEqual(request('/session/'+rid), (200, scene))
        path = '/presence/'+rid
        first = {'user': '23', 'position': [3, 2, 1]}
        second = {'user': '45', 'position': [4, 2, 1]}
        self.assertEqual(request(path, first), (200, {}))
        self.assertEqual(request(path, second), (200, {'23': first['position']}))
        self.assertEqual(request(path, first), (200, {'45': second['position']}))
        prune(rooms[rid]['seen']+3601)
        self.assertEqual(request(path, first)[0], 404)

    def test_routes(self):
        self.assertIn(b'RealityForge', request('/')[1])
        self.assertIn('colmap', request('/capabilities')[1])
        self.assertEqual(request('/session', {'name': 'Test'}, 'https://other.invalid')[0], 403)
        self.assertEqual(request('/session', {'name': 4})[0], 400)
        self.assertEqual(request('/server.py')[0], 404)

