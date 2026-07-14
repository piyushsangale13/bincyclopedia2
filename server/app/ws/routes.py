from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from ..core.database import get_db
from ..core.security import decode_access_token
from .handlers import handle_event
from .manager import manager

router = APIRouter()


async def _presence(user_id: str, online: bool) -> None:
    await manager.broadcast(
        {"type": "presence", "userId": user_id, "online": online},
        exclude=user_id,
    )


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: str = Query(...)):
    # Browsers can't set Authorization headers on a WebSocket, so the JWT
    # arrives as a query parameter: ws://host/ws?token=...
    user_id = decode_access_token(token)
    if not user_id:
        await websocket.close(code=4401)  # unauthorized
        return

    first_socket = await manager.connect(user_id, websocket)
    if first_socket:
        await _presence(user_id, online=True)

    # Tell the newcomer who is currently online.
    await websocket.send_json(
        {"type": "presence:init", "online": manager.online_users()}
    )

    db = get_db()

    try:
        while True:
            data = await websocket.receive_json()
            await handle_event(db, manager, user_id, data)
    except WebSocketDisconnect:
        pass
    finally:
        now_offline = await manager.disconnect(user_id, websocket)
        if now_offline:
            await _presence(user_id, online=False)
