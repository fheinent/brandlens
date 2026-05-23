"""BrandLens — FastAPI app entry."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

load_dotenv()

from db import init_db

BASE_DIR = Path(__file__).resolve().parent
DEPLOY_ENV = os.getenv("BRANDLENS_ENV", "development")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="BrandLens", lifespan=lifespan)


class HealthResponse(BaseModel):
    status: str
    env: str


@app.get("/api/health")
async def health() -> HealthResponse:
    return HealthResponse(status="ok", env=DEPLOY_ENV)


static_dir = BASE_DIR / "static"
if static_dir.exists():
    app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")


@app.get("/")
async def root():
    index = static_dir / "index.html"
    if index.exists():
        return FileResponse(str(index))
    return {"app": "BrandLens", "status": "backend up, frontend not built yet"}


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
