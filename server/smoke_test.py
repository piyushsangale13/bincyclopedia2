"""End-to-end smoke test against an in-process async Mongo mock.

Exercises the real routers/services/crud + the realtime dispatch logic for both
direct and group chats, without needing a live MongoDB.
Run:  .venv/bin/python -u smoke_test.py
"""
import asyncio
import json

import mongomock_motor

# Patch the Motor client with an async in-memory mock BEFORE the app boots.
from app.core import database

database.AsyncIOMotorClient = mongomock_motor.AsyncMongoMockClient

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.ws.handlers import handle_event  # noqa: E402
from app.ws.manager import ConnectionManager  # noqa: E402

failures = []


def check(name, cond):
    print(f"{'PASS' if cond else 'FAIL'}  {name}")
    if not cond:
        failures.append(name)


class FakeWS:
    def __init__(self):
        self.sent = []

    async def accept(self):
        pass

    async def send_json(self, payload):
        # Mirror Starlette's websocket.send_json (json.dumps), so a
        # non-serializable field (e.g. a raw datetime) would raise here too.
        json.dumps(payload)
        self.sent.append(payload)


def signup(client, email, username, pw="secret1"):
    r = client.post(
        "/api/auth/signup",
        json={"email": email, "username": username, "password": pw},
    )
    assert r.status_code == 200, r.text
    return r.json()


with TestClient(app) as client:
    check("health endpoint", client.get("/health").json()["status"] == "healthy")

    alice = signup(client, "alice@x.com", "alice")
    bob = signup(client, "bob@x.com", "bob")
    carol = signup(client, "carol@x.com", "carol")

    a_hdr = {"Authorization": f"Bearer {alice['token']}"}
    b_hdr = {"Authorization": f"Bearer {bob['token']}"}
    c_hdr = {"Authorization": f"Bearer {carol['token']}"}
    a_id, b_id, c_id = (u["user"]["id"] for u in (alice, bob, carol))

    # --- duplicate / validation guards ---
    check(
        "duplicate email -> 409",
        client.post(
            "/api/auth/signup",
            json={"email": "alice@x.com", "username": "alice3", "password": "xxxxxx"},
        ).status_code
        == 409,
    )

    # --- user search ---
    res = client.get("/api/users/search?q=bo", headers=a_hdr).json()
    check("search finds bob", any(u["username"] == "bob" for u in res))

    # ============ DIRECT CHAT ============
    direct = client.post(
        "/api/conversations/direct", json={"user_id": b_id}, headers=a_hdr
    ).json()
    check("direct convo created", direct["type"] == "direct")
    check("direct other_user is bob (alice's view)", direct["other_user"]["username"] == "bob")

    dm = client.get(f"/api/conversations/{direct['id']}/messages", headers=a_hdr)
    check("direct messages empty", dm.status_code == 200 and dm.json() == [])

    # non-participant carol cannot read
    check(
        "non-participant blocked",
        client.get(f"/api/conversations/{direct['id']}/messages", headers=c_hdr).status_code
        == 403,
    )

    # ============ GROUP CHAT ============
    group = client.post(
        "/api/conversations/group",
        json={"name": "Team Rocket", "member_ids": [b_id, c_id]},
        headers=a_hdr,
    ).json()
    check("group convo created", group["type"] == "group")
    check("group name set", group["name"] == "Team Rocket")
    check("group has 3 members (creator + 2)", len(group["members"]) == 3)
    check("group has no other_user", group["other_user"] is None)
    check("group has avatar color", bool(group["avatar_color"]))

    # group appears for every member
    for hdr, who in ((a_hdr, "alice"), (b_hdr, "bob"), (c_hdr, "carol")):
        convos = client.get("/api/conversations", headers=hdr).json()
        check(f"{who} sees the group", any(c["id"] == group["id"] for c in convos))

    # ============ REALTIME (direct) ============
    db = database.get_db()
    manager = ConnectionManager()
    a_ws, b_ws = FakeWS(), FakeWS()

    async def realtime_direct():
        await manager.connect(a_id, a_ws)
        await manager.connect(b_id, b_ws)
        await handle_event(db, manager, a_id, {"type": "typing", "conversationId": direct["id"], "isTyping": True})
        await handle_event(db, manager, a_id, {"type": "message", "conversationId": direct["id"], "text": "hi bob!"})

    asyncio.run(realtime_direct())

    b_typing = [e for e in b_ws.sent if e["type"] == "typing"]
    check("bob got typing (conv scoped)", b_typing and b_typing[0]["conversationId"] == direct["id"])
    b_msgs = [e for e in b_ws.sent if e["type"] == "message"]
    check("bob received direct message", len(b_msgs) == 1 and b_msgs[0]["message"]["text"] == "hi bob!")
    check("bob's convo view shows alice", b_msgs and b_msgs[0]["conversation"]["other_user"]["username"] == "alice")
    a_echo = [e for e in a_ws.sent if e["type"] == "message"]
    check("alice got direct echo", len(a_echo) == 1)
    check("alice's convo view shows bob", a_echo and a_echo[0]["conversation"]["other_user"]["username"] == "bob")

    # ============ REALTIME (group) ============
    ga, gb, gc = FakeWS(), FakeWS(), FakeWS()

    async def realtime_group():
        gmanager = ConnectionManager()
        await gmanager.connect(a_id, ga)
        await gmanager.connect(b_id, gb)
        await gmanager.connect(c_id, gc)
        await handle_event(db, gmanager, b_id, {"type": "message", "conversationId": group["id"], "text": "hey team"})

    asyncio.run(realtime_group())

    for who, ws in (("alice", ga), ("bob", gb), ("carol", gc)):
        gm = [e for e in ws.sent if e["type"] == "message"]
        check(f"group msg delivered to {who}", len(gm) == 1 and gm[0]["message"]["text"] == "hey team")
        check(f"{who}'s group view has name", gm and gm[0]["conversation"]["name"] == "Team Rocket")

    # ============ READ RECEIPTS + UNREAD ============
    ra, rb = FakeWS(), FakeWS()

    async def receipts_flow():
        rmgr = ConnectionManager()
        await rmgr.connect(a_id, ra)
        await rmgr.connect(b_id, rb)
        # alice sends to bob, bob's client acks delivered, then reads
        await handle_event(db, rmgr, a_id, {"type": "message", "conversationId": direct["id"], "text": "receipt test"})
        await handle_event(db, rmgr, b_id, {"type": "delivered", "conversationId": direct["id"]})

    asyncio.run(receipts_flow())
    # bob has unread (alice's messages); alice does not
    b_convos = client.get("/api/conversations", headers=b_hdr).json()
    b_direct = next(c for c in b_convos if c["id"] == direct["id"])
    check("bob has unread from alice", b_direct["unread_count"] >= 1)
    a_convos = client.get("/api/conversations", headers=a_hdr).json()
    check("alice has no unread (own msgs)", next(c for c in a_convos if c["id"] == direct["id"])["unread_count"] == 0)
    # alice received bob's delivered receipt
    a_receipts = [e for e in ra.sent if e["type"] == "receipt" and e["userId"] == b_id]
    check("alice got delivered receipt", bool(a_receipts) and a_receipts[-1]["delivered_at"] and not a_receipts[-1]["read_at"])

    async def read_flow():
        rmgr = ConnectionManager()
        await rmgr.connect(a_id, ra)
        await rmgr.connect(b_id, rb)
        await handle_event(db, rmgr, b_id, {"type": "read", "conversationId": direct["id"]})

    asyncio.run(read_flow())
    b_convos = client.get("/api/conversations", headers=b_hdr).json()
    check("bob unread cleared after read", next(c for c in b_convos if c["id"] == direct["id"])["unread_count"] == 0)
    a_receipts = [e for e in ra.sent if e["type"] == "receipt" and e["userId"] == b_id]
    check("alice got read receipt", a_receipts[-1]["read_at"] is not None)
    # read_state exposed in serialized conversation
    a_direct = next(c for c in client.get("/api/conversations", headers=a_hdr).json() if c["id"] == direct["id"])
    check("read_state present for bob", a_direct["read_state"].get(b_id, {}).get("read_at") is not None)

    # ============ PERSISTENCE ============
    dmsgs = client.get(f"/api/conversations/{direct['id']}/messages", headers=a_hdr).json()
    texts = [m["text"] for m in dmsgs]
    check("direct messages persisted in order", texts == ["hi bob!", "receipt test"])
    gmsgs = client.get(f"/api/conversations/{group['id']}/messages", headers=c_hdr).json()
    check("group message persisted (carol reads)", len(gmsgs) == 1 and gmsgs[0]["text"] == "hey team")

    # bob now sees the direct conversation in his list (it has a last message)
    bob_convos = client.get("/api/conversations", headers=b_hdr).json()
    check("bob sees direct convo after message", any(c["id"] == direct["id"] for c in bob_convos))

    # ============ WS AUTH ============
    try:
        with client.websocket_connect("/ws?token=garbage"):
            check("bad ws token rejected", False)
    except Exception:
        check("bad ws token rejected", True)

print()
if failures:
    print(f"{len(failures)} FAILED: {failures}")
    raise SystemExit(1)
print("ALL SMOKE TESTS PASSED")
