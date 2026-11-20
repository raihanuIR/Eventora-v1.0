import json

import asyncpg

from .config import settings

pool: asyncpg.Pool | None = None


async def _init_connection(conn: asyncpg.Connection) -> None:
    # json_build_object(...) comes back as str by default; decode it to dict.
    await conn.set_type_codec("json", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")
    await conn.set_type_codec("jsonb", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")


async def init() -> None:
    global pool
    pool = await asyncpg.create_pool(
        settings.database_url, min_size=2, max_size=20, init=_init_connection
    )


async def close() -> None:
    if pool:
        await pool.close()


def get_pool() -> asyncpg.Pool:
    assert pool is not None, "database pool is not initialised"
    return pool


async def fetch(sql: str, *args) -> list[dict]:
    return [dict(r) for r in await get_pool().fetch(sql, *args)]


async def fetchrow(sql: str, *args) -> dict | None:
    r = await get_pool().fetchrow(sql, *args)
    return dict(r) if r else None


async def execute(sql: str, *args) -> str:
    return await get_pool().execute(sql, *args)


async def fetchval(sql: str, *args):
    return await get_pool().fetchval(sql, *args)
