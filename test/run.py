"""index.html의 앱 스크립트를 quickjs로 실행해 tests.js 검증을 돌린다.
사용: python3 test/run.py
"""
import re
import pathlib
import quickjs

ROOT = pathlib.Path(__file__).resolve().parent.parent
html = (ROOT / "index.html").read_text(encoding="utf-8")
scripts = re.findall(r"<script>(.*?)</script>", html, re.S)
app = scripts[0]
harness = (ROOT / "test" / "harness.js").read_text(encoding="utf-8")
import sys
TESTS = sys.argv[1] if len(sys.argv) > 1 else "tests.js"
tests = (ROOT / "test" / TESTS).read_text(encoding="utf-8")

ctx = quickjs.Context()
try:
    ctx.eval(harness)
    ctx.eval(app)
    ctx.eval(tests)
except Exception as e:  # noqa: BLE001
    print("ERROR:", e)
    raise

logs = ctx.eval("JSON.stringify(__logs)")
import json
for line in json.loads(logs):
    print(line)
failed = ctx.get("__failed")
failed = 0 if failed is None else int(failed)
print("\nRESULT:", "ALL PASS" if failed == 0 else f"{failed} FAILED")
raise SystemExit(1 if failed else 0)
