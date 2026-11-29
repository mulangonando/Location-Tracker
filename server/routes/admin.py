from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from database import get_db
from models import User, UserRole, LocationHistory, SystemConfig
from schemas import CreateUserRequest, UpdateUserRequest, UpdateConfigRequest, UserResponse, LiveLocationEntry, LocationConfigResponse
from auth import hash_password, require_admin
from routes.location import compute_pause_status

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).order_by(User.created_at.desc()))
    users = result.scalars().all()
    return [UserResponse(id=u.user_id, full_name=u.full_name, email=u.email, role=u.role, is_active=u.is_active) for u in users]


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: CreateUserRequest,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    existing = await db.execute(select(User).where(User.email == body.email.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        full_name=body.full_name,
        email=body.email.lower(),
        password_hash=hash_password(body.password),
        role=body.role,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return UserResponse(id=user.user_id, full_name=user.full_name, email=user.email, role=user.role, is_active=user.is_active)


@router.get("/locations/live", response_model=list[LiveLocationEntry])
async def live_locations(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    # Latest location per user via subquery
    subq = (
        select(LocationHistory.user_id, func.max(LocationHistory.captured_at).label("max_ts"))
        .group_by(LocationHistory.user_id)
        .subquery()
    )
    result = await db.execute(
        select(LocationHistory, User)
        .join(subq, (LocationHistory.user_id == subq.c.user_id) & (LocationHistory.captured_at == subq.c.max_ts))
        .join(User, User.user_id == LocationHistory.user_id)
    )
    rows = result.all()
    entries = []
    for loc, user in rows:
        pause = await compute_pause_status(db, loc.user_id)
        entries.append(
            LiveLocationEntry(
                user_id=loc.user_id,
                full_name=user.full_name,
                email=user.email,
                latitude=loc.latitude,
                longitude=loc.longitude,
                captured_at=loc.captured_at,
                is_paused=pause.is_paused,
                paused_until=pause.paused_until,
                pause_reason=pause.reason,
            )
        )
    return entries


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: str,
    body: UpdateUserRequest,
    current_admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.user_id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if body.is_active is False and user.user_id == current_admin.user_id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own account")
    if body.full_name is not None:
        user.full_name = body.full_name
    if body.is_active is not None:
        user.is_active = body.is_active
    if body.role is not None:
        user.role = body.role
    await db.commit()
    await db.refresh(user)
    return UserResponse(id=user.user_id, full_name=user.full_name, email=user.email, role=user.role, is_active=user.is_active)


@router.patch("/config", response_model=LocationConfigResponse)
async def update_config(
    body: UpdateConfigRequest,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    updates = {}
    if body.location_interval_minutes is not None:
        updates["location_interval_minutes"] = str(body.location_interval_minutes)
    if body.sync_interval_minutes is not None:
        updates["sync_interval_minutes"] = str(body.sync_interval_minutes)

    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided to update")

    for key, value in updates.items():
        result = await db.execute(select(SystemConfig).where(SystemConfig.config_key == key))
        row = result.scalar_one_or_none()
        if row:
            row.config_value = value
        else:
            db.add(SystemConfig(config_key=key, config_value=value))

    await db.commit()

    # Return the full current config
    result = await db.execute(
        select(SystemConfig).where(
            SystemConfig.config_key.in_(["location_interval_minutes", "sync_interval_minutes"])
        )
    )
    rows = {r.config_key: int(r.config_value) for r in result.scalars()}
    return LocationConfigResponse(
        location_interval_minutes=rows.get("location_interval_minutes", 5),
        sync_interval_minutes=rows.get("sync_interval_minutes", 15),
    )
