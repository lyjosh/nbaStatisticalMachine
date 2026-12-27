"""Bounded GET response cache, scoped to the database's latest successful sync."""
import hashlib
import json
import time
from collections import OrderedDict
from fastapi.responses import Response
from sqlalchemy import select, func
from .db import SessionLocal
from .models import SyncRun
from .config import settings

memory = OrderedDict()
redis_client = None
if settings.redis_url:
    import redis
    redis_client = redis.Redis.from_url(settings.redis_url, socket_connect_timeout=.2, socket_timeout=.2)


async def cached_read(request, call_next):
    if request.method != "GET" or not request.url.path.startswith("/api/") or request.url.path in ("/api/health", "/api/metadata/data-coverage"):
        return await call_next(request)
    try:
        with SessionLocal() as db:
            revision = db.execute(select(func.max(SyncRun.id), func.max(SyncRun.finished_at)).where(SyncRun.status == "success")).one()
        key = "cv:" + hashlib.sha256((str(revision)+str(request.url)).encode()).hexdigest()
    except Exception:
        return await call_next(request)
    cached = None
    if redis_client:
        try:
            cached = redis_client.get(key)
        except Exception:
            pass
    entry = memory.get(key)
    if cached:
        return Response(cached, media_type="application/json", headers={"X-Cache": "HIT"})
    if entry and entry[0] > time.monotonic():
        memory.move_to_end(key)
        return Response(entry[1], media_type="application/json", headers={"X-Cache": "HIT"})
    response = await call_next(request)
    if response.status_code != 200 or "application/json" not in response.headers.get("content-type", ""):
        return response
    body = b"".join([part async for part in response.body_iterator])
    if len(body) <= 1_000_000:
        memory[key] = (time.monotonic()+settings.cache_ttl, body)
        while len(memory) > 64:
            memory.popitem(last=False)
        if redis_client:
            try:
                redis_client.setex(key, settings.cache_ttl, body)
            except Exception:
                pass
    return Response(body, status_code=200, headers={**dict(response.headers), "X-Cache": "MISS"}, media_type="application/json")
