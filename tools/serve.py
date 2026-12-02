# Lokaler Testserver ohne Browser-Cache, damit nach Änderungen nie alte und neue Dateien gemischt werden.
# Lauscht auf 127.0.0.1 und ::1, damit "localhost" in jedem Browser (auch Chrome mit IPv6) sofort antwortet.
# Start: python tools/serve.py  (dann http://localhost:8123 öffnen)
import http.server, os, socket, sys, threading

class NoCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webmanifest': 'application/manifest+json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Expires', '0')
        super().end_headers()
    def log_message(self, *a):
        pass

class V6Server(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6

if __name__ == '__main__':
    os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    try:
        v6 = V6Server(('::1', port), NoCache)
        threading.Thread(target=v6.serve_forever, daemon=True).start()
    except OSError as e:
        print('IPv6 nicht verfügbar:', e)
    print(f'Drift 3D läuft auf http://localhost:{port}', flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', port), NoCache).serve_forever()
