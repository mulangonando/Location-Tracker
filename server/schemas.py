from pydantic import BaseModel, EmailStr, Field
from datetime import datetime
from typing import Optional, List


# --- Auth ---

class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class UserResponse(BaseModel):
    id: str
    full_name: str
    email: str
    role: str
    is_active: bool

    model_config = {"from_attributes": True}


# --- Location ---

class LocationPointIn(BaseModel):
    client_uuid: str
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    accuracy: Optional[float] = None
    speed: Optional[float] = None
    captured_at: datetime


class LocationBatchRequest(BaseModel):
    points: List[LocationPointIn] = Field(..., max_length=500)


class LocationBatchResponse(BaseModel):
    saved_ids: List[str]
    skipped: int


class LocationConfigResponse(BaseModel):
    location_interval_minutes: int
    sync_interval_minutes: int


class LocationHistoryEntry(BaseModel):
    location_id: int
    latitude: float
    longitude: float
    accuracy: Optional[float]
    speed: Optional[float]
    captured_at: datetime
    received_at: datetime

    model_config = {"from_attributes": True}


class LocationHistoryResponse(BaseModel):
    user_id: str
    total: int
    skip: int
    limit: int
    points: List[LocationHistoryEntry]


# --- Pause / Resume ---

class PauseRequest(BaseModel):
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=1440)
    reason: Optional[str] = None


class PauseStatusResponse(BaseModel):
    is_paused: bool
    paused_until: Optional[datetime] = None
    reason: Optional[str] = None


# --- Admin ---

class CreateUserRequest(BaseModel):
    full_name: str = Field(..., min_length=2)
    email: EmailStr
    password: str = Field(..., min_length=6)
    role: str = "sales_rep"


class UpdateUserRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2)
    is_active: Optional[bool] = None
    role: Optional[str] = None


class UpdateConfigRequest(BaseModel):
    location_interval_minutes: Optional[int] = Field(default=None, ge=1, le=60)
    sync_interval_minutes: Optional[int] = Field(default=None, ge=1, le=60)


class LiveLocationEntry(BaseModel):
    user_id: str
    full_name: str
    email: str
    latitude: float
    longitude: float
    captured_at: datetime
    is_paused: bool = False
    paused_until: Optional[datetime] = None
    pause_reason: Optional[str] = None
