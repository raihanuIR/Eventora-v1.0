"""The demo seed must never run in production: it wipes every table and creates accounts with a public password."""
import asyncio

import asyncpg

import seed


def test_seed_refuses_to_touch_the_database_in_production(monkeypatch, capsys):
    monkeypatch.setattr(seed.settings, "is_prod", True)

    async def boom(*_a, **_k):
        raise AssertionError("the seed connected to the database in production")

    monkeypatch.setattr(asyncpg, "connect", boom)
    asyncio.run(seed.main())  # returns without raising and without connecting
    assert "Refusing to seed" in capsys.readouterr().out


def test_importing_the_seed_does_not_run_it():
    assert hasattr(seed, "main") and hasattr(seed, "VENUES")  # a bare import used to seed straight away
