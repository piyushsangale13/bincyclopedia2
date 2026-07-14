"""Run the real uvicorn server backed by an in-memory async Mongo mock."""
import mongomock_motor

from app.core import database

database.AsyncIOMotorClient = mongomock_motor.AsyncMongoMockClient

import uvicorn  # noqa: E402

from app.main import app  # noqa: E402

if __name__ == "__main__":
    import os

    port = int(os.environ.get("PORT", "8010"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
