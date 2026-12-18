#!/usr/bin/env python3
"""
Meta Ads figures for Anton (KI) – WICH-7.5 (decision Caleb + Niclas, 03.12.2026).

Meta = which ads: spend, reach, clicks and the events Meta counts, per day and per ad (tables from 0056).
Leads and what happens after them come from VibeTrack. The real lead in Meta is the action type "lead".

Read only: the token has only the "ads_read" permission, so this script cannot change ads, budgets or anything else.
Meta only reports totals per ad – no personal data.

Every night (crontab of user "wich", dev):
  20 4 * * * flock -n /tmp/kennzahlen-meta-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/kennzahlen_meta.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/kennzahlen-meta.log 2>&1
  → refreshes the last 28 days (Meta still corrects recent days, e.g. late-counted leads) and all ads with their texts.
  → then the ad pictures (0063): for each ad the picture people saw (image, video cover, first carousel card) is
    downloaded ONCE into the private storage bucket "meta-anzeigen" (Meta's picture links expire after a few days).
    Only new or changed pictures are downloaded. Admins see them in the KPIs tab; Anton can read them later.

By hand:
  ... kennzahlen_meta.py --env <.env> --probe                 # connection test, totals only, saves nothing
  ... kennzahlen_meta.py --env <.env> --seit 2025-12-14       # fetch the whole history once (month by month)
  ... kennzahlen_meta.py --env <.env> --nur-bilder            # only the ad pictures (texts + pictures, no figures)

Keys come from the .env file (never in code, never in Git, never in the chat):
  META_ACCESS_TOKEN, META_AD_ACCOUNT_ID (e.g. act_123456789), META_API_VERSION (optional)
  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY (to save)

Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

DEFAULT_API_VERSION = "v26.0"
USER_AGENT = "WichIntern-Kennzahlen/1.0 (+https://intern.wich-immobilien.de)"
CHUNK_DAYS = 30         # history is fetched month by month (big ranges at ad level time out at Meta)
NIGHTLY_DAYS = 28       # nightly refresh window
RATE_LIMIT_CODES = {4, 17, 32, 613, 80004}  # Meta's "too many calls" codes → wait and retry
ALL_STATUSES = ["ACTIVE", "PAUSED", "ARCHIVED", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "IN_PROCESS",
                "WITH_ISSUES", "DISAPPROVED", "PENDING_REVIEW"]


def log(msg: str) -> None:
    """One line in the log, with time."""
    print(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}", flush=True)


def read_env(path: str) -> dict:
    """Reads KEY=VALUE lines from the .env file (comments and empty lines are skipped)."""
    env = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'")
    return env


class MetaError(Exception):
    """An error answer from Meta, with its code and the readable explanation."""

    def __init__(self, http: int, err: dict):
        self.code = err.get("code")
        detail = " – ".join(x for x in (err.get("error_user_title"), err.get("error_user_msg")) if x)
        super().__init__(f"HTTP {http}: {err.get('message')} [Code {err.get('code')}"
                         f"{', Subcode ' + str(err.get('error_subcode')) if err.get('error_subcode') else ''}]"
                         f"{' ' + detail if detail else ''}")


class Meta:
    """Minimal Graph API client: GET requests with the token in the Authorization header (not in the URL,
    so it never lands in a log line)."""

    def __init__(self, token: str, version: str):
        self.base = f"https://graph.facebook.com/{version}/"
        self.token = token

    def get(self, path: str, params: dict | None = None, tries: int = 4) -> dict:
        url = self.base + path + ("?" + urllib.parse.urlencode(params) if params else "")
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {self.token}", "User-Agent": USER_AGENT})
        for attempt in range(tries):
            try:
                with urllib.request.urlopen(req, timeout=120) as res:
                    return json.loads(res.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                # Meta explains errors in the body (e.g. expired token, missing permission) – show that, not the token
                body = e.read().decode("utf-8", "replace")
                try:
                    err = json.loads(body).get("error", {})
                except json.JSONDecodeError:
                    err = {"message": body[:300]}
                if err.get("code") in RATE_LIMIT_CODES and attempt < tries - 1:
                    log(f"Meta bremst (Code {err.get('code')}), warte {60 * (attempt + 1)} s …")
                    time.sleep(60 * (attempt + 1))
                    continue
                raise MetaError(e.code, err)
        raise SystemExit("FEHLER: Meta antwortet nicht")

    def all_pages(self, path: str, params: dict) -> list[dict]:
        """All rows of a list, page by page (cursor "after"; the "next" URL would carry the token)."""
        rows, after = [], None
        limit = params.get("limit")
        while True:
            try:
                page = self.get(path, {**params, **({"limit": limit} if limit else {}),
                                       **({"after": after} if after else {})})
            except MetaError as e:
                # Code 1 "Please reduce the amount of data": the page is too big for Meta → same page, half the size
                if e.code == 1 and limit and limit > 10:
                    limit //= 2
                    log(f"  Meta: zu viele Daten auf einmal, versuche {limit} je Seite …")
                    time.sleep(2)
                    continue
                raise
            rows += page.get("data") or []
            after = (page.get("paging") or {}).get("cursors", {}).get("after")
            if not (page.get("paging") or {}).get("next") or not after:
                return rows
            time.sleep(0.5)


def probe(meta: Meta, account: str, days: int) -> None:
    # 1. Which ad account does the token see? (name, currency, status – no personal data)
    acc = meta.get(account, {"fields": "name,currency,account_status,timezone_name"})
    print(f"Werbekonto: {acc.get('name')} ({account}), Währung {acc.get('currency')}, "
          f"Status {acc.get('account_status')}, Zeitzone {acc.get('timezone_name')}")

    # 2. Totals for the period, account level
    since = (date.today() - timedelta(days=days)).isoformat()
    until = (date.today() - timedelta(days=1)).isoformat()
    ins = meta.get(f"{account}/insights", {
        "level": "account",
        "time_range": json.dumps({"since": since, "until": until}),
        "fields": "spend,impressions,reach,clicks,ctr,cpc,actions,cost_per_action_type",
    })
    rows = ins.get("data") or []
    if not rows:
        print(f"Keine Zahlen von {since} bis {until} (keine Anzeigen gelaufen?)")
        return
    r = rows[0]
    print(f"Zeitraum {since} bis {until}:")
    print(f"  Ausgaben {r.get('spend')} {acc.get('currency')}, Impressionen {r.get('impressions')}, "
          f"Reichweite {r.get('reach')}, Klicks {r.get('clicks')}, CTR {r.get('ctr')} %, CPC {r.get('cpc')}")
    # every action type Meta counts – shows us which "lead" events your account really tracks
    print("  Aktionen (Anzahl):")
    for a in sorted(r.get("actions") or [], key=lambda x: -float(x.get("value", 0))):
        print(f"    {a.get('action_type'):45} {a.get('value')}")
    cpa = {a["action_type"]: a["value"] for a in r.get("cost_per_action_type") or []}
    lead_types = [t for t in cpa if "lead" in t]
    for t in lead_types:
        print(f"  Kosten je {t}: {cpa[t]} {acc.get('currency')}")

    # 3. How many campaigns and ads exist (count only), and how far back the history goes
    camps = meta.get(f"{account}/campaigns", {"fields": "id,created_time", "limit": 500})
    c = camps.get("data") or []
    first = min((x.get("created_time", "") for x in c), default="")
    print(f"Kampagnen (erste Seite): {len(c)}, älteste angelegt {first[:10] or 'unbekannt'}"
          f"{' – es gibt mehr' if camps.get('paging', {}).get('next') else ''}")


class Supabase:
    """Writes to the database through PostgREST with the secret key (service_role)."""

    def __init__(self, url: str, secret_key: str):
        self.rest = url.rstrip("/") + "/rest/v1/"
        self.storage = url.rstrip("/") + "/storage/v1/"
        self.headers = {"apikey": secret_key, "Content-Type": "application/json", "User-Agent": USER_AGENT,
                        "Prefer": "resolution=merge-duplicates,return=minimal"}

    def upsert(self, table: str, conflict: str, rows: list[dict]) -> None:
        """Insert or update (like dict.update per primary key), 500 rows per request."""
        for i in range(0, len(rows), 500):
            req = urllib.request.Request(f"{self.rest}{table}?on_conflict={conflict}",
                                         data=json.dumps(rows[i:i + 500]).encode("utf-8"),
                                         headers=self.headers, method="POST")
            try:
                with urllib.request.urlopen(req, timeout=120):
                    pass
            except urllib.error.HTTPError as e:
                raise SystemExit(f"FEHLER beim Speichern in {table}: HTTP {e.code} {e.read().decode('utf-8', 'replace')[:300]}")


    def rpc(self, name: str, args: dict):
        """Call a database function (POST /rpc/name) and return its result."""
        req = urllib.request.Request(f"{self.rest}rpc/{name}", data=json.dumps(args).encode("utf-8"), method="POST",
                                     headers={**self.headers, "Prefer": "return=representation"})
        with urllib.request.urlopen(req, timeout=60) as res:
            body = res.read().decode("utf-8")
        return json.loads(body) if body else None

    def select(self, table: str, query: str) -> list[dict]:
        """GET rows (PostgREST query string), 1000 per page."""
        out, start = [], 0
        while True:
            req = urllib.request.Request(f"{self.rest}{table}?{query}", method="GET",
                                         headers={**self.headers, "Range": f"{start}-{start + 999}"})
            with urllib.request.urlopen(req, timeout=120) as res:
                page = json.loads(res.read().decode("utf-8"))
            out += page
            if len(page) < 1000:
                return out
            start += 1000

    def upload(self, bucket: str, name: str, data: bytes, content_type: str) -> None:
        """Store a file in Supabase Storage (overwrites a file with the same name)."""
        req = urllib.request.Request(f"{self.storage}object/{bucket}/{name}", data=data, method="POST",
                                     headers={"apikey": self.headers["apikey"], "Content-Type": content_type,
                                              "x-upsert": "true", "User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=120):
                pass
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"Speicher: HTTP {e.code} {e.read().decode('utf-8', 'replace')[:200]}") from None


def ad_texts(creative: dict) -> tuple[str | None, str | None, str | None]:
    """Headline, body and landing page from a creative – Meta keeps them in different places per ad type."""
    c = creative or {}
    spec = c.get("object_story_spec") or {}
    data = spec.get("link_data") or spec.get("video_data") or {}
    feed = c.get("asset_feed_spec") or {}
    first = lambda items: (items or [{}])[0].get("text")  # noqa: E731 – first text of a list of variants
    title = c.get("title") or data.get("name") or data.get("title") or first(feed.get("titles"))
    body = c.get("body") or data.get("message") or first(feed.get("bodies"))
    link = data.get("link") or ((data.get("call_to_action") or {}).get("value") or {}).get("link") \
        or ((feed.get("link_urls") or [{}])[0].get("website_url"))
    return title, body, link


def ad_picture(creative: dict) -> tuple[str, str | None, str | None, int]:
    """What the ad shows: (format, picture URL, image hash, number of images/cards).
    format: bild (single image), video (picture = cover), karussell (picture = first card),
    dynamisch (Meta mixes several images/texts; picture = first image)."""
    c = creative or {}
    spec = c.get("object_story_spec") or {}
    link, video = spec.get("link_data") or {}, spec.get("video_data") or {}
    feed = c.get("asset_feed_spec") or {}
    cards = link.get("child_attachments") or []
    if video or c.get("video_id") or c.get("object_type") == "VIDEO":
        return "video", video.get("image_url") or c.get("image_url"), video.get("image_hash"), 1
    if cards:
        return "karussell", cards[0].get("picture") or cards[0].get("image_url"), cards[0].get("image_hash"), len(cards)
    if feed.get("images") or feed.get("videos"):
        imgs, vids = feed.get("images") or [], feed.get("videos") or []
        url = (vids[0].get("thumbnail_url") if vids and not imgs else None)
        return "dynamisch", url, (imgs[0].get("hash") if imgs else None), len(imgs) + len(vids)
    return "bild", c.get("image_url") or link.get("picture"), c.get("image_hash") or link.get("image_hash"), 1


# OFI is a different company (Caleb 04.12.2026): its ads are never stored.
# Same rule as public.ist_ofi() in migration 0062: the word "OFI" on its own, any case.
OFI = re.compile(r"\bofi\b", re.IGNORECASE)


def is_ofi(*texts: object) -> bool:
    return any(isinstance(t, str) and OFI.search(t) for t in texts)


def end_time(ad: dict) -> str | None:
    """WICH-23: the earliest end of the ad set or the campaign (ISO time), None when it runs open-ended."""
    ends = [t for t in ((ad.get("adset") or {}).get("end_time"), (ad.get("campaign") or {}).get("stop_time")) if t]
    if not ends:
        return None
    try:
        return min(ends, key=lambda t: datetime.strptime(t, "%Y-%m-%dT%H:%M:%S%z"))
    except ValueError:
        return min(ends)


def fetch_ads(meta: Meta, db: Supabase, account: str) -> list[dict]:
    """All ads (also paused and archived) with names, texts and format → meta_ads.
    Returns one picture candidate per ad for fetch_pictures()."""
    params = {
        "fields": "id,name,status,effective_status,created_time,adset_id,adset{name,end_time},campaign_id,campaign{name,stop_time},"
                  "creative{id,title,body,object_type,image_url,image_hash,video_id,thumbnail_url,call_to_action_type,"
                  "object_story_spec,asset_feed_spec}",
        "effective_status": json.dumps(ALL_STATUSES),
        "limit": 200,
    }
    try:
        ads = meta.all_pages(f"{account}/ads", params)
    except MetaError as e:
        if e.code != 100:
            raise
        # Meta rejected a parameter (e.g. a status it no longer knows) → ask without the status filter
        log(f"  Hinweis: Anzeigen ohne Statusfilter abgerufen ({e})")
        params.pop("effective_status")
        ads = meta.all_pages(f"{account}/ads", params)
    rows, candidates = [], []
    for a in ads:
        if is_ofi(a.get("name"), (a.get("adset") or {}).get("name"), (a.get("campaign") or {}).get("name")):
            continue
        title, body, link = ad_texts(a.get("creative"))
        fmt, pic_url, pic_hash, count = ad_picture(a.get("creative"))
        cr = a.get("creative") or {}
        spec = cr.get("object_story_spec") or {}
        video_id = (cr.get("video_id") or (spec.get("video_data") or {}).get("video_id")) if fmt == "video" else None
        # carousel: every card with its picture and texts (0088), at most 10
        karten = [{"hash": k.get("image_hash"), "url": k.get("picture") or k.get("image_url"),
                   "titel": (k.get("name") or "")[:200], "text": (k.get("description") or "")[:300]}
                  for k in ((spec.get("link_data") or {}).get("child_attachments") or [])[:10]] if fmt == "karussell" else []
        candidates.append({"ad_id": a["id"], "creative_id": cr.get("id"), "url": pic_url, "hash": pic_hash,
                           "thumb": cr.get("thumbnail_url"), "video_id": video_id, "page": spec.get("page_id"), "karten": karten})
        rows.append({
            "format": fmt, "bilder_anzahl": count, "cta": cr.get("call_to_action_type"),
            "ad_id": a["id"], "ad_name": a.get("name"), "status": a.get("status"), "created_time": a.get("created_time"),
            "adset_id": a.get("adset_id"), "adset_name": (a.get("adset") or {}).get("name"),
            "campaign_id": a.get("campaign_id"), "campaign_name": (a.get("campaign") or {}).get("name"),
            "title": title, "body": body, "link_url": link, "updated_at": datetime.now(timezone.utc).isoformat(),
            "video_id": video_id, "video_seite": spec.get("page_id") if video_id else None,
            # WICH-23: delivery status as Ads Manager shows it, and when the ad ends (earliest of ad set / campaign end)
            "effective_status": a.get("effective_status"),
            "end_time": end_time(a),
        })
    db.upsert("meta_ads", "ad_id", rows)
    return candidates


BUCKET = "meta-anzeigen"
IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def download(url: str) -> tuple[bytes, str] | None:
    """A picture from Meta's image server (public, signed link – no token needed). None if it is not an image."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as res:
        ctype = (res.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        data = res.read(5 * 1024 * 1024 + 1)
    if ctype not in IMAGE_TYPES or len(data) > 5 * 1024 * 1024:
        return None
    return data, ctype


MAX_VIDEOS = 25                     # new videos per night (each is downloaded once, then only its frames are kept)
MAX_VIDEO_BYTES = 300 * 1024 * 1024


def video_frames(path: str, length: float | None, out: str) -> None:
    """4 still frames (beginning, ¼, ½, ¾) side by side as ONE picture (2 × 2) with ffmpeg."""
    fps = f"4/{max(length, 1.0):.3f}" if length else "1/5"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "0.3", "-i", path,
                    "-vf", f"fps={fps},scale=480:-2,tile=2x2:padding=6:color=white", "-frames:v", "1", "-q:v", "4", out],
                   check=True, timeout=180, stdin=subprocess.DEVNULL)


def fetch_videos(meta: Meta, db: Supabase, candidates: list[dict]) -> tuple[int, int, int]:
    """Anton watches videos (0087): for each NEW video, a 2 × 2 picture of 4 frames into the bucket.
    The page hands out a page key (our key has pages_read_engagement); with it Meta gives the video file.
    The video itself is deleted right after. Returns (new, unchanged, failed)."""
    if not shutil.which("ffmpeg"):
        log("  Hinweis: ffmpeg fehlt auf dem Server – keine Video-Standbilder")
        return 0, 0, 0
    stored = {r["ad_id"]: r.get("video_quelle") for r in db.select("meta_ads", "select=ad_id,video_quelle")}
    todo = [c for c in candidates if c.get("video_id") and c.get("page") and stored.get(c["ad_id"]) != c["video_id"]]
    same = sum(1 for c in candidates if c.get("video_id") and stored.get(c["ad_id"]) == c["video_id"])
    if len(todo) > MAX_VIDEOS:
        log(f"  Hinweis: {len(todo)} neue Videos, heute nur {MAX_VIDEOS} – der Rest folgt in den nächsten Nächten")
        todo = todo[:MAX_VIDEOS]
    page_keys: dict[str, Meta | None] = {}
    done: dict[str, tuple[bytes, float | None]] = {}   # the same video in several ads: cut only once
    new = failed = 0
    for c in todo:
        vid = c["video_id"]
        try:
            if vid not in done:
                if c["page"] not in page_keys:
                    try:
                        tok = meta.get(c["page"], {"fields": "access_token"}).get("access_token")
                        page_keys[c["page"]] = Meta(tok, meta.base.rstrip("/").rsplit("/", 1)[-1]) if tok else None
                    except MetaError as e:
                        log(f"  Hinweis: Seite {c['page']} gibt keinen Seitenschlüssel ({e})")
                        page_keys[c["page"]] = None
                pm = page_keys[c["page"]]
                if pm is None:
                    failed += 1
                    continue
                info = pm.get(vid, {"fields": "source,length"})
                src, length = info.get("source"), info.get("length")
                if not src:
                    failed += 1
                    continue
                with tempfile.TemporaryDirectory(prefix="anzeigenvideo-") as tmp:
                    path, out = os.path.join(tmp, "v.mp4"), os.path.join(tmp, "f.jpg")
                    req = urllib.request.Request(src, headers={"User-Agent": USER_AGENT})
                    with urllib.request.urlopen(req, timeout=180) as res, open(path, "wb") as f:
                        size = 0
                        while chunk := res.read(1024 * 1024):
                            size += len(chunk)
                            if size > MAX_VIDEO_BYTES:
                                raise RuntimeError("Video größer als 300 MB")
                            f.write(chunk)
                    video_frames(path, float(length) if length else None, out)
                    with open(out, "rb") as f:
                        done[vid] = (f.read(), float(length) if length else None)
            data, length = done[vid]
            name = f"{c['ad_id']}-{hashlib.sha1(('video:' + vid).encode()).hexdigest()[:8]}.jpg"  # same pattern as the pictures (route /marketing/anzeigenbild)
            db.upload(BUCKET, name, data, "image/jpeg")
            db.upsert("meta_ads", "ad_id", [{"ad_id": c["ad_id"], "video_bild_pfad": name, "video_laenge": length,
                                             "video_quelle": vid, "video_geladen_am": datetime.now(timezone.utc).isoformat()}])
            new += 1
        except (MetaError, urllib.error.URLError, TimeoutError, RuntimeError, subprocess.SubprocessError, OSError) as e:
            failed += 1
            if failed <= 5:
                log(f"  Video für Anzeige {c['ad_id']} nicht verarbeitet: {str(e)[:150]}")
        time.sleep(0.5)
    return new, same, failed


MAX_KARUSSELLE = 40                 # new/changed carousels per night


def karten_bild(paths: list[str], out: str, size: int = 320, gap: int = 6) -> None:
    """All cards of a carousel side by side as ONE picture (rows from top left, in card order) with ffmpeg."""
    n = len(paths)
    cols = 1 if n == 1 else 2 if n in (2, 4) else 3 if n in (3, 5, 6, 9) else 4
    args = ["ffmpeg", "-v", "error", "-y"]
    for p in paths:
        args += ["-i", p]
    parts = [f"[{i}:v]scale={size}:{size}:force_original_aspect_ratio=decrease,"
             f"pad={size}:{size}:(ow-iw)/2:(oh-ih)/2:white,setsar=1[v{i}]" for i in range(n)]
    if n == 1:
        graph, label = parts[0], "[v0]"
    else:
        layout = "|".join(f"{(i % cols) * (size + gap)}_{(i // cols) * (size + gap)}" for i in range(n))
        graph = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(n)) + f"xstack=inputs={n}:layout={layout}:fill=white[o]"
        label = "[o]"
    subprocess.run(args + ["-filter_complex", graph, "-map", label, "-frames:v", "1", "-q:v", "4", out],
                   check=True, timeout=180, stdin=subprocess.DEVNULL)


def fetch_carousels(meta: Meta, db: Supabase, account: str, candidates: list[dict]) -> tuple[int, int, int]:
    """Carousels (0088): every card picture into the bucket (for "show all cards" in the app) and all cards as ONE
    picture for Anton. Card headlines and texts go into meta_ads.karten. Returns (new, unchanged, failed)."""
    todo = [c for c in candidates if len(c.get("karten") or []) > 1]
    if not todo:
        return 0, 0, 0
    stored = {r["ad_id"]: r.get("karten_quelle") for r in db.select("meta_ads", "select=ad_id,karten_quelle")}
    keyed = []
    for c in todo:
        key = hashlib.sha1("|".join((k["hash"] or (k["url"] or "").split("?")[0]) for k in c["karten"]).encode()).hexdigest()[:16]
        keyed.append((c, key))
    same = sum(1 for c, key in keyed if stored.get(c["ad_id"]) == key)
    keyed = [(c, key) for c, key in keyed if stored.get(c["ad_id"]) != key]
    if len(keyed) > MAX_KARUSSELLE:
        log(f"  Hinweis: {len(keyed)} neue Karussells, heute nur {MAX_KARUSSELLE} – der Rest folgt in den nächsten Nächten")
        keyed = keyed[:MAX_KARUSSELLE]
    # card pictures given only as image hash → full-size URLs from the account's image library
    hashes = sorted({k["hash"] for c, _ in keyed for k in c["karten"] if k["hash"] and not k["url"]})
    by_hash: dict[str, str] = {}
    for i in range(0, len(hashes), 50):
        try:
            res = meta.get(f"{account}/adimages", {"hashes": json.dumps(hashes[i:i + 50]), "fields": "hash,url"})
            by_hash.update({x["hash"]: x["url"] for x in res.get("data") or [] if x.get("url")})
        except MetaError as e:
            log(f"  Hinweis: Bildbibliothek nicht lesbar ({e})")
            break
    have_ffmpeg = bool(shutil.which("ffmpeg"))
    new = failed = 0
    for c, key in keyed:
        try:
            with tempfile.TemporaryDirectory(prefix="karussell-") as tmp:
                karten, paths = [], []
                for i, k in enumerate(c["karten"]):
                    url = k["url"] or by_hash.get(k["hash"] or "")
                    got = download(url) if url else None
                    if not got:
                        karten.append({"pfad": None, "titel": k["titel"], "text": k["text"]})
                        continue
                    data, ctype = got
                    name = f"{c['ad_id']}-{hashlib.sha1(f'karte:{key}:{i}'.encode()).hexdigest()[:8]}.{IMAGE_TYPES[ctype]}"
                    db.upload(BUCKET, name, data, ctype)
                    path = os.path.join(tmp, f"{i:02d}.{IMAGE_TYPES[ctype]}")
                    with open(path, "wb") as f:
                        f.write(data)
                    paths.append(path)
                    karten.append({"pfad": name, "titel": k["titel"], "text": k["text"]})
                    time.sleep(0.1)
                bild = None
                if have_ffmpeg and len(paths) > 1:
                    out = os.path.join(tmp, "alle.jpg")
                    karten_bild(paths, out)
                    with open(out, "rb") as f:
                        bild = f"{c['ad_id']}-{hashlib.sha1(f'karten:{key}'.encode()).hexdigest()[:8]}.jpg"
                        db.upload(BUCKET, bild, f.read(), "image/jpeg")
            db.upsert("meta_ads", "ad_id", [{"ad_id": c["ad_id"], "karten": karten, "karten_bild_pfad": bild, "karten_quelle": key}])
            new += 1
        except (urllib.error.URLError, TimeoutError, RuntimeError, subprocess.SubprocessError, OSError) as e:
            failed += 1
            if failed <= 5:
                log(f"  Karussell für Anzeige {c['ad_id']} nicht verarbeitet: {str(e)[:150]}")
    return new, same, failed


def fetch_pictures(meta: Meta, db: Supabase, account: str, candidates: list[dict]) -> tuple[int, int, int]:
    """Download new/changed ad pictures into the storage bucket. Returns (new, unchanged, failed)."""
    stored = {r["ad_id"]: r.get("bild_quelle") for r in db.select("meta_ads", "select=ad_id,bild_quelle")}
    # image hashes without a URL → full-size URLs from the account's image library, 50 per call
    hashes = sorted({c["hash"] for c in candidates if c["hash"] and not c["url"]})
    by_hash: dict[str, str] = {}
    for i in range(0, len(hashes), 50):
        try:
            res = meta.get(f"{account}/adimages", {"hashes": json.dumps(hashes[i:i + 50]), "fields": "hash,url"})
            by_hash.update({x["hash"]: x["url"] for x in res.get("data") or [] if x.get("url")})
        except MetaError as e:
            log(f"  Hinweis: Bildbibliothek nicht lesbar ({e})")
            break
    new = same = failed = 0
    for c in candidates:
        url = c["url"] or by_hash.get(c["hash"] or "")
        # stable key of the picture: the image hash, else the URL without its (expiring) signature
        key = c["hash"] or (url.split("?")[0] if url else None) or (f"creative:{c['creative_id']}" if c["creative_id"] else None)
        if not key:
            continue
        if stored.get(c["ad_id"]) == key:
            same += 1
            continue
        if not url and c["creative_id"]:
            # nothing better known (e.g. a boosted post) → ask Meta for a larger preview picture of the creative
            try:
                url = meta.get(c["creative_id"], {"fields": "thumbnail_url", "thumbnail_width": 600,
                                                  "thumbnail_height": 600}).get("thumbnail_url")
            except MetaError:
                url = c["thumb"]
        if not url:
            failed += 1
            continue
        try:
            got = download(url)
            if not got:
                failed += 1
                continue
            data, ctype = got
            name = f"{c['ad_id']}-{hashlib.sha1(key.encode()).hexdigest()[:8]}.{IMAGE_TYPES[ctype]}"
            db.upload(BUCKET, name, data, ctype)
            db.upsert("meta_ads", "ad_id", [{"ad_id": c["ad_id"], "bild_pfad": name, "bild_quelle": key,
                                             "bild_geladen_am": datetime.now(timezone.utc).isoformat()}])
            new += 1
        except (urllib.error.URLError, TimeoutError, RuntimeError) as e:
            failed += 1
            if failed <= 5:
                log(f"  Bild für Anzeige {c['ad_id']} nicht geladen: {e}")
        time.sleep(0.2)
    return new, same, failed


def fetch_days(meta: Meta, db: Supabase, account: str, since: date, until: date) -> tuple[int, float, int]:
    """Figures per day and ad from since to until (inclusive) → meta_ads_daily. Returns (rows, spend, leads)."""
    count, spend, leads = 0, 0.0, 0
    start = since
    while start <= until:
        end = min(start + timedelta(days=CHUNK_DAYS - 1), until)
        data = meta.all_pages(f"{account}/insights", {
            "level": "ad",
            "time_increment": 1,
            "time_range": json.dumps({"since": start.isoformat(), "until": end.isoformat()}),
            "fields": "ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,reach,clicks,actions",
            "limit": 500,
        })
        rows = []
        for r in data:
            if is_ofi(r.get("ad_name"), r.get("adset_name"), r.get("campaign_name")):
                continue
            acts = {a["action_type"]: int(float(a.get("value", 0))) for a in r.get("actions") or []}
            row = {
                "day": r["date_start"], "ad_id": r["ad_id"], "adset_id": r.get("adset_id"),
                "campaign_id": r.get("campaign_id"),
                "spend": float(r.get("spend") or 0), "impressions": int(r.get("impressions") or 0),
                "reach": int(r.get("reach") or 0), "clicks": int(r.get("clicks") or 0),
                "link_clicks": acts.get("link_click", 0), "landing_page_views": acts.get("landing_page_view", 0),
                "leads": acts.get("lead", 0), "actions": acts,
                "fetched_at": datetime.now(timezone.utc).isoformat(),
            }
            rows.append(row)
            spend += row["spend"]
            leads += row["leads"]
        db.upsert("meta_ads_daily", "day,ad_id", rows)
        count += len(rows)
        log(f"  {start} bis {end}: {len(rows)} Zeilen")
        start = end + timedelta(days=1)
        time.sleep(1)  # be gentle with Meta's rate limits
    return count, spend, leads


def main() -> int:
    parser = argparse.ArgumentParser(description="Meta Ads figures for Anton (WICH-7.5).")
    parser.add_argument("--env", required=True, help="path to the .env file with the keys")
    parser.add_argument("--probe", action="store_true", help="only test the connection and print totals, save nothing")
    parser.add_argument("--days", type=int, default=30, help="--probe: period for the totals (default 30 days)")
    parser.add_argument("--seit", help="fetch from this date (YYYY-MM-DD), e.g. once for the whole history")
    parser.add_argument("--nur-bilder", action="store_true", help="only ads, texts and pictures – no daily figures")
    parser.add_argument("--ohne-bilder", action="store_true", help="skip the picture download")
    args = parser.parse_args()

    env = read_env(args.env)
    token, account = env.get("META_ACCESS_TOKEN"), env.get("META_AD_ACCOUNT_ID", "")
    if not token or not account:
        print("FEHLER: META_ACCESS_TOKEN oder META_AD_ACCOUNT_ID fehlt in der .env")
        return 1
    if not account.startswith("act_"):
        account = "act_" + account  # Meta wants the prefix; Ads Manager sometimes shows the bare number
    meta = Meta(token, env.get("META_API_VERSION") or DEFAULT_API_VERSION)
    if args.probe:
        try:
            probe(meta, account, args.days)
        except MetaError as e:
            log(f"FEHLER von Meta: {e}")
            return 1
        return 0

    url, secret = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    if not url or not secret:
        print("FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env")
        return 1
    db = Supabase(url, secret)
    until = date.today() - timedelta(days=1)  # today is not finished yet
    since = date.fromisoformat(args.seit) if args.seit else until - timedelta(days=NIGHTLY_DAYS - 1)
    log(f"Meta-Kennzahlen {since} bis {until}")
    candidates: list[dict] = []
    try:
        candidates = fetch_ads(meta, db, account)
        log(f"  Anzeigen mit Texten: {len(candidates)}")
    except MetaError as e:  # the figures matter more than the texts – carry on without them
        log(f"  FEHLER bei den Anzeigentexten, weiter mit den Zahlen: {e}")
    if not args.nur_bilder:
        try:
            rows, spend, leads = fetch_days(meta, db, account, since, until)
        except MetaError as e:
            log(f"FEHLER bei den Tageszahlen: {e}")
            return 1
        log(f"  {rows} Tageszeilen, Ausgaben {spend:.2f} EUR, Leads {leads}")
        # new campaigns ask to be assigned to a district and a category (one notification to the admins, 0079)
        try:
            n = db.rpc("meta_neue_kampagnen_melden", {})
            if n:
                log(f"  Neue Kampagnen gemeldet (Landkreis/Kategorie zuordnen): {n}")
        except Exception as e:  # noqa: BLE001 – a notification never stops the figures
            log(f"  Meldung neuer Kampagnen nicht möglich: {str(e)[:150]}")
    if candidates and not args.ohne_bilder:
        try:  # pictures last: they are the least important part, an error here never stops the figures
            new, same, failed = fetch_pictures(meta, db, account, candidates)
            log(f"  Anzeigenbilder: {new} neu, {same} unverändert, {failed} ohne Bild")
        except Exception as e:  # noqa: BLE001 – log and finish normally
            log(f"  FEHLER bei den Anzeigenbildern (Zahlen sind gespeichert): {e}")
        try:  # carousel cards (0088) – like the pictures, never stops the figures
            new, same, failed = fetch_carousels(meta, db, account, candidates)
            log(f"  Karussell-Karten: {new} neu, {same} unverändert, {failed} nicht möglich")
        except Exception as e:  # noqa: BLE001
            log(f"  FEHLER bei den Karussell-Karten (Zahlen sind gespeichert): {e}")
        try:  # video frames for Anton (0087) – like the pictures, never stops the figures
            new, same, failed = fetch_videos(meta, db, candidates)
            log(f"  Video-Standbilder: {new} neu, {same} unverändert, {failed} nicht möglich")
        except Exception as e:  # noqa: BLE001
            log(f"  FEHLER bei den Video-Standbildern (Zahlen sind gespeichert): {e}")
    log("fertig")
    return 0


if __name__ == "__main__":
    sys.exit(main())
