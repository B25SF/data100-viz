"""Shared Playwright setup for the tools in this folder.

Env vars:
  VIZ_URL   page to test (default http://localhost:8765/index.html)
  CHROME    path to a Chrome/Chromium binary (default: Playwright's bundled Chromium)
"""
import os

URL = os.environ.get('VIZ_URL', 'http://localhost:8765/index.html')
HERE = os.path.dirname(os.path.abspath(__file__))
# SwiftShader gives WebGL in headless mode without a GPU.
ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']


async def launch(p):
    kw = {'args': ARGS}
    if os.environ.get('CHROME'):
        kw['executable_path'] = os.environ['CHROME']
    return await p.chromium.launch(**kw)
