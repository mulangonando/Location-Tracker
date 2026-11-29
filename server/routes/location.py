from fastapi import APIRouter, Depends, status, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from database import get_db
from models import LocationHistory, SystemConfig, User, PauseEvent, PauseAction
from schemas import (
    LocationBatchRequest, LocationBatchResponse, LocationConfigResponse,
    LocationHistoryResponse, LocationHistoryEntry, PauseRequest, PauseStatusResponse,
)
from auth import get_current_user, require_admin
from datetime import datetime, timezone, timedelta

router = APIRouter(prefix="/location", tags=["location"])

DEFAULT_CONFIG = {
    "location_interval_minutes": 5,
    "sync_interval_minutes": 10,
}


@router.get("/config", response_model=LocationConfigResponse)
async def get_config(
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(SystemConfig).where(
            SystemConfig.config_key.in_(["location_interval_minutes", "sync_interval_minutes"])
        )
    )
    rows = {r.config_key: int(r.config_value) for r in result.scalars()}
    return LocationConfigResponse(
        location_interval_minutes=rows.get("location_interval_minutes", DEFAULT_CONFIG["location_interval_minutes"]),
        sync_interval_minutes=rows.get("sync_interval_minutes", DEFAULT_CONFIG["sync_interval_minutes"]),
    )


@router.post("/batch", response_model=LocationBatchResponse, status_code=status.HTTP_200_OK)
async def batch_location(
    body: LocationBatchRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    saved_ids: list[str] = []
    skipped = 0

    for point in body.points:
        # Check for duplicate by client_uuid (idempotent)
        existing = await db.execute(
            select(LocationHistory.client_uuid).where(LocationHistory.client_uuid == point.client_uuid)
        )
        if existing.scalar_one_or_none():
            skipped += 1
            continue

        db.add(LocationHistory(
            client_uuid=point.client_uuid,
            user_id=user.user_id,
            latitude=point.latitude,
            longitude=point.longitude,
            accuracy=point.accuracy,
            speed=point.speed,
            captured_at=point.captured_at,
            received_at=datetime.now(timezone.utc),
        ))
        saved_ids.append(point.client_uuid)

    await db.commit()
    return LocationBatchResponse(saved_ids=saved_ids, skipped=skipped)


@router.get("/history/{user_id}", response_model=LocationHistoryResponse)
async def location_history(
    user_id: str,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=500),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    user_check = await db.execute(select(User.user_id).where(User.user_id == user_id))
    if not user_check.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="User not found")

    date_filters = [LocationHistory.user_id == user_id]
    if from_date is not None:
        date_filters.append(LocationHistory.captured_at >= from_date)
    if to_date is not None:
        date_filters.append(LocationHistory.captured_at <= to_date)

    total_result = await db.execute(
        select(func.count()).where(*date_filters)
    )
    total = total_result.scalar_one()

    points_result = await db.execute(
        select(LocationHistory)
        .where(*date_filters)
        .order_by(LocationHistory.captured_at.desc())
        .offset(skip)
        .limit(limit)
    )
    points = points_result.scalars().all()

    return LocationHistoryResponse(
        user_id=user_id,
        total=total,
        skip=skip,
        limit=limit,
        points=[LocationHistoryEntry.model_validate(p) for p in points],
    )


async def compute_pause_status(db: AsyncSession, user_id: str) -> PauseStatusResponse:
    """Current pause state derived from the latest pause event for a user.

    A user is paused when their most recent event is a 'pause' AND either it has
    no expiry (indefinite) or the expiry is still in the future. A timed pause
    that has elapsed is treated as resumed.
    """
    result = await db.execute(
        select(PauseEvent)
        .where(PauseEvent.user_id == user_id)
        .order_by(PauseEvent.event_timestamp.desc())
        .limit(1)
    )
    latest = result.scalar_one_or_none()

    if not latest or latest.action != PauseAction.pause:
        return PauseStatusResponse(is_paused=False)

    if latest.paused_until is not None:
        paused_until = latest.paused_until
        if paused_until.tzinfo is None:
            paused_until = paused_until.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) >= paused_until:
            return PauseStatusResponse(is_paused=False)

    return PauseStatusResponse(
        is_paused=True,
        paused_until=latest.paused_until,
        reason=latest.reason,
    )


@router.post("/pause", response_model=PauseStatusResponse)
async def pause_tracking(
    body: PauseRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    paused_until = None
    if body.duration_minutes is not None:
        paused_until = datetime.now(timezone.utc) + timedelta(minutes=body.duration_minutes)

    db.add(PauseEvent(
        user_id=user.user_id,
        action=PauseAction.pause,
        reason=body.reason,
        paused_until=paused_until,
    ))
    await db.commit()

    return PauseStatusResponse(is_paused=True, paused_until=paused_until, reason=body.reason)


@router.post("/resume", response_model=PauseStatusResponse)
async def resume_tracking(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    db.add(PauseEvent(user_id=user.user_id, action=PauseAction.resume))
    await db.commit()
    return PauseStatusResponse(is_paused=False)


@router.get("/pause-status", response_model=PauseStatusResponse)
async def pause_status(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await compute_pause_status(db, user.user_id)
