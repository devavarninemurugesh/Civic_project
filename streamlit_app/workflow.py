"""Workflow rules, SLA helpers, and UI constants for CivicFix Streamlit."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

ROLES = ("CITIZEN", "WORKER", "ADMIN")

STATUSES = (
    "SUBMITTED",
    "VERIFIED",
    "REJECTED",
    "ASSIGNED",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED",
    "REOPENED",
)

OPEN_STATUSES = ("SUBMITTED", "VERIFIED", "ASSIGNED", "IN_PROGRESS", "REOPENED")
DEADLINE_TRACKED_STATUSES = ("VERIFIED", "ASSIGNED", "IN_PROGRESS", "REOPENED")

PRIORITIES = ("LOW", "MEDIUM", "HIGH")

CATEGORIES = (
    "ROADS",
    "WATER",
    "ELECTRICITY",
    "SANITATION",
    "DRAINAGE",
    "PARKS",
    "PUBLIC_SAFETY",
    "OTHER",
)

SLA_HOURS: dict[str, int] = {
    "HIGH": 24,
    "MEDIUM": 72,
    "LOW": 7 * 24,
}

REOPEN_WINDOW_DAYS = 7

STATUS_COLORS: dict[str, str] = {
    "SUBMITTED": "#64748B",
    "VERIFIED": "#0284C7",
    "REJECTED": "#DC2626",
    "ASSIGNED": "#7C3AED",
    "IN_PROGRESS": "#D97706",
    "RESOLVED": "#059669",
    "CLOSED": "#0F766E",
    "REOPENED": "#E11D48",
}

STATUS_RGB: dict[str, list[int]] = {
    "SUBMITTED": [100, 116, 139, 210],
    "VERIFIED": [2, 132, 199, 220],
    "REJECTED": [220, 38, 38, 200],
    "ASSIGNED": [124, 58, 237, 220],
    "IN_PROGRESS": [217, 119, 6, 230],
    "RESOLVED": [5, 150, 105, 220],
    "CLOSED": [15, 118, 110, 180],
    "REOPENED": [225, 29, 72, 235],
}

PRIORITY_COLORS: dict[str, str] = {
    "HIGH": "#DC2626",
    "MEDIUM": "#D97706",
    "LOW": "#0284C7",
}

AREA_COORDS: dict[str, tuple[float, float]] = {
    "Gandhipuram": (11.0168, 76.9674),
    "RS Puram": (11.0086, 76.9512),
    "Peelamedu": (11.0283, 77.0124),
    "Saibaba Colony": (11.0235, 76.9426),
    "Race Course": (11.0005, 76.9762),
    "Ukkadam": (10.9901, 76.9617),
    "Singanallur": (11.0018, 77.0288),
    "Town Hall": (10.9958, 76.9600),
}

TRANSITION_RULES: dict[str, Optional[dict]] = {
    "SUBMITTED": None,
    "VERIFIED": {
        "from": ("SUBMITTED",),
        "allowed_roles": ("ADMIN",),
        "requires_priority": True,
    },
    "REJECTED": {
        "from": ("SUBMITTED", "VERIFIED"),
        "allowed_roles": ("ADMIN",),
        "requires_reason": True,
    },
    "ASSIGNED": {
        "from": ("VERIFIED", "REOPENED"),
        "allowed_roles": ("ADMIN",),
        "requires_worker": True,
    },
    "IN_PROGRESS": {
        "from": ("ASSIGNED",),
        "allowed_roles": ("WORKER",),
    },
    "RESOLVED": {
        "from": ("IN_PROGRESS",),
        "allowed_roles": ("WORKER",),
        "requires_after_photo": True,
    },
    "CLOSED": {
        "from": ("RESOLVED",),
        "allowed_roles": ("CITIZEN",),
    },
    "REOPENED": {
        "from": ("RESOLVED",),
        "allowed_roles": ("CITIZEN",),
        "requires_reason": True,
    },
}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def to_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


def parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def calculate_due_at(priority: str, from_dt: Optional[datetime] = None) -> datetime:
    base = from_dt or utc_now()
    return base + timedelta(hours=SLA_HOURS[priority])


def is_overdue(status: str, due_at_iso: Optional[str], now: Optional[datetime] = None) -> bool:
    if status not in DEADLINE_TRACKED_STATUSES or not due_at_iso:
        return False
    due_dt = parse_iso(due_at_iso)
    if not due_dt:
        return False
    return due_dt < (now or utc_now())


def is_within_reopen_window(resolved_at_iso: Optional[str], now: Optional[datetime] = None) -> bool:
    resolved_dt = parse_iso(resolved_at_iso)
    if not resolved_dt:
        return False
    return ((now or utc_now()) - resolved_dt) <= timedelta(days=REOPEN_WINDOW_DAYS)


def is_transition_allowed(from_status: str, to_status: str, role: str) -> bool:
    rule = TRANSITION_RULES.get(to_status)
    if not rule:
        return False
    return role in rule["allowed_roles"] and from_status in rule["from"]


def format_relative(iso_value: Optional[str]) -> str:
    dt = parse_iso(iso_value)
    if not dt:
        return "—"
    delta = utc_now() - dt
    seconds = int(delta.total_seconds())
    future = seconds < 0
    abs_sec = abs(seconds)
    if abs_sec < 60:
        text = f"{abs_sec}s"
    elif abs_sec < 3600:
        text = f"{abs_sec // 60}m"
    elif abs_sec < 86400:
        text = f"{abs_sec // 3600}h"
    else:
        text = f"{abs_sec // 86400}d"
    return f"in {text}" if future else f"{text} ago"


def format_dt(iso_value: Optional[str]) -> str:
    dt = parse_iso(iso_value)
    if not dt:
        return "—"
    return dt.strftime("%Y-%m-%d %H:%M UTC")


def labelize(value: Optional[str]) -> str:
    if not value:
        return "—"
    return value.replace("_", " ").title()
