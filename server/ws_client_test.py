"""Drive the real WebSocket endpoint with actual socket clients (direct + group)."""
import asyncio
import json
import os

import httpx
import websockets

PORT = os.environ.get("PORT", "8010")
BASE = f"http://127.0.0.1:{PORT}"
WS = f"ws://127.0.0.1:{PORT}"


async def next_message(ws, who):
    for _ in range(6):
        evt = json.loads(await asyncio.wait_for(ws.recv(), timeout=3))
        if evt.get("type") == "message":
            return evt
    raise AssertionError(f"{who} never got a message frame")


async def main():
    async with httpx.AsyncClient(base_url=BASE) as http:
        a = (await http.post("/api/auth/signup", json={"email": "a@x.com", "username": "alice", "password": "secret1"})).json()
        b = (await http.post("/api/auth/signup", json={"email": "b@x.com", "username": "bob", "password": "secret2"})).json()
        c = (await http.post("/api/auth/signup", json={"email": "c@x.com", "username": "carol", "password": "secret3"})).json()
        a_id, b_id, c_id = a["user"]["id"], b["user"]["id"], c["user"]["id"]

        direct = (await http.post("/api/conversations/direct", json={"user_id": b_id},
                                  headers={"Authorization": f"Bearer {a['token']}"})).json()
        group = (await http.post("/api/conversations/group",
                                 json={"name": "Squad", "member_ids": [b_id, c_id]},
                                 headers={"Authorization": f"Bearer {a['token']}"})).json()

    async with websockets.connect(f"{WS}/ws?token={a['token']}") as aw, \
               websockets.connect(f"{WS}/ws?token={b['token']}") as bw, \
               websockets.connect(f"{WS}/ws?token={c['token']}") as cw:
        for w in (aw, bw, cw):
            await w.recv()  # drain presence:init

        # direct: alice -> bob
        await aw.send(json.dumps({"type": "message", "conversationId": direct["id"], "text": "yo bob"}))
        a_echo = await next_message(aw, "alice")
        b_dm = await next_message(bw, "bob")
        assert a_echo["message"]["text"] == "yo bob"
        assert b_dm["conversation"]["other_user"]["username"] == "alice"
        print("direct OK:", b_dm["message"]["text"], "| bob sees peer:", b_dm["conversation"]["other_user"]["username"])

        # group: bob -> everyone
        await bw.send(json.dumps({"type": "message", "conversationId": group["id"], "text": "gm squad"}))
        ga = await next_message(aw, "alice")
        gb = await next_message(bw, "bob")
        gc = await next_message(cw, "carol")
        for who, evt in (("alice", ga), ("bob", gb), ("carol", gc)):
            assert evt["message"]["text"] == "gm squad", who
            assert evt["conversation"]["name"] == "Squad", who
        print("group OK: delivered 'gm squad' to alice, bob, carol")
        print("REAL-SOCKET DIRECT + GROUP DELIVERY OK")


asyncio.run(main())
