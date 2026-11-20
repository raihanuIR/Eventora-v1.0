"""Concurrency / load test for seat locking (NFR2, NFR3).

Needs the API running in sandbox mode and seeded data:
    uvicorn app.main:asgi --port 4000
    python loadtest.py --users 100 --event 1

Phase 1 (contention): every user tries to hold the SAME seat at once.
                      Exactly one must succeed, the rest must get 409.
Phase 2 (throughput): every user holds a DIFFERENT seat in parallel.
All holds are released at the end.
"""
import argparse
import asyncio
import statistics
import sys
import time

import httpx

parser = argparse.ArgumentParser()
parser.add_argument("--api", default="http://localhost:4000")
parser.add_argument("--users", type=int, default=100)
parser.add_argument("--event", type=int, default=1)
args = parser.parse_args()

failed = False


def check(ok: bool, msg: str) -> None:
    global failed
    print(("PASS  " if ok else "FAIL  ") + msg)
    failed = failed or not ok


def p95(values: list[float]) -> float:
    return sorted(values)[min(len(values) - 1, int(len(values) * 0.95))]


async def timed(client: httpx.AsyncClient, method: str, path: str, token: str | None = None, **kw):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    t0 = time.perf_counter()
    res = await client.request(method, f"/api{path}", headers=headers, **kw)
    return res, (time.perf_counter() - t0) * 1000


async def main() -> None:
    n = args.users
    run = int(time.time())
    limits = httpx.Limits(max_connections=n + 10, max_keepalive_connections=n + 10)
    async with httpx.AsyncClient(base_url=args.api, timeout=60, limits=limits) as client:
        print(f"Registering {n} users against {args.api} ...")
        tokens: list[str] = []
        for i in range(0, n, 20):
            batch = await asyncio.gather(*(
                timed(client, "POST", "/auth/register", json={
                    "name": f"Load {i + j}", "email": f"load{run}_{i + j}@example.com", "password": "password123"})
                for j in range(min(20, n - i))
            ))
            for res, _ in batch:
                if res.status_code != 201:
                    sys.exit(f"register failed: {res.text}")
                tokens.append(res.json()["token"])

        seats, _ = await timed(client, "GET", f"/events/{args.event}/seats")
        free = [s for s in seats.json() if s["status"] == "AVAILABLE"]
        if len(free) < n + 1:
            sys.exit(f"Need >= {n + 1} available seats, event {args.event} has {len(free)}")

        def hold(token: str, seat_id: int):
            return timed(client, "POST", "/bookings", token, json={"event_id": args.event, "event_seat_ids": [seat_id]})

        holds: list[tuple[int, str]] = []  # (booking_id, token)

        # Phase 1: contention on one seat
        target = free[0]["event_seat_id"]
        p1 = await asyncio.gather(*(hold(t, target) for t in tokens))
        wins = [(r, t) for (r, _), t in zip(p1, tokens) if r.status_code == 201]
        conflicts = [r for r, _ in p1 if r.status_code == 409]
        print(f"\nPhase 1: {n} users -> 1 seat | success={len(wins)} conflict={len(conflicts)} "
              f"p95={p95([ms for _, ms in p1]):.0f}ms")
        check(len(wins) == 1, "exactly one user got the seat (zero double-booking)")
        check(len(wins) + len(conflicts) == n, "every other request got a clean 409 (no 5xx)")
        holds += [(r.json()["booking_id"], t) for r, t in wins]

        # Phase 2: parallel, different seats
        t0 = time.perf_counter()
        p2 = await asyncio.gather(*(hold(t, free[i + 1]["event_seat_id"]) for i, t in enumerate(tokens)))
        secs = time.perf_counter() - t0
        ok2 = [(r, t) for (r, _), t in zip(p2, tokens) if r.status_code == 201]
        latencies = [ms for _, ms in p2]
        print(f"\nPhase 2: {n} users -> distinct seats | success={len(ok2)} total={secs:.2f}s "
              f"({n / secs:.0f} req/s) p95={p95(latencies):.0f}ms median={statistics.median(latencies):.0f}ms")
        check(all(r.status_code < 500 for r, _ in p2), "no server errors under parallel load")
        check(p95(latencies) < 2000, "p95 latency under 2 s (NFR1)")
        holds += [(r.json()["booking_id"], t) for r, t in ok2]

        # Cleanup
        await asyncio.gather(*(timed(client, "POST", f"/bookings/{bid}/cancel", t) for bid, t in holds))
        print(f"\nReleased {len(holds)} holds.")

    sys.exit(1 if failed else 0)


asyncio.run(main())
