"""One-shot Companion cast reader for Chronicles of Arda. No worker startup or job routes."""
from __future__ import annotations

import hashlib
import io
import json
import re
import threading
import unicodedata
import urllib.error
import urllib.request
import zipfile
from collections import OrderedDict
from pathlib import Path

STUDIO = "https://studio.chroniclesofarda.com"
PROJECT = "5c5af5a5-878c-466f-b648-4421502771f7"
DASHBOARD = "/api/dashboard?brand=chronicles_of_arda"
COLLECTIONS = ("series_canon", "feature_movie", "explainer_hd")
PROVIDERS = {"vivix_direct", "fal_gateway", "seedance_direct", "kling_direct", "veo_gemini", "runway"}
SENSITIVE = re.compile(r"api[-_ ]?key|password|token|secret|bearer|sk[-_]|hf_|AIza|gh[pousr]_|[a-z0-9]{28}", re.I)
MAX_IMAGE = 20 * 1024**2


class CastError(Exception):
    """Only these public messages may be displayed by the caller."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise CastError("Cloud Studio redirected the request. Check the pairing in Companion.")


def read_pairing(directory: Path) -> str:
    """Read the selected Companion installation's normal pairing, never a provider key."""
    def setting(filename, key):
        p = directory / filename
        if not p.is_file():
            return ""
        if p.is_symlink() or p.stat().st_size > 1024**2:
            raise CastError("Choose the original Companion installation folder.")
        try:
            value = json.loads(p.read_bytes()).get(key)
            return value.strip() if isinstance(value, str) else ""
        except (ValueError, AttributeError, OSError):
            raise CastError("Cannot read this installation. Check your Companion settings.") from None

    if not (directory / "worker_rtx3090.py").is_file():
        raise CastError("Choose the Companion folder containing worker_rtx3090.py.")
    if (setting("companion_config.json", "cloud_studio_url") or STUDIO).rstrip("/") != STUDIO:
        raise CastError("This Companion is paired to a different Cloud Studio.")
    pairing = setting("companion_secrets.json", "worker_token") or setting("companion_config.json", "worker_token")
    if not pairing or any(ch.isspace() for ch in pairing) or not pairing.isascii():
        raise CastError("Sign in under Studio & Cloud Sync in this Companion, then retry.")
    return pairing


def video_settings(rows):
    saved = {}
    for row in rows:
        kind = row.get("category")
        pid = row.get("providerId")
        if kind not in ("video", "gateway") or pid not in PROVIDERS or row.get("hasKey") is not True:
            continue
        model = str(row.get("defaultModel") or "").strip()
        if (len(model) > 140 or SENSITIVE.search(model) or ".." in model
                or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]*(?:/[a-zA-Z0-9][a-zA-Z0-9._-]*){0,6}", model)):
            model = ""
        test = row.get("lastTestOk")
        status = "LIVE VERIFIED" if test is True else "TEST FAILED" if test is False else "KEY SAVED"
        if pid == "kling_direct" and row.get("hasSecret") is not True:
            status = "INCOMPLETE"
        saved[pid] = dict(id=pid, model=model, status=status, enabled=row.get("enabled") is True)
    return list(saved.values())


def front_key(row):
    col = row.get("collection")
    if col not in COLLECTIONS or row.get("project_id") != PROJECT:
        return
    slug = row.get("character_slug") or ""
    if not re.fullmatch("[a-zA-Z0-9_-]{1,120}", slug):
        return
    key = row.get("r2_key") or (row.get("series_r2_key") if col == "series_canon" else None)
    if not isinstance(key, str):
        return
    root = f"projects/{PROJECT}/characters/{col}/"
    if key.startswith(root) and re.fullmatch(re.escape(slug) + r"(?:_front)?\.(?:png|jpe?g|webp)", key[len(root):], re.I):
        return key


def raster(raw):
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png", "image/png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "jpg", "image/jpeg"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "webp", "image/webp"
    raise CastError("The selected reference is not a readable portrait.")


class StudioCast:
    """Keep the original pair secret and object keys inside Companion."""
    def __init__(self, pairing):
        self._pairing = pairing
        self._client = urllib.request.build_opener(NoRedirect())
        self._cache = OrderedDict()
        self._lock = threading.Lock()
        self._seen = {}
        self._keys = {}
        self.cast = {}
        self.providers = []

    def _get(self, route, limit):
        if route != DASHBOARD and route not in self._keys.values():
            raise CastError("This resource is outside the selected cast.")
        req = urllib.request.Request(STUDIO + route, method="GET", headers={
            "User-Agent": "MovieTime-Companion/CastSync",
            "Authorization": "Bearer " + self._pairing,
            "Accept": "application/json" if route == DASHBOARD else "image/jpeg,image/png,image/webp",
        })
        try:
            with self._client.open(req, timeout=30) as resp:
                if resp.status != 200 or resp.url != req.full_url:
                    raise CastError("Cloud Studio did not return this reference.")
                data = resp.read(limit + 1)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise CastError("Cloud Studio declined access. Check Studio & Cloud Sync in Companion.") from None
            raise CastError(f"Cloud Studio returned HTTP {e.code}.") from None
        except OSError:
            raise CastError("Cloud Studio could not be reached securely from this Mac.") from None
        if not data or len(data) > limit:
            raise CastError("Empty or oversized response from Studio.")
        return data

    def load(self):
        dashboard = json.loads(self._get(DASHBOARD, 24 * 1024**2))
        if dashboard.get("ok") is False or (dashboard.get("activeBrand") or {}).get("project_id") != PROJECT:
            raise CastError("The active brand does not match the Chronicles of Arda project.")
        if not isinstance(dashboard.get("providers"), list) or not isinstance(dashboard.get("castProfiles"), list):
            raise CastError("This Studio dashboard has no cast or provider listing.")
        self.providers = video_settings(dashboard["providers"])
        for row in dashboard["castProfiles"]:
            key = front_key(row)
            name = unicodedata.normalize("NFC", " ".join(str(row.get("name") or "").split()))
            if not key or SENSITIVE.search(name) or not re.fullmatch(r"[\w '’·().-]{1,72}", name):
                continue
            index = str(len(self.cast))
            self.cast[index] = dict(id=index, name=name, collection=row["collection"])
            self._keys[index] = "/api/r2/object/" + key
        if self._pairing in json.dumps([self.providers, self.cast], ensure_ascii=False):
            raise CastError("Invalid metadata. Check the saved cast and provider settings.")

    def portrait(self, index):
        with self._lock:
            if index not in self._keys:
                raise CastError("Choose an existing cast portrait.")
            if index not in self._cache:
                raw = self._get(self._keys[index], MAX_IMAGE)
                raster(raw)
                digest = hashlib.sha256(raw).digest()
                if digest != self._seen.setdefault(index, digest):
                    raise CastError("This portrait changed during review. Reopen the sync to check it.")
                self._cache[index] = raw
                while sum(map(len, self._cache.values())) > 64 * 1024**2:
                    self._cache.popitem(last=False)
            self._cache.move_to_end(index)
            return self._cache[index]

    def packet(self, roles):
        if (not isinstance(roles, list) or len(roles) != 3 or
                not all(isinstance(i, str) and i in self._seen for i in roles) or len(set(roles)) != 3):
            raise CastError("Review three different portraits first.")
        people = [self.cast[i] for i in roles]
        if len({c["name"].casefold() for c in people}) < 3 or len({self._seen[i] for i in roles}) < 3:
            raise CastError("Choose three distinct characters and portraits.")
        out = io.BytesIO()
        manifest = {"format":"movietime-cast-1", "cast":[], "providers":self.providers,
                    "shots":[dict(number=n, roles=list("ABC" if n < 15 else "AB")) for n in (9,10,15,21)]}
        with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
            for index, person, role, coat in zip(roles, people, "ABC", ["Teal","Crimson","Plum"]):
                raw = self.portrait(index)
                filename = role + "." + raster(raw)[0]
                z.writestr(filename, raw)
                manifest["cast"].append(dict(role=role, wardrobe=coat, name=person["name"],
                                             collection=person["collection"], file=filename))
            z.writestr("cast.json", json.dumps(manifest, ensure_ascii=False))
        if out.tell() > 32*1024**2:
            raise CastError("The selected originals exceed the 32 MB transfer limit.")
        return out.getvalue()
