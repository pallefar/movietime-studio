#!/usr/bin/env python3
"""Run one GPU job on Google Colab and always release the runtime afterwards.

new runtime -> upload inputs -> run script -> download outputs -> stop -> verify.

The runtime is released on success, error, Ctrl-C, SIGTERM and SIGHUP by this
process. A detached watchdog releases it if this process is killed outright or
overruns --max-minutes. Exit codes: the job's own code, 124 when out of time,
3 when the runtime could NOT be confirmed stopped (it may still be billing).
"""
import argparse
import hashlib
import json
import os
import re
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import uuid



def colab_command():
    """The CLI, checking certificates against the Mac's own trust store.

    Behind a proxy with its own certificate the CLI's bundled list fails.
    """
    if os.environ.get("COLAB_BIN"):
        return [os.environ["COLAB_BIN"]]
    exe = shutil.which("colab") or os.path.expanduser("~/.local/bin/colab")
    python = os.path.join(os.path.dirname(os.path.realpath(exe)), "python")
    if not os.path.exists(python):
        return [exe]
    return [python, "-c", "import sys, truststore; truststore.inject_into_ssl(); "
            "sys.argv[0] = 'colab'; from colab_cli.cli import main; main()"]


COLAB = colab_command()
SCALE = float(os.environ.get("COLAB_JOB_TIME_SCALE", "1"))  # tests only
PART = int(os.environ.get("COLAB_JOB_PART_BYTES", 24 * 1024 * 1024))
STOP_WAITS = (0, 3, 10, 30, 60)
GRACE = 120  # seconds the watchdog allows past the deadline
LINE = re.compile(r"^\[(.+?)\] (\S+) \|", re.M)


class OutOfTime(Exception):
    pass


class JobError(Exception):
    pass


def say(msg):
    try:
        print(f"[colab-job] {msg}", file=sys.stderr, flush=True)
    except OSError:
        pass  # the terminal is gone; cleanup must carry on


def colab(*args, timeout=180):
    """Run a colab command that must never prompt, returning (code, output)."""
    try:
        p = subprocess.run([*COLAB, *args], stdin=subprocess.DEVNULL, text=True,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           timeout=timeout)
        return p.returncode, p.stdout
    except subprocess.TimeoutExpired:
        return 124, "timed out"


def server_sessions():
    """{endpoint: name} for every runtime on the account, or None if unknown."""
    code, out = colab("sessions")
    if code != 0:
        return None
    found = {ep: name for name, ep in LINE.findall(out)}
    if not found and "No active sessions" not in out:
        return None
    return found


def release(name, endpoint):
    """Stop our runtime and confirm with the server that it is gone."""
    for wait in STOP_WAITS:
        time.sleep(wait * SCALE)
        colab("stop", "-s", name)
        live = server_sessions()
        if live is None:
            continue
        if name not in live.values() and endpoint not in live:
            return True
        if endpoint in live:
            colab("stop", "-s", endpoint)
            live = server_sessions()
            if live is not None and endpoint not in live:
                return True
    return False


def watchdog(fd, name, deadline):
    """Release the runtime if the parent dies (pipe EOF) or overruns."""
    for s in (signal.SIGINT, signal.SIGHUP, signal.SIGTERM):
        signal.signal(s, signal.SIG_IGN)
    endpoint, buf = "", b""
    while True:
        # Short waits against the wall clock, so time asleep counts too.
        left = deadline - time.time()
        if left <= 0:
            break
        if not select.select([fd], [], [], min(left, 30))[0]:
            continue
        chunk = os.read(fd, 4096)
        if not chunk:
            break
        buf += chunk
        for line in buf.decode().splitlines():
            if line.startswith("endpoint "):
                endpoint = line.split(" ", 1)[1]
            if line == "released":
                return
    # An allocation may still be in flight when the parent dies.
    if not endpoint:
        time.sleep(20 * SCALE)
    say(f"watchdog: releasing '{name}'")
    ok = release(name, endpoint)
    say("watchdog: released" if ok else
        f"watchdog: COULD NOT confirm '{name}' stopped. Run: colab sessions")


def start_watchdog(name, deadline):
    r, w = os.pipe()
    log = os.path.join(tempfile.gettempdir(), f"colab-watchdog-{name}.log")
    with open(log, "ab") as f:
        subprocess.Popen(
            [sys.executable, os.path.abspath(__file__), "_watchdog", str(r), name,
             repr(deadline)],
            pass_fds=(r,), start_new_session=True,
            stdin=subprocess.DEVNULL, stdout=f, stderr=f)
    os.close(r)
    return w, log


def split_pair(text, flag):
    a, sep, b = text.rpartition("=>")
    if not sep or not a.strip() or not b.strip():
        raise SystemExit(f"{flag} needs 'FROM=>TO', got: {text}")
    return a.strip(), b.strip()


def sha(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


class Job:
    def __init__(self, name, deadline, tmp):
        self.name, self.deadline, self.tmp = name, deadline, tmp

    def left(self):
        s = self.deadline - time.time()
        if s <= 0:
            raise OutOfTime()
        return s

    def step(self, *args, what):
        code, out = colab(*args, timeout=self.left())
        self.left()
        if code != 0:
            raise JobError(f"{what} failed: {out.strip()[-600:]}")
        return out

    def python(self, code, what):
        path = os.path.join(self.tmp, "step.py")
        with open(path, "w") as f:
            f.write(code)
        return self.step("exec", "-s", self.name, "-f", path, "--timeout", "900",
                         what=what)

    # Files travel in parts: the CLI holds each file in memory as base64.
    def upload(self, local, remote):
        part = os.path.join(self.tmp, "up.part")
        n = 0
        with open(local, "rb") as f:
            while True:
                data = f.read(PART)
                if not data and n:
                    break
                with open(part, "wb") as g:
                    g.write(data)
                self.step("upload", "-s", self.name, part, f"/content/_up.{n}",
                          what=f"upload of {local}")
                n += 1
        self.python(
            "import os, hashlib\n"
            f"dst = {remote!r}\n"
            "os.makedirs(os.path.dirname(dst) or '.', exist_ok=True)\n"
            "h = hashlib.sha256()\n"
            "with open(dst, 'wb') as out:\n"
            f"    for i in range({n}):\n"
            "        p = f'/content/_up.{i}'\n"
            "        d = open(p, 'rb').read(); h.update(d); out.write(d); os.remove(p)\n"
            f"assert h.hexdigest() == {sha(local)!r}, 'checksum mismatch'\n",
            f"assembling {remote}")
        say(f"uploaded {local} ({os.path.getsize(local) / 1e6:.1f} MB)")

    def download(self, remote, local):
        out = self.python(
            "import json, hashlib\n"
            "h = hashlib.sha256(); n = 0\n"
            f"with open({remote!r}, 'rb') as f:\n"
            f"    while (d := f.read({PART})) or n == 0:\n"
            "        h.update(d); open(f'/content/_down.{n}', 'wb').write(d); n += 1\n"
            "print('PARTS ' + json.dumps([n, h.hexdigest()]))\n",
            f"reading {remote}")
        n, digest = json.loads(re.search(r"PARTS (\[.*?\])", out).group(1))
        os.makedirs(os.path.dirname(os.path.abspath(local)), exist_ok=True)
        part, partial = os.path.join(self.tmp, "down.part"), local + ".partial"
        with open(partial, "wb") as g:
            for i in range(n):
                self.step("download", "-s", self.name, f"/content/_down.{i}", part,
                          what=f"download of {remote}")
                with open(part, "rb") as f:
                    shutil.copyfileobj(f, g)
        if sha(partial) != digest:
            raise JobError(f"checksum mismatch downloading {remote}")
        os.replace(partial, local)
        say(f"downloaded {local} ({os.path.getsize(local) / 1e6:.1f} MB)")

    def run_script(self, script, args, env, idle_minutes):
        self.upload(script, "/content/_job.py")
        path = os.path.join(self.tmp, "main.py")
        with open(path, "w") as f:
            f.write("import os, sys, runpy\nos.chdir('/content')\n"
                    f"os.environ.update({env!r})\n"
                    f"sys.argv = {[os.path.basename(script), *args]!r}\n"
                    "_ = runpy.run_path('/content/_job.py', run_name='__main__')\n")
        try:
            return subprocess.run(
                [*COLAB, "exec", "-s", self.name, "-f", path, "--timeout",
                 str(idle_minutes * 60)],
                stdin=subprocess.DEVNULL, timeout=self.left()).returncode
        except subprocess.TimeoutExpired:
            raise OutOfTime()


def cmd_run(a):
    if a.script_args[:1] == ["--"]:
        a.script_args = a.script_args[1:]
    ups = [split_pair(x, "--upload") for x in a.upload]
    downs = [split_pair(x, "--download") for x in a.download]
    env = {}
    for item in a.env:
        k, sep, v = item.partition("=")
        if not sep:
            raise SystemExit(f"--env needs KEY=VALUE, got: {item}")
        env[k] = v
    for p in [a.script, *(l for l, _ in ups)]:  # before anything costs units
        if not os.path.isfile(p):
            raise SystemExit(f"file not found: {p}")
    before = server_sessions()
    if before is None:
        raise SystemExit("Colab is not reachable or not signed in. Nothing was "
                         "started. In a terminal, run: colab sessions")

    name = f"studio-{uuid.uuid4().hex[:8]}"
    deadline = time.time() + a.max_minutes * 60 * SCALE
    pipe, log = start_watchdog(name, deadline + GRACE * SCALE)

    def on_signal(num, _):
        raise SystemExit(128 + num)
    signals = (signal.SIGINT, signal.SIGTERM, signal.SIGHUP)
    for s in signals:
        signal.signal(s, on_signal)
    if sys.platform == "darwin":  # an idle-sleeping Mac cannot stop anything
        subprocess.Popen(["caffeinate", "-i", "-w", str(os.getpid())])

    code, endpoint, started = 1, "", time.time()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            job = Job(name, deadline, tmp)
            say(f"starting {a.gpu or 'CPU'} runtime '{name}', "
                f"limit {a.max_minutes:g} min")
            new = ["new", "-s", name]
            if a.gpu:
                new += ["--gpu", a.gpu]
            if a.high_mem:
                new.append("--high-mem")
            job.step(*new, what="starting the runtime")
            for ep, n in (server_sessions() or {}).items():
                if n == name:
                    endpoint = ep
                    os.write(pipe, f"endpoint {ep}\n".encode())
            for local, remote in ups:
                job.upload(local, remote)
            if a.pip:
                job.step("install", "-s", name, *a.pip, what="pip install")
            code = job.run_script(a.script, a.script_args, env, a.idle_minutes)
            say(f"script exit code {code}")
            if code == 0:
                for remote, local in downs:
                    job.download(remote, local)
    except OutOfTime:
        say(f"hit the {a.max_minutes:g} minute limit")
        code = 124
    except JobError as e:
        say(str(e))
        code = 1
    except SystemExit as e:
        say("interrupted")
        code = e.code
    finally:
        for s in signals:
            signal.signal(s, signal.SIG_IGN)
        say(f"stopping '{name}'")
        if release(name, endpoint):
            os.write(pipe, b"released\n")
            say(f"runtime released after {(time.time() - started) / 60:.1f} min")
        else:
            # Closing the pipe without "released" hands over to the watchdog.
            say(f"COULD NOT CONFIRM '{name}' STOPPED. It may still use units. "
                f"The watchdog is retrying (log: {log}). Check: colab sessions")
            code = 3
        os.close(pipe)
    extra = {e: n for e, n in (server_sessions() or {}).items() if e not in before}
    if extra:
        say(f"other runtimes appeared during this job and are running: {extra}")
    return code


def cmd_status(_):
    a, out = colab("sessions")
    b, use = colab("usage")
    print(out.strip(), use.strip(), sep="\n")
    return a or b


def main():
    if sys.argv[1:2] == ["_watchdog"]:
        return watchdog(int(sys.argv[2]), sys.argv[3], float(sys.argv[4]))
    if sys.argv[1:2] == ["cli"]:  # any other colab command, same certificates
        return subprocess.run([*COLAB, *sys.argv[2:]]).returncode
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="run one job, then release the runtime")
    r.add_argument("--gpu", type=str.upper, choices=["T4", "L4", "G4", "A100", "H100"])
    r.add_argument("--high-mem", action="store_true")
    r.add_argument("--max-minutes", type=float, default=60,
                   help="hard limit for the whole job (default 60)")
    r.add_argument("--idle-minutes", type=float, default=15,
                   help="fail if the script prints nothing for this long")
    r.add_argument("--upload", action="append", default=[], metavar="'LOCAL=>REMOTE'")
    r.add_argument("--download", action="append", default=[], metavar="'REMOTE=>LOCAL'")
    r.add_argument("--pip", nargs="+", action="extend", default=[], metavar="PKG")
    r.add_argument("--env", action="append", default=[], metavar="KEY=VALUE")
    r.add_argument("script")
    r.add_argument("script_args", nargs=argparse.REMAINDER)
    r.set_defaults(fn=cmd_run)
    s = sub.add_parser("status", help="running runtimes and unit balance")
    s.set_defaults(fn=cmd_status)
    a = ap.parse_args()
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
