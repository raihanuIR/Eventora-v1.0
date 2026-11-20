import asyncio
from contextlib import asynccontextmanager

import socketio
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import db
from .config import settings
from .jobs import expire_holds_loop
from .routes import admin, auth, bookings, events, organizer, payments, roles, staff, tickets, venues
from .sockets import sio


@asynccontextmanager
async def lifespan(_: FastAPI):
    await db.init()
    task = asyncio.create_task(expire_holds_loop())
    print(f"API ready (payments: {settings.payment_provider})")
    try:
        yield
    finally:
        task.cancel()
        await db.close()


app = FastAPI(title="Eventora API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# The client expects errors as {"error": "message"} (same as the Node API).
@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    field_errors: dict[str, list[str]] = {}
    for err in exc.errors():
        field_errors.setdefault(str(err["loc"][-1]), []).append(err["msg"])
    return JSONResponse(status_code=400, content={"error": {"fieldErrors": field_errors, "formErrors": []}})


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    print("unhandled error:", repr(exc))
    return JSONResponse(status_code=500, content={"error": "Internal server error"})


@app.get("/api/health")
async def health():
    return {"ok": True}


for module in (auth, events, venues, bookings, payments, tickets, roles, organizer, staff, admin):
    app.include_router(module.router)

# Run this one: it serves the REST API and Socket.IO on the same port.
asgi = socketio.ASGIApp(sio, other_asgi_app=app)
