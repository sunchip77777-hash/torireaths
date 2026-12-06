"""docs/threads-relay/Code.gs(중계 서버)를 quickjs로 돌려 tests-relay.js를 검증한다.
사용: python3 test/relay_run.py [Code.gs 경로]
기본 경로는 저장소의 docs/threads-relay/Code.gs — 비공개 사본도 같은 파일로 검증할 수 있다.
"""
import json
import pathlib
import sys

import quickjs

ROOT = pathlib.Path(__file__).resolve().parent.parent
gs_path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "docs" / "threads-relay" / "Code.gs"
code = gs_path.read_text(encoding="utf-8")
harness = (ROOT / "test" / "relay-harness.js").read_text(encoding="utf-8")
tests = (ROOT / "test" / "tests-relay.js").read_text(encoding="utf-8")

ctx = quickjs.Context()
try:
    ctx.eval(harness)
    ctx.eval(code)
    ctx.eval(tests)
except Exception as e:  # noqa: BLE001
    print("ERROR:", e)
    raise

for line in json.loads(ctx.eval("JSON.stringify(__logs)")):
    print(line)
failed = ctx.get("__failed")
failed = 0 if failed is None else int(failed)
print("\nRESULT:", "ALL PASS" if failed == 0 else f"{failed} FAILED", f"({gs_path.name})")
raise SystemExit(1 if failed else 0)
