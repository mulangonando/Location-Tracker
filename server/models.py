from sqlalchemy import Column, String, Boolean, DateTime, Enum, Float, Integer, Text, ForeignKey
from sqlalchemy.orm import declarative_base, relationship
from datetime import datetime, timezone
import uuid
import enum

Base = declarative_base()


def utcnow():
    return datetime.now(timezone.utc)


def new_uuid():
    return str(uuid.uuid4())


class UserRole(str, enum.Enum):
    sales_rep = "sales_rep"
    admin = "admin"


class SessionEventType(str, enum.Enum):
    login = "login"
    logout = "logout"


class PauseAction(str, enum.Enum):
    pause = "pause"
    resume = "resume"


class User(Base):
    __tablename__ = "users"

    user_id = Column(String, primary_key=True, default=new_uuid)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(Enum(UserRole), nullable=False, default=UserRole.sales_rep)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    location_history = relationship("LocationHistory", back_populates="user")
    session_history = relationship("SessionHistory", back_populates="user")


class LocationHistory(Base):
    __tablename__ = "location_history"

    location_id = Column(Integer, primary_key=True, autoincrement=True)
    client_uuid = Column(String, unique=True, nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.user_id"), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    accuracy = Column(Float, nullable=True)
    speed = Column(Float, nullable=True)
    captured_at = Column(DateTime(timezone=True), nullable=False, index=True)
    received_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="location_history")


class SessionHistory(Base):
    __tablename__ = "session_history"

    session_id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, ForeignKey("users.user_id"), nullable=False, index=True)
    event_type = Column(Enum(SessionEventType), nullable=False)
    event_timestamp = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="session_history")


class SystemConfig(Base):
    __tablename__ = "system_config"

    config_key = Column(String, primary_key=True)
    config_value = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class PauseEvent(Base):
    __tablename__ = "pause_events"

    pause_id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, ForeignKey("users.user_id"), nullable=False, index=True)
    action = Column(Enum(PauseAction), nullable=False)
    reason = Column(Text, nullable=True)
    paused_until = Column(DateTime(timezone=True), nullable=True)
    event_timestamp = Column(DateTime(timezone=True), default=utcnow)
