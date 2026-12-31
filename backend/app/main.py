"""FastAPI application entry point for MINE DATA."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.core import backup_manager, config
from app.core.csv_store import default_store
from app.core.deps import get_current_user
from app.core.tables import DATA_TABLE_HEADERS
from app.routers import ai_analytics, analytics, audit, auth, csv_io, expenses, master, operations, salary, stock


@asynccontextmanager
async def lifespan(_app: FastAPI):
    default_store.ensure_all_tables()
    backup_manager.ensure_daily_backup()
    yield


app = FastAPI(
    title="MINE DATA - Quarry & Crusher Management System",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(audit.router)
app.include_router(master.router)
app.include_router(operations.router)
app.include_router(expenses.router)
app.include_router(analytics.router)
app.include_router(ai_analytics.router)
app.include_router(stock.router)
app.include_router(csv_io.router)
app.include_router(salary.router)


@app.get("/api/health")
def health_check() -> dict[str, str | int]:
    return {
        "status": "ok",
        "data_dir": str(config.DATA_DIR),
        "backups_dir": str(config.BACKUPS_DIR),
        "tables_configured": len(DATA_TABLE_HEADERS),
    }


@app.get("/api/system/tables")
def list_tables(
    _user: dict[str, str] = Depends(get_current_user),
) -> dict[str, list[str]]:
    return DATA_TABLE_HEADERS


@app.post("/api/system/backup")
def create_manual_backup(
    _user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    backup_path = backup_manager.create_backup(reason="manual")
    return {"filename": backup_path.name, "path": str(backup_path)}


@app.get("/api/system/backups")
def get_backups(
    _user: dict[str, str] = Depends(get_current_user),
) -> list[dict[str, str | int]]:
    return backup_manager.list_backups()


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend(full_path: str) -> FileResponse:
    """Serve built React SPA files on LAN without shadowing /api routes."""
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")

    dist_dir = config.FRONTEND_DIST_DIR.resolve()
    index_file = dist_dir / "index.html"
    if not index_file.exists():
        raise HTTPException(
            status_code=404,
            detail="Frontend build not found. Run 'npm.cmd run build' inside frontend/.",
        )

    if full_path:
        candidate = (dist_dir / full_path).resolve()
        if candidate.is_relative_to(dist_dir) and candidate.is_file():
            return FileResponse(candidate)

    return FileResponse(index_file)
