import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from database import init_db, AsyncSessionLocal
from models import User, SystemConfig
from auth import hash_password

from routes.auth import router as auth_router
from routes.location import router as location_router
from routes.admin import router as admin_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await seed_defaults()
    yield


app = FastAPI(
    title="SalesTrack API",
    version="1.0.0",
    description="Field sales & location tracking backend",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(location_router)
app.include_router(admin_router)


@app.get("/health")
async def health():
    return {"status": "ok"}


async def seed_defaults():
    async with AsyncSessionLocal() as db:
        # Seed SystemConfig
        defaults = [
            ("location_interval_minutes", "5", "How often (minutes) the mobile app records GPS"),
            ("sync_interval_minutes", "10", "How often (minutes) the mobile app uploads location data"),
        ]
        for key, value, desc in defaults:
            existing = await db.execute(select(SystemConfig).where(SystemConfig.config_key == key))
            if not existing.scalar_one_or_none():
                db.add(SystemConfig(config_key=key, config_value=value, description=desc))

        # Seed admin user if none exists
        existing_admin = await db.execute(select(User).where(User.role == "admin"))
        if not existing_admin.scalar_one_or_none():
            admin_email = os.getenv("ADMIN_EMAIL", "admin@salestrack.com")
            admin_password = os.getenv("ADMIN_PASSWORD", "admin123")
            db.add(User(
                full_name="System Admin",
                email=admin_email,
                password_hash=hash_password(admin_password),
                role="admin",
            ))

        await db.commit()
