"""In-memory registry of live WebSocket connections, keyed by user id.

A single user may have several open sockets (multiple tabs / devices), so each
user id maps to a set of sockets. This state lives in the process, which is why
the server must run as a single long-lived instance (e.g. Render Web Service),
not as stateless serverless functions.
"""
import asyncio

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, user_id: str, websocket: WebSocket) -> bool:
        """Register a socket. Returns True if this is the user's first socket."""
        await websocket.accept()
        async with self._lock:
            sockets = self._connections.setdefault(user_id, set())
            was_offline = len(sockets) == 0
            sockets.add(websocket)
        return was_offline

    async def disconnect(self, user_id: str, websocket: WebSocket) -> bool:
        """Remove a socket. Returns True if the user has no sockets left."""
        async with self._lock:
            sockets = self._connections.get(user_id)
            if not sockets:
                return True
            sockets.discard(websocket)
            if not sockets:
                self._connections.pop(user_id, None)
                return True
        return False

    def is_online(self, user_id: str) -> bool:
        return bool(self._connections.get(user_id))

    def online_users(self) -> list[str]:
        return list(self._connections.keys())

    async def send_to_user(self, user_id: str, payload: dict) -> None:
        sockets = list(self._connections.get(user_id, set()))
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception:
                # Socket is dead; drop it.
                await self.disconnect(user_id, ws)

    async def broadcast(self, payload: dict, exclude: str | None = None) -> None:
        for user_id in self.online_users():
            if user_id == exclude:
                continue
            await self.send_to_user(user_id, payload)


manager = ConnectionManager()
