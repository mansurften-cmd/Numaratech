"""Serves ./dist with the Content-Security-Policy from public/_headers, so the
harness sees what a visitor's browser would allow.

Usage: python3 scripts/verify/serve-with-csp.py 4322

One thread per connection: the harness opens many pages at once, and browsers
open spare connections they may never use, which stalls a single-threaded
server. The policy is read again on every request, so an edit to _headers does
not need a restart. GET only: the form endpoint needs `wrangler dev`.
"""
import functools
import http.server
import pathlib
import sys


def policy():
    for line in pathlib.Path('public/_headers').read_text().splitlines():
        if line.strip().startswith('Content-Security-Policy:'):
            return line.split(':', 1)[1].strip()
    raise SystemExit('public/_headers sets no Content-Security-Policy')


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', policy())
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256

    def handle_error(self, request, client_address):
        pass  # a page closed mid-download


Server(('127.0.0.1', int(sys.argv[1])), functools.partial(Handler, directory='dist')).serve_forever()
