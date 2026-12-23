#!/usr/bin/env python3
"""Scan the backend over a fake machine. Reports go to build/dast/.

    uv run --group dast python scripts/dast.py api [--deep]    # Schemathesis
    uv run --group dast python scripts/dast.py zap [--deep]    # OWASP ZAP, needs podman

Fails when the scanner finds something, when a route never answered with success (then the scan
says nothing about it), when a message got lost, or when the target tried to leave its folder.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
# ghcr.io/zaproxy/zaproxy:stable with ZAP 2.17.1, looked up on 2026-12-23.
ZAP = "ghcr.io/zaproxy/zaproxy@sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c"
# More attacks per input. ZAP's script has no option for it, only this hook.
STRONGER = """\
def zap_active_scan(zap, target, policy):
    for rule in zap.ascan.scanners(policy):
        zap.ascan.set_scanner_attack_strength(rule["id"], "HIGH", policy)
"""
CONTAINER = f"cs-dast-zap-{os.getpid()}"


def api(url: str, out: Path, deep: bool) -> list[str]:
    # A pull request always gets the same calls, so it can't fail for something it did not change.
    # The weekly run makes up new ones.
    depth = ["--max-examples", "1000"] if deep else ["--max-examples", "50", "--generation-deterministic"]
    return [
        *(str(Path(sys.executable).with_name("st")), "--config-file", str(SCRIPTS / "dast_schemathesis.toml")),
        *("run", f"{url}/openapi.json", *depth, "--report", "junit,har", "--report-dir", str(out)),
    ]


def zap(url: str, out: Path, deep: bool) -> list[str]:
    shutil.copy(SCRIPTS / "dast_zap.tsv", out)
    port = url.rsplit(":", 1)[-1]
    # By default the container has its own network, where only this one port leads to this machine:
    # other local servers, such as a real Hermes, are out of reach. ZAP_NETWORK=host is for CI.
    network = os.environ.get("ZAP_NETWORK", f"pasta:-T,{port}")
    minutes = 30 if deep else 10  # far more than it needs: ZAP drops the rest of its rules at this limit
    # -silent: no updates and no telemetry, so the digest also pins the rules.
    # 1 + 2 + 16: attack the query, the body and the path. ZAP leaves out the path, where the session ID is.
    settings = f"-silent -config scanner.injectable=19 -config scanner.maxScanDurationInMins={minutes}"
    if deep:
        (out / "hooks.py").write_text(STRONGER)
    return [
        *("podman", "run", "--rm", "--name", CONTAINER, f"--network={network}"),
        *("--userns=keep-id:uid=1000,gid=1000", "--volume", f"{out}:/zap/wrk:rw", ZAP),
        *("zap-api-scan.py", "-t", f"{url}/openapi.json", "-f", "openapi", "-c", "dast_zap.tsv"),
        *("-J", "zap.json", "-r", "zap.html", "-z", settings, *(("--hook", "hooks.py") if deep else ())),
    ]


def problems(outcome: dict) -> list[str]:
    """What is wrong with the run itself, whatever the scanner said."""
    found = [f"{route} never succeeded" for route, seen in outcome["calls"].items() if not seen.get("200")]
    if outcome["sent"] != outcome["received"]:
        found.append(f"{outcome['sent']} messages were accepted, but {outcome['received']} arrived")
    return found + [f"the target was stopped from doing this: {action}" for action in outcome["blocked"]]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scan", choices=("api", "zap"))
    parser.add_argument("--deep", action="store_true", help="take much longer, with new random calls")
    options = parser.parse_args()
    out = ROOT / "build/dast" / options.scan
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)

    counts = out / "calls.json"
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
    scanner = None
    target = subprocess.Popen(
        [sys.executable, str(SCRIPTS / "dast_target.py"), "--report", str(counts)], stdout=subprocess.PIPE, text=True
    )
    try:
        url = target.stdout.readline().strip()  # printed once it listens
        if not url:
            return target.wait() or 1
        scan = {"api": api, "zap": zap}[options.scan](url, out, options.deep)
        scanner = subprocess.Popen(scan)
        code = scanner.wait()
    finally:
        # Also when this is stopped early. ZAP ignores the signal that ends the others.
        if options.scan == "zap" and scanner and scanner.poll() is None:
            subprocess.run(["podman", "rm", "--force", "--time", "0", CONTAINER], stdout=subprocess.DEVNULL)
        for process in (scanner, target):
            if process:
                process.terminate()
                process.wait()

    outcome = json.loads(counts.read_text())
    for route, seen in outcome["calls"].items():
        print(f"{route}: {', '.join(f'{n} x {status}' for status, n in sorted(seen.items())) or 'never called'}")
    failed = problems(outcome)
    print(*(f"FAILED: {problem}" for problem in failed), sep="\n")
    return code or bool(failed)


if __name__ == "__main__":
    sys.exit(main())
