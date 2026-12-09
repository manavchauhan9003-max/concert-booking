"""Fire many simultaneous hold requests for ONE seat at a running server.

    python scripts/demo_concurrent.py --show-id 1 --seat-id 100 --users 50

Expected: exactly one HTTP 201, every other request HTTP 409.
"""

import argparse
import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

import httpx


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--base-url", default="http://localhost:8000")
    p.add_argument("--show-id", type=int, default=1)
    p.add_argument("--seat-id", type=int, required=True)
    p.add_argument("--users", type=int, default=50)
    args = p.parse_args()

    barrier = threading.Barrier(args.users)

    def attempt(i: int) -> int:
        with httpx.Client(base_url=args.base_url, timeout=30) as c:
            barrier.wait()  # release all requests at the same moment
            r = c.post(
                f"/shows/{args.show_id}/holds",
                json={"user_id": f"user-{i}", "seat_ids": [args.seat_id]},
            )
            return r.status_code

    with ThreadPoolExecutor(max_workers=args.users) as pool:
        codes = Counter(pool.map(attempt, range(args.users)))
    print(f"{args.users} concurrent requests for seat {args.seat_id}: {dict(codes)}")
    ok = codes.get(201, 0) == 1 and codes.get(409, 0) == args.users - 1
    print("PASS: exactly one winner" if ok else "FAIL: unexpected result")


if __name__ == "__main__":
    main()
