---
name: colab-gpu
description: Run GPU jobs on Karsten's Google Colab compute units and always shut the runtime down afterwards. Use for 4K upscaling of finished videos, running open video or image models that do not fit the Mac or the RTX 3090, any "use Colab" request, or to check for Colab runtimes left running and the compute unit balance.
---

# Colab GPU jobs

A Colab runtime uses compute units from the moment it starts until it is
stopped, also when idle. So every job goes through `scripts/colab_job.py`, which
starts a runtime, runs one script, fetches the results, stops the runtime and
confirms with Google that it is gone.

## Rules

1. Do not use `colab new`, `colab run --keep` or bare `colab ssh` for studio
   work: they leave a runtime running. Plain `colab run` also leaks one if its
   process is killed.
2. Never start a runtime to "have it ready". Prepare and test the script locally
   first, on a few frames.
3. Set `--max-minutes` to about twice your estimate. It is a hard stop.
4. End with `colab_job.py status` and report what is still running and the
   balance. Exit code 3 means the stop was not confirmed: act on it at once.
5. Stop only runtimes this skill started (named `studio-…`). One shown as `[?]`
   may be a notebook Karsten has open, so ask before stopping it.
6. Get Karsten's OK before a job likely to use more than about 10 units.

## Run a job

Run from the repository root, in the background if it takes over two minutes:

```bash
python3 .claude/skills/colab-gpu/scripts/colab_job.py run --gpu T4 --max-minutes 30 \
  --pip spandrel \
  --upload 'data/in.mp4=>/content/in.mp4' \
  --download '/content/out.mp4=>data/out_4k.mp4' \
  .claude/skills/colab-gpu/scripts/upscale_4k.py in.mp4 out.mp4
```

- Options go before the script; everything after it is passed to the script.
- The script runs in `/content`. Print progress: 15 silent minutes end the job
  (`--idle-minutes`). Outputs are downloaded only if it exits 0.
- Never pass secrets with `--env` or upload credential files.
- Exit codes: the script's own, 124 out of time, 3 stop not confirmed.

Check or clean up:

```bash
python3 .claude/skills/colab-gpu/scripts/colab_job.py status
python3 .claude/skills/colab-gpu/scripts/colab_job.py cli stop -s studio-xxxxxxxx
```

## 4K upscaling

`upscale_4k.py IN OUT [--model general|x4plus] [--limit N]` uses Real-ESRGAN and
copies the audio. `general` is fast, `x4plus` is slower and sharper. Portrait
video becomes 2160 wide. It works frame by frame, so check for flicker on grain
and fine texture. Judge a `--limit 48` sample before a full film.

It also runs on the Mac without using units. Measured 2026-12-23: 720p to 4K with
`general` at about 4 frames/s. Try that first for Shorts; use Colab for long films
or `x4plus`.

## Choosing a GPU

Third-party measurements from March 2026 in units/hour, not Google's figures: T4
1.2, L4 1.7, A100 40 GB 5.4, G4 8.7 (mccormickml.com, "Colab GPUs Features &
Pricing"). Check the real rate with `colab_job.py cli usage` while a job runs. A T4 showed 1.32
on 2026-12-23. Start with T4
or L4. A100, G4 or H100 only when the model needs the memory.

## What protects the units

- The runner stops the runtime on success, failure, Ctrl-C and termination, and
  retries a failed stop.
- A separate watchdog stops it if the runner is killed or overruns.
- Both run on the Mac. If the Mac loses power, sleeps with its lid closed or goes
  offline mid-job, nothing local can stop the runtime. Google reclaims idle ones
  eventually, but not at a guaranteed time. Afterwards, run `status`.

## Setup

- CLI: `uv tool install --system-certs --with truststore google-colab-cli==0.8.1`.
  Claude's network proxy uses a certificate only the Mac's own store knows. Plain
  `colab` fails there, so use `colab_job.py cli <command>`.
- Sign-in: Karsten runs `colab sessions` in a terminal, opens the link and pastes
  the code there personally. Never ask for the code in chat or enter it.
  `colab logout` removes access.
- Colab MCP server (github.com/googlecolab/colab-mcp): not installed. This Mac's
  managed Claude configuration refuses user-added MCP servers; do not work around
  it. It drives a notebook open in the browser and has no shutdown command of its
  own in the source read on 2026-12-23. If it is allowed later, finish every
  session with `colab_job.py status`, then `colab_job.py cli stop -s <endpoint>` for the notebook
  runtime it used.
