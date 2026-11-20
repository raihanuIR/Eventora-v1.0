"""Apply schema.sql: python migrate.py"""
import asyncio
from pathlib import Path

import asyncpg

from app.config import settings


async def main() -> None:
    conn = await asyncpg.connect(settings.database_url)
    await conn.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf8"))
    await conn.close()
    print("Schema applied.")


asyncio.run(main())
