"""Run the browser checks against a local copy of the Pages site."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading

with tempfile.TemporaryDirectory() as tmp:
    site = Path(tmp) / 'site'
    subprocess.run(['sh', 'build.sh', site], check=True)
    shutil.copy('test.html', site)
    handler = partial(SimpleHTTPRequestHandler, directory=str(site))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        chrome = shutil.which('google-chrome') or shutil.which('chromium')
        if not chrome:
            raise SystemExit('Установите Chrome или Chromium')
        run = subprocess.run([
            chrome, '--headless', '--user-data-dir=' + tmp + '/profile',
            '--host-resolver-rules=MAP *.googleapis.com ~NOTFOUND, MAP *.gstatic.com ~NOTFOUND',
            '--virtual-time-budget=15000', '--dump-dom',
            f'http://127.0.0.1:{server.server_port}/test.html',
        ], capture_output=True, text=True, timeout=45)
        server.shutdown()
        print(run.stdout.split('<iframe')[0])
        if run.returncode or 'data-passed="yes"' not in run.stdout:
            raise SystemExit(run.stderr[-700:] or 'Ошибка тестирования')
