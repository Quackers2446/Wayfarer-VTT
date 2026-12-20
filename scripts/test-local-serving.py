"""Check that a local page and its lazy imports load fresh application modules."""
from functools import partial
from http.server import ThreadingHTTPServer
import re
from threading import Thread
import unittest
from urllib.parse import urljoin
from urllib.request import Request, urlopen

from serve import CampaignHandler, MODULE_PREFIX, PROJECT


class LocalServingTests(unittest.TestCase):
    def test_desk_and_arena_use_fresh_module_urls(self):
        handler = partial(CampaignHandler, directory=str(PROJECT / "dist"))
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        thread = Thread(target=server.serve_forever)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)
        origin = f"http://127.0.0.1:{server.server_port}"

        def arena_root():
            with urlopen(origin + "/arena.html", timeout=5) as page:
                self.assertEqual(page.headers["Cache-Control"], "no-store")
                markup = page.read().decode()
            return re.search(r'name="wayfarer-module-root" content="([^"]+)"', markup)[1]

        with urlopen(origin + "/", timeout=5) as page:
            markup = page.read().decode()
            self.assertRegex(markup, rf'src="{MODULE_PREFIX}[a-f0-9]+/app\.mjs')

        first, second = arena_root(), arena_root()
        self.assertTrue(first.startswith(MODULE_PREFIX))
        self.assertNotEqual(first, second)
        dependency = urljoin(origin + first + "pixel/figures.mjs", "../actor-space.mjs")
        request = Request(dependency, headers={"If-Modified-Since": "Wed, 31 Dec 2099 23:59:59 GMT"})
        with urlopen(request, timeout=5) as module:
            self.assertEqual(module.status, 200)
            self.assertEqual(module.headers["Cache-Control"], "no-store")
            self.assertIn(b"export const figureScale", module.read())


if __name__ == "__main__":
    unittest.main()
