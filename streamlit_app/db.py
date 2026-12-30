"""SQLite database layer and realistic seed data for CivicFix Streamlit."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path
from typing import Any, Iterator, Optional

from workflow import (
    calculate_due_at,
    is_overdue,
    is_transition_allowed,
    is_within_reopen_window,
    to_iso,
    utc_now,
)

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "civicfix.db"
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt_hex.encode("utf-8"),
        120_000,
    ).hex()
    return f"pbkdf2_sha256${salt_hex}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt_hex, expected_digest = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt_hex.encode("utf-8"),
            120_000,
        ).hex()
        return hmac.compare_digest(candidate, expected_digest)
    except ValueError:
        return False


def _new_id() -> str:
    return uuid.uuid4().hex[:24]


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Create tables if missing and seed sample CivicFix data on first run."""
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                name TEXT NOT NULL,
                phone TEXT,
                role TEXT NOT NULL CHECK(role IN ('CITIZEN', 'WORKER', 'ADMIN')),
                department TEXT,
                area TEXT,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS complaints (
                id TEXT PRIMARY KEY,
                tracking_code TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                area TEXT NOT NULL,
                address TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'SUBMITTED',
                priority TEXT,
                citizen_id TEXT NOT NULL REFERENCES users(id),
                assigned_worker_id TEXT REFERENCES users(id),
                verified_at TEXT,
                due_at TEXT,
                resolved_at TEXT,
                closed_at TEXT,
                reopened_at TEXT,
                reopen_count INTEGER NOT NULL DEFAULT 0,
                rejected_reason TEXT,
                reopen_reason TEXT,
                overdue_alert_sent_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS attachments (
                id TEXT PRIMARY KEY,
                complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
                uploaded_by_id TEXT NOT NULL REFERENCES users(id),
                type TEXT NOT NULL CHECK(type IN ('BEFORE', 'AFTER')),
                file_path TEXT NOT NULL,
                original_name TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS status_history (
                id TEXT PRIMARY KEY,
                complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
                changed_by_id TEXT NOT NULL REFERENCES users(id),
                from_status TEXT,
                to_status TEXT NOT NULL,
                note TEXT,
                assigned_to_id TEXT REFERENCES users(id),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                complaint_id TEXT REFERENCES complaints(id) ON DELETE CASCADE,
                type TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            """
        )

        existing_users = conn.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
        if existing_users == 0:
            _seed_data(conn)


def _seed_data(conn: sqlite3.Connection) -> None:
    now = utc_now()

    def ago(hours: float) -> str:
        return to_iso(now - timedelta(hours=hours))

    def later(hours: float) -> str:
        return to_iso(now + timedelta(hours=hours))

    def add_user(
        email: str,
        password: str,
        name: str,
        phone: str,
        role: str,
        department: Optional[str],
        area: str,
    ) -> str:
        uid = _new_id()
        ts = to_iso(now)
        conn.execute(
            """
            INSERT INTO users (id, email, password_hash, name, phone, role, department, area, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (uid, email.lower(), hash_password(password), name, phone, role, department, area, ts, ts),
        )
        return uid

    admin_id = add_user(
        "admin@civicfix.local",
        "Admin@1234",
        "Neha Krishnan",
        "+91 98400 10001",
        "ADMIN",
        "Municipal Operations",
        "Central Zone",
    )

    w_ravi = add_user(
        "ravi.worker@civicfix.local",
        "Worker@1234",
        "Ravi Shankar",
        "+91 98400 20001",
        "WORKER",
        "Roads & Drainage",
        "Gandhipuram",
    )
    w_meena = add_user(
        "meena.worker@civicfix.local",
        "Worker@1234",
        "Meena Sundaram",
        "+91 98400 20002",
        "WORKER",
        "Water & Sanitation",
        "RS Puram",
    )
    w_arjun = add_user(
        "arjun.worker@civicfix.local",
        "Worker@1234",
        "Arjun Nair",
        "+91 98400 20003",
        "WORKER",
        "Electrical & Parks",
        "Peelamedu",
    )

    c_ananya = add_user(
        "ananya.citizen@civicfix.local",
        "Citizen@1234",
        "Ananya Rao",
        "+91 98400 30001",
        "CITIZEN",
        None,
        "Gandhipuram",
    )
    c_karthik = add_user(
        "karthik.citizen@civicfix.local",
        "Citizen@1234",
        "Karthik Vel",
        "+91 98400 30002",
        "CITIZEN",
        None,
        "RS Puram",
    )
    c_priya = add_user(
        "priya.citizen@civicfix.local",
        "Citizen@1234",
        "Priya Menon",
        "+91 98400 30003",
        "CITIZEN",
        None,
        "Peelamedu",
    )

    records = [
        {
            "tracking_code": "CF-2026-0001",
            "title": "Deep pothole near Cross Cut Road signal",
            "description": (
                "A wide pothole about 15cm deep has formed in the left lane near the bus stop, "
                "causing two-wheelers to swerve abruptly during peak traffic."
            ),
            "category": "ROADS",
            "area": "Gandhipuram",
            "address": "Cross Cut Road Junction, Ward 42",
            "latitude": 11.0168,
            "longitude": 76.9674,
            "status": "SUBMITTED",
            "priority": None,
            "citizen_id": c_ananya,
            "assigned_worker_id": None,
            "created_at": ago(6),
            "history": [
                (c_ananya, None, "SUBMITTED", "Complaint submitted by citizen.", None, ago(6)),
            ],
        },
        {
            "tracking_code": "CF-2026-0002",
            "title": "Streetlight outage along 7th Street park wall",
            "description": (
                "Four consecutive LED streetlights along the northern boundary wall have been "
                "off for three nights, leaving the footpath dark."
            ),
            "category": "ELECTRICITY",
            "area": "Peelamedu",
            "address": "7th Street, Hopes College, Ward 38",
            "latitude": 11.0283,
            "longitude": 77.0124,
            "status": "VERIFIED",
            "priority": "MEDIUM",
            "citizen_id": c_priya,
            "assigned_worker_id": None,
            "verified_at": ago(10),
            "due_at": later(62),
            "created_at": ago(18),
            "history": [
                (c_priya, None, "SUBMITTED", "Reported dark stretch near park.", None, ago(18)),
                (
                    admin_id,
                    "SUBMITTED",
                    "VERIFIED",
                    "Verified via ward supervisor inspection. Priority set to Medium (72h SLA).",
                    None,
                    ago(10),
                ),
            ],
        },
        {
            "tracking_code": "CF-2026-0003",
            "title": "Burst drinking water pipeline flooding lane",
            "description": (
                "Main supply line valve is leaking heavily since early morning, flooding the "
                "entrance of six residential buildings and wasting clean water."
            ),
            "category": "WATER",
            "area": "RS Puram",
            "address": "West Sambandam Road, Ward 24",
            "latitude": 11.0086,
            "longitude": 76.9512,
            "status": "IN_PROGRESS",
            "priority": "HIGH",
            "citizen_id": c_karthik,
            "assigned_worker_id": w_meena,
            "verified_at": ago(30),
            "due_at": ago(6),
            "overdue_alert_sent_at": ago(5),
            "created_at": ago(34),
            "history": [
                (c_karthik, None, "SUBMITTED", "Water gushing out of underground joint.", None, ago(34)),
                (admin_id, "SUBMITTED", "VERIFIED", "Urgent water loss verified. High priority (24h SLA).", None, ago(30)),
                (admin_id, "VERIFIED", "ASSIGNED", "Assigned to Water & Sanitation team.", w_meena, ago(28)),
                (w_meena, "ASSIGNED", "IN_PROGRESS", "Shutoff valve isolated; crew replacing damaged coupling.", None, ago(16)),
            ],
        },
        {
            "tracking_code": "CF-2026-0004",
            "title": "Overflowing stormwater drain after rain",
            "description": (
                "Silt and plastic debris have completely blocked the roadside grate, "
                "causing foul water stagnation near the school gate."
            ),
            "category": "DRAINAGE",
            "area": "Gandhipuram",
            "address": "Dr. Nanjappa Road, Ward 42",
            "latitude": 11.0132,
            "longitude": 76.9698,
            "status": "ASSIGNED",
            "priority": "HIGH",
            "citizen_id": c_ananya,
            "assigned_worker_id": w_ravi,
            "verified_at": ago(12),
            "due_at": later(12),
            "created_at": ago(15),
            "history": [
                (c_ananya, None, "SUBMITTED", "Drain blocked right beside primary school entry.", None, ago(15)),
                (admin_id, "SUBMITTED", "VERIFIED", "Confirmed blockage; marked High priority.", None, ago(12)),
                (admin_id, "VERIFIED", "ASSIGNED", "Dispatched desilting unit.", w_ravi, ago(11)),
            ],
        },
        {
            "tracking_code": "CF-2026-0005",
            "title": "Uncollected garbage dump beside market shed",
            "description": (
                "Waste bins have not been cleared for four days, creating severe odor "
                "and stray animal hazards around the vegetable stalls."
            ),
            "category": "SANITATION",
            "area": "RS Puram",
            "address": "DB Road Market Lane, Ward 25",
            "latitude": 11.0061,
            "longitude": 76.9539,
            "status": "RESOLVED",
            "priority": "MEDIUM",
            "citizen_id": c_karthik,
            "assigned_worker_id": w_meena,
            "verified_at": ago(60),
            "due_at": later(12),
            "resolved_at": ago(18),
            "created_at": ago(66),
            "history": [
                (c_karthik, None, "SUBMITTED", "Overflowing bins near market shed.", None, ago(66)),
                (admin_id, "SUBMITTED", "VERIFIED", "Verified with sanitation inspector.", None, ago(60)),
                (admin_id, "VERIFIED", "ASSIGNED", "Assigned to Meena Sundaram.", w_meena, ago(58)),
                (w_meena, "ASSIGNED", "IN_PROGRESS", "Compactor vehicle arrived on site.", None, ago(22)),
                (w_meena, "IN_PROGRESS", "RESOLVED", "All waste cleared and area disinfected.", None, ago(18)),
            ],
        },
        {
            "tracking_code": "CF-2026-0006",
            "title": "Broken swing and loose bolt in children park",
            "description": (
                "One of the swings in the toddler play area has a snapped chain link "
                "and sharp exposed metal edge."
            ),
            "category": "PARKS",
            "area": "Peelamedu",
            "address": "Bharathi Park, Ward 39",
            "latitude": 11.0241,
            "longitude": 77.0018,
            "status": "CLOSED",
            "priority": "LOW",
            "citizen_id": c_priya,
            "assigned_worker_id": w_arjun,
            "verified_at": ago(240),
            "due_at": ago(72),
            "resolved_at": ago(120),
            "closed_at": ago(96),
            "created_at": ago(264),
            "history": [
                (c_priya, None, "SUBMITTED", "Unsafe swing chain in toddler zone.", None, ago(264)),
                (admin_id, "SUBMITTED", "VERIFIED", "Verified. Low priority (7d SLA).", None, ago(240)),
                (admin_id, "VERIFIED", "ASSIGNED", "Assigned to Arjun Nair.", w_arjun, ago(216)),
                (w_arjun, "ASSIGNED", "IN_PROGRESS", "Replacement chain and safety bolts installing.", None, ago(144)),
                (w_arjun, "IN_PROGRESS", "RESOLVED", "Swing repaired and load-tested.", None, ago(120)),
                (c_priya, "RESOLVED", "CLOSED", "Confirmed fixed safely.", None, ago(96)),
            ],
        },
        {
            "tracking_code": "CF-2026-0007",
            "title": "Exposed live cable near community hall gate",
            "description": (
                "Junction box cover is missing and damaged insulation is visible "
                "right next to the public notice board."
            ),
            "category": "PUBLIC_SAFETY",
            "area": "Gandhipuram",
            "address": "100 Feet Road Service Lane, Ward 41",
            "latitude": 11.0189,
            "longitude": 76.9619,
            "status": "REOPENED",
            "priority": "HIGH",
            "citizen_id": c_ananya,
            "assigned_worker_id": w_arjun,
            "verified_at": ago(80),
            "reopened_at": ago(8),
            "reopen_count": 1,
            "reopen_reason": "Temporary tape peeled off after rain; metal cover still missing.",
            "due_at": later(16),
            "created_at": ago(84),
            "history": [
                (c_ananya, None, "SUBMITTED", "Exposed wire hazard.", None, ago(84)),
                (admin_id, "SUBMITTED", "VERIFIED", "Critical safety issue verified.", None, ago(80)),
                (admin_id, "VERIFIED", "ASSIGNED", "Assigned to electrical team.", w_arjun, ago(78)),
                (w_arjun, "ASSIGNED", "IN_PROGRESS", "Inspected junction box.", None, ago(62)),
                (w_arjun, "IN_PROGRESS", "RESOLVED", "Taped wiring temporarily pending lid supply.", None, ago(50)),
                (
                    c_ananya,
                    "RESOLVED",
                    "REOPENED",
                    "Temporary tape peeled off after rain; metal cover still missing.",
                    None,
                    ago(8),
                ),
            ],
        },
        {
            "tracking_code": "CF-2026-0008",
            "title": "Private banner request on residential pole",
            "description": "Requesting municipal permission to hang a private coaching advertisement banner.",
            "category": "OTHER",
            "area": "Saibaba Colony",
            "address": "NSR Road, Ward 19",
            "latitude": 11.0235,
            "longitude": 76.9426,
            "status": "REJECTED",
            "priority": None,
            "citizen_id": c_karthik,
            "assigned_worker_id": None,
            "rejected_reason": "Out of scope for civic issue resolution. Contact the Revenue & Signage desk.",
            "created_at": ago(96),
            "history": [
                (c_karthik, None, "SUBMITTED", "Submitted inquiry.", None, ago(96)),
                (
                    admin_id,
                    "SUBMITTED",
                    "REJECTED",
                    "Out of scope for civic issue resolution. Contact the Revenue & Signage desk.",
                    None,
                    ago(90),
                ),
            ],
        },
    ]

    for rec in records:
        cid = _new_id()
        conn.execute(
            """
            INSERT INTO complaints (
                id, tracking_code, title, description, category, area, address,
                latitude, longitude, status, priority, citizen_id, assigned_worker_id,
                verified_at, due_at, resolved_at, closed_at, reopened_at, reopen_count,
                rejected_reason, reopen_reason, overdue_alert_sent_at, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cid,
                rec["tracking_code"],
                rec["title"],
                rec["description"],
                rec["category"],
                rec["area"],
                rec["address"],
                rec["latitude"],
                rec["longitude"],
                rec["status"],
                rec["priority"],
                rec["citizen_id"],
                rec["assigned_worker_id"],
                rec.get("verified_at"),
                rec.get("due_at"),
                rec.get("resolved_at"),
                rec.get("closed_at"),
                rec.get("reopened_at"),
                rec.get("reopen_count", 0),
                rec.get("rejected_reason"),
                rec.get("reopen_reason"),
                rec.get("overdue_alert_sent_at"),
                rec["created_at"],
                rec["history"][-1][5],
            ),
        )
        for changed_by, from_st, to_st, note, assigned_to, ts in rec["history"]:
            conn.execute(
                """
                INSERT INTO status_history (id, complaint_id, changed_by_id, from_status, to_status, note, assigned_to_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (_new_id(), cid, changed_by, from_st, to_st, note, assigned_to, ts),
            )

        if rec["tracking_code"] == "CF-2026-0003":
            _insert_notification(
                conn,
                admin_id,
                cid,
                "OVERDUE",
                "Overdue Complaint: CF-2026-0003",
                "Burst drinking water pipeline flooding lane has passed its 24h SLA deadline.",
                ago(5),
            )
        elif rec["tracking_code"] == "CF-2026-0004":
            _insert_notification(
                conn,
                w_ravi,
                cid,
                "ASSIGNMENT",
                "New Task Assigned: CF-2026-0004",
                "You have been assigned: Overflowing stormwater drain after rain (High priority).",
                ago(11),
            )
        elif rec["tracking_code"] == "CF-2026-0005":
            _insert_notification(
                conn,
                c_karthik,
                cid,
                "STATUS_CHANGE",
                "Issue Resolved: CF-2026-0005",
                "Your complaint has been marked resolved. Please confirm closure or reopen within 7 days.",
                ago(18),
            )


def _insert_notification(
    conn: sqlite3.Connection,
    user_id: str,
    complaint_id: Optional[str],
    notif_type: str,
    title: str,
    message: str,
    created_at: Optional[str] = None,
) -> None:
    conn.execute(
        """
        INSERT INTO notifications (id, user_id, complaint_id, type, title, message, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (_new_id(), user_id, complaint_id, notif_type, title, message, created_at or to_iso(utc_now())),
    )


def _row_to_dict(row: Optional[sqlite3.Row]) -> Optional[dict[str, Any]]:
    return dict(row) if row is not None else None


# ── Auth & Users ──────────────────────────────────────────────────────────────

def authenticate_user(email: str, password: str) -> tuple[Optional[dict[str, Any]], Optional[str]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE lower(email) = ?",
            (email.strip().lower(),),
        ).fetchone()
    if not row:
        return None, "No account found with that email."
    user = dict(row)
    if not user["is_active"]:
        return None, "This account has been deactivated. Contact an administrator."
    if not verify_password(password, user["password_hash"]):
        return None, "Incorrect password."
    user.pop("password_hash", None)
    return user, None


def get_user_by_id(user_id: str) -> Optional[dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, email, name, phone, role, department, area, is_active, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    return _row_to_dict(row)


def register_citizen(
    name: str,
    email: str,
    password: str,
    phone: str = "",
    area: str = "",
) -> tuple[Optional[dict[str, Any]], Optional[str]]:
    email_clean = email.strip().lower()
    if len(name.strip()) < 2:
        return None, "Name must be at least 2 characters."
    if "@" not in email_clean:
        return None, "Please enter a valid email address."
    if len(password) < 6:
        return None, "Password must be at least 6 characters."

    with get_conn() as conn:
        exists = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email_clean,)).fetchone()
        if exists:
            return None, "An account with this email already exists."
        uid = _new_id()
        ts = to_iso(utc_now())
        conn.execute(
            """
            INSERT INTO users (id, email, password_hash, name, phone, role, department, area, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'CITIZEN', NULL, ?, 1, ?, ?)
            """,
            (uid, email_clean, hash_password(password), name.strip(), phone.strip() or None, area.strip() or None, ts, ts),
        )
    return get_user_by_id(uid), None


def create_worker(
    name: str,
    email: str,
    password: str,
    department: str,
    area: str,
    phone: str = "",
) -> tuple[Optional[dict[str, Any]], Optional[str]]:
    email_clean = email.strip().lower()
    if len(name.strip()) < 2:
        return None, "Name must be at least 2 characters."
    if "@" not in email_clean:
        return None, "Please enter a valid email address."
    if len(password) < 6:
        return None, "Password must be at least 6 characters."

    with get_conn() as conn:
        exists = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email_clean,)).fetchone()
        if exists:
            return None, "Email is already registered."
        uid = _new_id()
        ts = to_iso(utc_now())
        conn.execute(
            """
            INSERT INTO users (id, email, password_hash, name, phone, role, department, area, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'WORKER', ?, ?, 1, ?, ?)
            """,
            (
                uid,
                email_clean,
                hash_password(password),
                name.strip(),
                phone.strip() or None,
                department.strip(),
                area.strip(),
                ts,
                ts,
            ),
        )
    return get_user_by_id(uid), None


def list_workers(active_only: bool = False) -> list[dict[str, Any]]:
    query = """
        SELECT
            u.id, u.email, u.name, u.phone, u.department, u.area, u.is_active, u.created_at,
            SUM(CASE WHEN c.status IN ('ASSIGNED', 'IN_PROGRESS', 'REOPENED') THEN 1 ELSE 0 END) AS active_tasks,
            SUM(CASE WHEN c.status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS completed_tasks
        FROM users u
        LEFT JOIN complaints c ON c.assigned_worker_id = u.id
        WHERE u.role = 'WORKER'
    """
    if active_only:
        query += " AND u.is_active = 1"
    query += " GROUP BY u.id ORDER BY u.name ASC"
    with get_conn() as conn:
        rows = conn.execute(query).fetchall()
    return [dict(r) for r in rows]


def toggle_worker_active(worker_id: str, is_active: bool) -> None:
    with get_conn() as conn:
        conn.execute(
            "UPDATE users SET is_active = ?, updated_at = ? WHERE id = ? AND role = 'WORKER'",
            (1 if is_active else 0, to_iso(utc_now()), worker_id),
        )


# ── Complaints ────────────────────────────────────────────────────────────────

def _generate_tracking_code(conn: sqlite3.Connection) -> str:
    year = utc_now().year
    prefix = f"CF-{year}-"
    row = conn.execute(
        "SELECT tracking_code FROM complaints WHERE tracking_code LIKE ? ORDER BY tracking_code DESC LIMIT 1",
        (f"{prefix}%",),
    ).fetchone()
    next_num = 1
    if row:
        try:
            next_num = int(row["tracking_code"][len(prefix) :]) + 1
        except ValueError:
            next_num = 1
    return f"{prefix}{next_num:04d}"


def _save_upload(uploaded_file: Any, complaint_id: str, user_id: str, att_type: str, conn: sqlite3.Connection) -> dict[str, Any]:
    raw = uploaded_file.getvalue()
    suffix = Path(uploaded_file.name).suffix.lower() or ".png"
    safe_name = f"{complaint_id}_{att_type.lower()}_{uuid.uuid4().hex[:8]}{suffix}"
    dest = UPLOAD_DIR / safe_name
    dest.write_bytes(raw)
    att_id = _new_id()
    ts = to_iso(utc_now())
    mime = getattr(uploaded_file, "type", None) or "image/png"
    conn.execute(
        """
        INSERT INTO attachments (id, complaint_id, uploaded_by_id, type, file_path, original_name, mime_type, size_bytes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (att_id, complaint_id, user_id, att_type, str(safe_name), uploaded_file.name, mime, len(raw), ts),
    )
    return {"id": att_id, "file_path": safe_name, "original_name": uploaded_file.name}


def create_complaint(
    citizen_id: str,
    title: str,
    description: str,
    category: str,
    area: str,
    address: str,
    latitude: float,
    longitude: float,
    before_photo: Any = None,
) -> tuple[Optional[dict[str, Any]], Optional[str]]:
    if len(title.strip()) < 5:
        return None, "Title must be at least 5 characters."
    if len(description.strip()) < 10:
        return None, "Please provide a clearer description (at least 10 characters)."
    if not address.strip():
        return None, "Address or landmark is required."

    now_iso = to_iso(utc_now())
    with get_conn() as conn:
        cid = _new_id()
        code = _generate_tracking_code(conn)
        conn.execute(
            """
            INSERT INTO complaints (
                id, tracking_code, title, description, category, area, address,
                latitude, longitude, status, citizen_id, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', ?, ?, ?)
            """,
            (
                cid,
                code,
                title.strip(),
                description.strip(),
                category,
                area.strip(),
                address.strip(),
                float(latitude),
                float(longitude),
                citizen_id,
                now_iso,
                now_iso,
            ),
        )
        conn.execute(
            """
            INSERT INTO status_history (id, complaint_id, changed_by_id, from_status, to_status, note, created_at)
            VALUES (?, ?, ?, NULL, 'SUBMITTED', 'Complaint submitted by citizen.', ?)
            """,
            (_new_id(), cid, citizen_id, now_iso),
        )
        if before_photo is not None:
            _save_upload(before_photo, cid, citizen_id, "BEFORE", conn)

        admins = conn.execute("SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1").fetchall()
        for admin in admins:
            _insert_notification(
                conn,
                admin["id"],
                cid,
                "SYSTEM",
                f"New Complaint: {code}",
                f"{title.strip()} ({area.strip()}) is awaiting verification.",
                now_iso,
            )

    return get_complaint_by_id(cid), None


def list_complaints(
    role: str,
    user_id: str,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    category: Optional[str] = None,
    area: Optional[str] = None,
    search: Optional[str] = None,
) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []

    if role == "CITIZEN":
        clauses.append("c.citizen_id = ?")
        params.append(user_id)
    elif role == "WORKER":
        clauses.append("c.assigned_worker_id = ?")
        params.append(user_id)

    if status and status != "ALL":
        clauses.append("c.status = ?")
        params.append(status)
    if priority and priority != "ALL":
        clauses.append("c.priority = ?")
        params.append(priority)
    if category and category != "ALL":
        clauses.append("c.category = ?")
        params.append(category)
    if area and area != "ALL":
        clauses.append("c.area = ?")
        params.append(area)
    if search and search.strip():
        like = f"%{search.strip().lower()}%"
        clauses.append("(lower(c.tracking_code) LIKE ? OR lower(c.title) LIKE ? OR lower(c.address) LIKE ?)")
        params.extend([like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"""
        SELECT
            c.*,
            cu.name AS citizen_name,
            cu.email AS citizen_email,
            wu.name AS worker_name,
            wu.department AS worker_department
        FROM complaints c
        JOIN users cu ON cu.id = c.citizen_id
        LEFT JOIN users wu ON wu.id = c.assigned_worker_id
        {where_sql}
        ORDER BY c.created_at DESC
    """
    with get_conn() as conn:
        rows = conn.execute(sql, params).fetchall()
    result = []
    now = utc_now()
    for r in rows:
        item = dict(r)
        item["is_overdue"] = is_overdue(item["status"], item.get("due_at"), now)
        result.append(item)
    return result


def get_complaint_by_id(complaint_id: str) -> Optional[dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT
                c.*,
                cu.name AS citizen_name,
                cu.email AS citizen_email,
                wu.name AS worker_name,
                wu.department AS worker_department
            FROM complaints c
            JOIN users cu ON cu.id = c.citizen_id
            LEFT JOIN users wu ON wu.id = c.assigned_worker_id
            WHERE c.id = ?
            """,
            (complaint_id,),
        ).fetchone()
        if not row:
            return None
        item = dict(row)
        item["is_overdue"] = is_overdue(item["status"], item.get("due_at"))
        item["attachments"] = [
            dict(a)
            for a in conn.execute(
                """
                SELECT a.*, u.name AS uploaded_by_name
                FROM attachments a
                JOIN users u ON u.id = a.uploaded_by_id
                WHERE a.complaint_id = ?
                ORDER BY a.created_at ASC
                """,
                (complaint_id,),
            ).fetchall()
        ]
        item["history"] = [
            dict(h)
            for h in conn.execute(
                """
                SELECT h.*, u.name AS changed_by_name, u.role AS changed_by_role, w.name AS assigned_to_name
                FROM status_history h
                JOIN users u ON u.id = h.changed_by_id
                LEFT JOIN users w ON w.id = h.assigned_to_id
                WHERE h.complaint_id = ?
                ORDER BY h.created_at ASC
                """,
                (complaint_id,),
            ).fetchall()
        ]
    return item


def transition_complaint(
    complaint_id: str,
    actor: dict[str, Any],
    to_status: str,
    note: str = "",
    priority: Optional[str] = None,
    worker_id: Optional[str] = None,
    after_photo: Any = None,
) -> tuple[bool, Optional[str]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
        if not row:
            return False, "Complaint not found."
        c = dict(row)
        role = actor["role"]

        if role == "CITIZEN" and c["citizen_id"] != actor["id"]:
            return False, "You can only update your own complaints."
        if role == "WORKER" and c["assigned_worker_id"] != actor["id"]:
            return False, "You can only update complaints assigned to you."

        if not is_transition_allowed(c["status"], to_status, role):
            return False, f"Cannot transition from {c['status']} to {to_status} as {role}."

        now = utc_now()
        now_iso = to_iso(now)
        updates: dict[str, Any] = {"status": to_status, "updated_at": now_iso}
        history_note = note.strip()
        assigned_to_for_history: Optional[str] = None

        if to_status == "VERIFIED":
            if priority not in ("LOW", "MEDIUM", "HIGH"):
                return False, "Please select a valid priority."
            due_iso = to_iso(calculate_due_at(priority, now))
            updates["priority"] = priority
            updates["verified_at"] = now_iso
            updates["due_at"] = due_iso
            if not history_note:
                history_note = f"Verified with {priority} priority."
            _insert_notification(
                conn,
                c["citizen_id"],
                complaint_id,
                "STATUS_CHANGE",
                f"Verified: {c['tracking_code']}",
                f"Your complaint was verified with {priority} priority.",
                now_iso,
            )

        elif to_status == "REJECTED":
            if len(history_note) < 5:
                return False, "Please provide a rejection reason (at least 5 characters)."
            updates["rejected_reason"] = history_note
            _insert_notification(
                conn,
                c["citizen_id"],
                complaint_id,
                "STATUS_CHANGE",
                f"Rejected: {c['tracking_code']}",
                f"Reason: {history_note}",
                now_iso,
            )

        elif to_status == "ASSIGNED":
            if not worker_id:
                return False, "Please select a worker to assign."
            worker = conn.execute(
                "SELECT id, name FROM users WHERE id = ? AND role = 'WORKER' AND is_active = 1",
                (worker_id,),
            ).fetchone()
            if not worker:
                return False, "Selected worker is unavailable."
            updates["assigned_worker_id"] = worker_id
            assigned_to_for_history = worker_id
            if not history_note:
                history_note = f"Assigned to {worker['name']}."
            _insert_notification(
                conn,
                worker_id,
                complaint_id,
                "ASSIGNMENT",
                f"New Task Assigned: {c['tracking_code']}",
                f"You have been assigned: {c['title']}.",
                now_iso,
            )
            _insert_notification(
                conn,
                c["citizen_id"],
                complaint_id,
                "STATUS_CHANGE",
                f"Worker Assigned: {c['tracking_code']}",
                f"{worker['name']} has been assigned to resolve your issue.",
                now_iso,
            )

        elif to_status == "IN_PROGRESS":
            if not history_note:
                history_note = "Work started on site."
            _insert_notification(
                conn,
                c["citizen_id"],
                complaint_id,
                "STATUS_CHANGE",
                f"Work Started: {c['tracking_code']}",
                "Field worker has started working on your issue.",
                now_iso,
            )

        elif to_status == "RESOLVED":
            existing_after = conn.execute(
                "SELECT COUNT(*) AS cnt FROM attachments WHERE complaint_id = ? AND type = 'AFTER'",
                (complaint_id,),
            ).fetchone()["cnt"]
            if after_photo is None and existing_after == 0:
                return False, "Please upload an AFTER photo as proof of completion."
            if after_photo is not None:
                _save_upload(after_photo, complaint_id, actor["id"], "AFTER", conn)
            updates["resolved_at"] = now_iso
            if not history_note:
                history_note = "Issue resolved with photo proof."
            _insert_notification(
                conn,
                c["citizen_id"],
                complaint_id,
                "STATUS_CHANGE",
                f"Issue Resolved: {c['tracking_code']}",
                "Marked resolved. Please confirm closure or reopen within 7 days.",
                now_iso,
            )

        elif to_status == "CLOSED":
            updates["closed_at"] = now_iso
            if not history_note:
                history_note = "Confirmed closed by citizen."

        elif to_status == "REOPENED":
            if not is_within_reopen_window(c.get("resolved_at"), now):
                return False, "The 7-day reopen window for this complaint has expired."
            if len(history_note) < 5:
                return False, "Please provide a reason for reopening (at least 5 characters)."
            updates["reopened_at"] = now_iso
            updates["reopen_reason"] = history_note
            updates["reopen_count"] = int(c.get("reopen_count") or 0) + 1
            admins = conn.execute("SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1").fetchall()
            for admin in admins:
                _insert_notification(
                    conn,
                    admin["id"],
                    complaint_id,
                    "STATUS_CHANGE",
                    f"Reopened: {c['tracking_code']}",
                    f"Citizen reopened complaint: {history_note}",
                    now_iso,
                )

        set_sql = ", ".join(f"{k} = ?" for k in updates.keys())
        conn.execute(f"UPDATE complaints SET {set_sql} WHERE id = ?", (*updates.values(), complaint_id))
        conn.execute(
            """
            INSERT INTO status_history (id, complaint_id, changed_by_id, from_status, to_status, note, assigned_to_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (_new_id(), complaint_id, actor["id"], c["status"], to_status, history_note, assigned_to_for_history, now_iso),
        )
    return True, None


def trigger_overdue_alerts() -> int:
    """Create OVERDUE notifications for any overdue complaint not yet alerted."""
    created = 0
    now = utc_now()
    now_iso = to_iso(now)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT * FROM complaints
            WHERE status IN ('VERIFIED', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED')
              AND due_at IS NOT NULL
              AND overdue_alert_sent_at IS NULL
            """
        ).fetchall()
        admins = conn.execute("SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1").fetchall()
        for r in rows:
            c = dict(r)
            if not is_overdue(c["status"], c.get("due_at"), now):
                continue
            for admin in admins:
                _insert_notification(
                    conn,
                    admin["id"],
                    c["id"],
                    "OVERDUE",
                    f"Overdue Complaint: {c['tracking_code']}",
                    f"{c['title']} has passed its SLA deadline.",
                    now_iso,
                )
            if c.get("assigned_worker_id"):
                _insert_notification(
                    conn,
                    c["assigned_worker_id"],
                    c["id"],
                    "OVERDUE",
                    f"Overdue Task: {c['tracking_code']}",
                    f"{c['title']} has passed its SLA deadline.",
                    now_iso,
                )
            conn.execute("UPDATE complaints SET overdue_alert_sent_at = ? WHERE id = ?", (now_iso, c["id"]))
            created += 1
    return created


# ── Notifications ─────────────────────────────────────────────────────────────

def list_notifications(user_id: str) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT n.*, c.tracking_code
            FROM notifications n
            LEFT JOIN complaints c ON c.id = n.complaint_id
            WHERE n.user_id = ?
            ORDER BY n.created_at DESC
            LIMIT 100
            """,
            (user_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def unread_notification_count(user_id: str) -> int:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0",
            (user_id,),
        ).fetchone()
    return int(row["cnt"])


def mark_notification_read(notif_id: str, user_id: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
            (notif_id, user_id),
        )


def mark_all_notifications_read(user_id: str) -> None:
    with get_conn() as conn:
        conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user_id,))
