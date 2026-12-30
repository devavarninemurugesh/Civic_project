"""CivicFix — Civic Complaint Management Platform (Streamlit Edition)."""

from __future__ import annotations

from typing import Any

import pandas as pd
import plotly.express as px
import pydeck as pdk
import streamlit as st

import db
from workflow import (
    AREA_COORDS,
    CATEGORIES,
    OPEN_STATUSES,
    PRIORITIES,
    PRIORITY_COLORS,
    SLA_HOURS,
    STATUS_COLORS,
    STATUS_RGB,
    STATUSES,
    format_dt,
    format_relative,
    is_within_reopen_window,
    labelize,
)

st.set_page_config(
    page_title="CivicFix — Civic Issue Tracker",
    page_icon="🏙️",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ── Custom styling ────────────────────────────────────────────────────────────
st.markdown(
    """
    <style>
    .block-container { padding-top: 1.5rem; padding-bottom: 2.5rem; }
    .cf-brand {
        display: flex; align-items: center; gap: 0.6rem;
        padding: 0.25rem 0 0.75rem 0;
    }
    .cf-brand-title { font-size: 1.35rem; font-weight: 800; color: #0F172A; line-height: 1.1; }
    .cf-brand-sub { font-size: 0.75rem; color: #64748B; }
    .cf-hero {
        background: linear-gradient(135deg, #0F766E 0%, #115E59 55%, #134E4A 100%);
        color: #FFFFFF; padding: 1.6rem 1.8rem; border-radius: 14px;
        margin-bottom: 1.25rem;
    }
    .cf-hero h1 { color: #FFFFFF; margin: 0 0 0.35rem 0; font-size: 1.9rem; }
    .cf-hero p { color: #CCFBF1; margin: 0; font-size: 0.98rem; }
    .cf-card {
        background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px;
        padding: 1rem 1.1rem; margin-bottom: 0.75rem;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .cf-badge {
        display: inline-block; padding: 0.18rem 0.55rem; border-radius: 999px;
        font-size: 0.72rem; font-weight: 700; color: #FFFFFF; letter-spacing: 0.02em;
        margin-right: 0.35rem;
    }
    .cf-overdue {
        display: inline-block; padding: 0.18rem 0.55rem; border-radius: 999px;
        font-size: 0.72rem; font-weight: 700; background: #FEE2E2; color: #B91C1C;
        border: 1px solid #FCA5A5;
    }
    .cf-timeline-item {
        border-left: 3px solid #0F766E; padding: 0.35rem 0 0.5rem 0.85rem;
        margin-bottom: 0.6rem; background: #F8FAFC; border-radius: 0 8px 8px 0;
    }
    </style>
    """,
    unsafe_allow_html=True,
)


def badge_html(text: str, color: str) -> str:
    return f'<span class="cf-badge" style="background:{color};">{text}</span>'


def status_badge(status: str) -> str:
    return badge_html(labelize(status), STATUS_COLORS.get(status, "#64748B"))


def priority_badge(priority: str | None) -> str:
    if not priority:
        return badge_html("Unassigned", "#94A3B8")
    return badge_html(f"{priority} SLA", PRIORITY_COLORS.get(priority, "#64748B"))


# ── Database bootstrap ────────────────────────────────────────────────────────
db.init_db()


# ── Session state helpers ─────────────────────────────────────────────────────
if "user_id" not in st.session_state:
    st.session_state.user_id = None
if "selected_complaint_id" not in st.session_state:
    st.session_state.selected_complaint_id = None


def current_user() -> dict[str, Any] | None:
    if not st.session_state.user_id:
        return None
    user = db.get_user_by_id(st.session_state.user_id)
    if not user or not user["is_active"]:
        st.session_state.user_id = None
        return None
    return user


def sign_in_user(user: dict[str, Any]) -> None:
    st.session_state.user_id = user["id"]
    st.session_state.selected_complaint_id = None
    st.rerun()


def sign_out() -> None:
    st.session_state.user_id = None
    st.session_state.selected_complaint_id = None
    st.rerun()


# ── Reusable UI components ────────────────────────────────────────────────────

def render_map(complaints: list[dict[str, Any]], height: int = 440) -> None:
    if not complaints:
        st.info("No complaints match the current filter to plot on the map.")
        return
    rows = []
    for c in complaints:
        rows.append(
            {
                "tracking_code": c["tracking_code"],
                "title": c["title"],
                "category": labelize(c["category"]),
                "status": labelize(c["status"]),
                "priority": c.get("priority") or "Not set",
                "area": c["area"],
                "lat": float(c["latitude"]),
                "lon": float(c["longitude"]),
                "color": STATUS_RGB.get(c["status"], [100, 116, 139, 210]),
                "overdue": "YES" if c.get("is_overdue") else "No",
            }
        )
    df = pd.DataFrame(rows)
    center_lat = float(df["lat"].mean())
    center_lon = float(df["lon"].mean())

    layer = pdk.Layer(
        "ScatterplotLayer",
        data=df,
        get_position="[lon, lat]",
        get_fill_color="color",
        get_line_color=[255, 255, 255, 240],
        line_width_min_pixels=1.5,
        get_radius=180,
        radius_min_pixels=8,
        radius_max_pixels=20,
        pickable=True,
    )
    view = pdk.ViewState(latitude=center_lat, longitude=center_lon, zoom=12, pitch=0)
    deck = pdk.Deck(
        layers=[layer],
        initial_view_state=view,
        map_style="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
        tooltip={
            "html": (
                "<b>{tracking_code}</b> — {title}<br/>"
                "Status: {status} | Priority: {priority}<br/>"
                "Category: {category} | Area: {area}<br/>"
                "Overdue: {overdue}"
            ),
            "style": {"backgroundColor": "#0F172A", "color": "#FFFFFF", "fontSize": "12px"},
        },
    )
    st.pydeck_chart(deck, height=height, width="stretch")


def render_complaint_table(complaints: list[dict[str, Any]], key_prefix: str) -> None:
    if not complaints:
        st.info("No complaints found.")
        return

    df = pd.DataFrame(
        [
            {
                "Code": c["tracking_code"],
                "Title": c["title"],
                "Category": labelize(c["category"]),
                "Area": c["area"],
                "Status": labelize(c["status"]),
                "Priority": c.get("priority") or "—",
                "Worker": c.get("worker_name") or "Unassigned",
                "Overdue": "OVERDUE" if c.get("is_overdue") else "On track",
                "Reported": format_relative(c["created_at"]),
            }
            for c in complaints
        ]
    )
    st.dataframe(df, hide_index=True, width="stretch")

    options = {f"{c['tracking_code']} — {c['title']} ({labelize(c['status'])})": c["id"] for c in complaints}
    chosen_label = st.selectbox(
        "Inspect / act on a complaint",
        options=list(options.keys()),
        key=f"{key_prefix}_picker",
    )
    if st.button("Open Complaint Details", key=f"{key_prefix}_open_btn", type="primary"):
        st.session_state.selected_complaint_id = options[chosen_label]
        st.rerun()


def render_complaint_detail(user: dict[str, Any], complaint_id: str) -> None:
    c = db.get_complaint_by_id(complaint_id)
    if not c:
        st.warning("Complaint could not be found.")
        st.session_state.selected_complaint_id = None
        return

    role = user["role"]
    if role == "CITIZEN" and c["citizen_id"] != user["id"]:
        st.error("You do not have permission to view this complaint.")
        return
    if role == "WORKER" and c["assigned_worker_id"] != user["id"]:
        st.error("You do not have permission to view this complaint.")
        return

    if st.button("← Back to list"):
        st.session_state.selected_complaint_id = None
        st.rerun()

    overdue_html = '<span class="cf-overdue">OVERDUE</span>' if c.get("is_overdue") else ""
    st.markdown(
        f"""
        <div class="cf-card">
            <div style="margin-bottom:0.45rem;">
                <strong style="font-size:1.1rem; color:#0F172A;">{c['tracking_code']}</strong>
                &nbsp; {status_badge(c['status'])} {priority_badge(c.get('priority'))} {overdue_html}
            </div>
            <h3 style="margin:0.15rem 0 0.5rem 0;">{c['title']}</h3>
            <p style="color:#334155; margin-bottom:0.65rem;">{c['description']}</p>
            <div style="font-size:0.86rem; color:#475569;">
                <b>Category:</b> {labelize(c['category'])} &nbsp;•&nbsp;
                <b>Area:</b> {c['area']} &nbsp;•&nbsp;
                <b>Address:</b> {c['address']} &nbsp;•&nbsp;
                <b>Reporter:</b> {c['citizen_name']}<br/>
                <b>Assigned Worker:</b> {c.get('worker_name') or 'Unassigned'} &nbsp;•&nbsp;
                <b>Created:</b> {format_dt(c['created_at'])} ({format_relative(c['created_at'])}) &nbsp;•&nbsp;
                <b>SLA Due:</b> {format_dt(c.get('due_at'))} ({format_relative(c.get('due_at'))})
            </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    if c.get("rejected_reason"):
        st.error(f"**Rejection Reason:** {c['rejected_reason']}")
    if c.get("reopen_reason"):
        st.warning(f"**Reopen Reason (count {c.get('reopen_count', 0)}):** {c['reopen_reason']}")

    left, right = st.columns([1.25, 1])

    with left:
        st.subheader("Actions")
        status = c["status"]
        acted = False

        if role == "ADMIN":
            if status == "SUBMITTED":
                with st.form(f"verify_form_{c['id']}"):
                    st.write("**Verify & Set SLA Priority**")
                    prio = st.selectbox(
                        "Priority (sets SLA deadline)",
                        options=list(PRIORITIES),
                        format_func=lambda p: f"{p} ({SLA_HOURS[p]}h SLA)",
                    )
                    note = st.text_input("Verification note (optional)")
                    if st.form_submit_button("Verify Complaint", type="primary"):
                        ok, err = db.transition_complaint(c["id"], user, "VERIFIED", note=note, priority=prio)
                        if ok:
                            st.success("Complaint verified.")
                            st.rerun()
                        st.error(err)
                acted = True

            if status in ("SUBMITTED", "VERIFIED"):
                with st.form(f"reject_form_{c['id']}"):
                    st.write("**Reject Complaint**")
                    reason = st.text_area("Rejection reason (required)")
                    if st.form_submit_button("Reject Complaint"):
                        ok, err = db.transition_complaint(c["id"], user, "REJECTED", note=reason)
                        if ok:
                            st.success("Complaint rejected.")
                            st.rerun()
                        st.error(err)
                acted = True

            if status in ("VERIFIED", "REOPENED"):
                workers = db.list_workers(active_only=True)
                with st.form(f"assign_form_{c['id']}"):
                    st.write("**Assign Field Worker**")
                    if not workers:
                        st.warning("No active workers available. Add a worker in the Workers tab.")
                        st.form_submit_button("Assign Worker", disabled=True)
                    else:
                        w_map = {
                            f"{w['name']} — {w['department']} ({w['area']}, {int(w['active_tasks'] or 0)} active)": w["id"]
                            for w in workers
                        }
                        selected = st.selectbox("Worker", options=list(w_map.keys()))
                        note = st.text_input("Assignment note (optional)")
                        if st.form_submit_button("Assign Worker", type="primary"):
                            ok, err = db.transition_complaint(
                                c["id"], user, "ASSIGNED", note=note, worker_id=w_map[selected]
                            )
                            if ok:
                                st.success("Worker assigned.")
                                st.rerun()
                            st.error(err)
                acted = True

        elif role == "WORKER":
            if status == "ASSIGNED":
                with st.form(f"start_form_{c['id']}"):
                    st.write("**Start Field Work**")
                    note = st.text_input("Note (optional)", placeholder="Crew arrived on site.")
                    if st.form_submit_button("Mark In Progress", type="primary"):
                        ok, err = db.transition_complaint(c["id"], user, "IN_PROGRESS", note=note)
                        if ok:
                            st.success("Status updated to In Progress.")
                            st.rerun()
                        st.error(err)
                acted = True

            elif status == "IN_PROGRESS":
                with st.form(f"resolve_form_{c['id']}"):
                    st.write("**Resolve with Proof Photo**")
                    after_photo = st.file_uploader(
                        "Upload AFTER photo (required unless already attached)",
                        type=["png", "jpg", "jpeg", "webp"],
                    )
                    note = st.text_area("Resolution note", placeholder="Describe the fix completed.")
                    if st.form_submit_button("Mark Resolved", type="primary"):
                        ok, err = db.transition_complaint(
                            c["id"], user, "RESOLVED", note=note, after_photo=after_photo
                        )
                        if ok:
                            st.success("Complaint marked resolved!")
                            st.rerun()
                        st.error(err)
                acted = True

        elif role == "CITIZEN":
            if status == "RESOLVED":
                col_a, col_b = st.columns(2)
                with col_a:
                    with st.form(f"close_form_{c['id']}"):
                        st.write("**Confirm Fixed & Close**")
                        note = st.text_input("Feedback (optional)")
                        if st.form_submit_button("Confirm & Close", type="primary"):
                            ok, err = db.transition_complaint(c["id"], user, "CLOSED", note=note)
                            if ok:
                                st.success("Thank you! Complaint closed.")
                                st.rerun()
                            st.error(err)
                with col_b:
                    can_reopen = is_within_reopen_window(c.get("resolved_at"))
                    with st.form(f"reopen_form_{c['id']}"):
                        st.write("**Issue Still Exists?**")
                        if not can_reopen:
                            st.caption("The 7-day reopen window has expired.")
                        reason = st.text_area("Reason to reopen", disabled=not can_reopen)
                        if st.form_submit_button("Reopen Complaint", disabled=not can_reopen):
                            ok, err = db.transition_complaint(c["id"], user, "REOPENED", note=reason)
                            if ok:
                                st.warning("Complaint reopened for admin review.")
                                st.rerun()
                            st.error(err)
                acted = True

        if not acted:
            st.caption(f"No pending workflow actions for your role while status is **{labelize(status)}**.")

        st.subheader("Photos")
        atts = c.get("attachments", [])
        if not atts:
            st.caption("No photos attached yet.")
        else:
            pcols = st.columns(min(len(atts), 2))
            for idx, att in enumerate(atts):
                img_path = db.UPLOAD_DIR / att["file_path"]
                with pcols[idx % 2]:
                    st.caption(f"**{att['type']}** — {att['original_name']} (by {att['uploaded_by_name']})")
                    if img_path.exists():
                        st.image(str(img_path), width="stretch")
                    else:
                        st.info("Image file unavailable in ephemeral storage.")

        st.subheader("Location")
        render_map([c], height=260)

    with right:
        st.subheader("Status History")
        for h in reversed(c.get("history", [])):
            from_lbl = labelize(h["from_status"]) if h.get("from_status") else "New"
            to_lbl = labelize(h["to_status"])
            assigned_txt = f" → Assigned to {h['assigned_to_name']}" if h.get("assigned_to_name") else ""
            st.markdown(
                f"""
                <div class="cf-timeline-item">
                    <div style="font-size:0.86rem;">
                        <strong>{from_lbl} → {to_lbl}</strong>{assigned_txt}
                    </div>
                    <div style="font-size:0.8rem; color:#475569; margin:0.15rem 0;">
                        {h.get('note') or ''}
                    </div>
                    <div style="font-size:0.73rem; color:#64748B;">
                        {h['changed_by_name']} ({labelize(h['changed_by_role'])}) • {format_dt(h['created_at'])}
                    </div>
                </div>
                """,
                unsafe_allow_html=True,
            )


def render_notifications_page(user: dict[str, Any]) -> None:
    st.title("Notifications")
    notifs = db.list_notifications(user["id"])
    unread = sum(1 for n in notifs if not n["is_read"])

    col1, col2 = st.columns([3, 1])
    with col1:
        st.caption(f"{unread} unread notification(s)")
    with col2:
        if unread > 0 and st.button("Mark all as read", width="stretch"):
            db.mark_all_notifications_read(user["id"])
            st.rerun()

    if not notifs:
        st.info("You're all caught up — no notifications yet.")
        return

    for n in notifs:
        c1, c2, c3 = st.columns([4.5, 1, 1])
        with c1:
            prefix = "🔵 " if not n["is_read"] else ""
            st.markdown(f"**{prefix}{n['title']}**  \n{n['message']}")
            st.caption(f"{labelize(n['type'])} • {format_relative(n['created_at'])}")
        with c2:
            if n.get("complaint_id") and st.button("Open", key=f"notif_open_{n['id']}"):
                db.mark_notification_read(n["id"], user["id"])
                st.session_state.selected_complaint_id = n["complaint_id"]
                st.rerun()
        with c3:
            if not n["is_read"] and st.button("Mark read", key=f"notif_read_{n['id']}"):
                db.mark_notification_read(n["id"], user["id"])
                st.rerun()
        st.divider()


# ── Auth View ─────────────────────────────────────────────────────────────────

def render_auth_screen() -> None:
    st.markdown(
        """
        <div class="cf-hero">
            <h1>🏙️ CivicFix</h1>
            <p>Municipal Issue Reporting, SLA Dispatch & Resolution Platform — Streamlit Edition</p>
        </div>
        """,
        unsafe_allow_html=True,
    )

    col_form, col_demo = st.columns([1.25, 1])

    with col_form:
        tab_login, tab_reg = st.tabs(["Sign In", "Citizen Registration"])

        with tab_login:
            with st.form("login_form"):
                email = st.text_input("Email", placeholder="admin@civicfix.local")
                password = st.text_input("Password", type="password", placeholder="••••••••")
                submitted = st.form_submit_button("Sign In", type="primary", width="stretch")
                if submitted:
                    user, err = db.authenticate_user(email, password)
                    if user:
                        sign_in_user(user)
                    else:
                        st.error(err)

        with tab_reg:
            with st.form("register_form"):
                name = st.text_input("Full Name")
                email = st.text_input("Email Address")
                phone = st.text_input("Phone (optional)")
                area = st.selectbox("Primary Area", options=list(AREA_COORDS.keys()))
                password = st.text_input("Password (min 6 chars)", type="password")
                if st.form_submit_button("Create Citizen Account", type="primary", width="stretch"):
                    user, err = db.register_citizen(name, email, password, phone=phone, area=area)
                    if user:
                        st.success("Account created!")
                        sign_in_user(user)
                    else:
                        st.error(err)

    with col_demo:
        st.markdown('<div class="cf-card">', unsafe_allow_html=True)
        st.subheader("Quick Demo Sign-In")
        st.caption("Explore each role instantly using seeded accounts:")

        demos = [
            ("Admin — Neha Krishnan", "admin@civicfix.local", "Admin@1234", "Municipal Operations"),
            ("Worker — Ravi Shankar", "ravi.worker@civicfix.local", "Worker@1234", "Roads & Drainage"),
            ("Worker — Meena Sundaram", "meena.worker@civicfix.local", "Worker@1234", "Water & Sanitation"),
            ("Citizen — Ananya Rao", "ananya.citizen@civicfix.local", "Citizen@1234", "Gandhipuram"),
        ]
        for label, d_email, d_pass, subtitle in demos:
            if st.button(f"{label}  ({subtitle})", key=f"demo_{d_email}", width="stretch"):
                user, err = db.authenticate_user(d_email, d_pass)
                if user:
                    sign_in_user(user)
                else:
                    st.error(err)

        st.divider()
        st.caption(
            "Seeded passwords: Admin `Admin@1234`, Worker `Worker@1234`, Citizen `Citizen@1234`. "
            "Data is stored locally in SQLite (`streamlit_app/civicfix.db`)."
        )
        st.markdown("</div>", unsafe_allow_html=True)


# ── Citizen Pages ─────────────────────────────────────────────────────────────

def render_citizen_dashboard(user: dict[str, Any]) -> None:
    st.title(f"Welcome, {user['name']}")
    st.caption("Track reported civic issues in your neighborhood and confirm completed fixes.")

    items = db.list_complaints("CITIZEN", user["id"])
    total = len(items)
    open_cnt = sum(1 for c in items if c["status"] in OPEN_STATUSES)
    awaiting_confirm = sum(1 for c in items if c["status"] == "RESOLVED")
    closed_cnt = sum(1 for c in items if c["status"] == "CLOSED")

    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Total Reported", total)
    k2.metric("Active / Open", open_cnt)
    k3.metric("Awaiting Confirmation", awaiting_confirm)
    k4.metric("Closed", closed_cnt)

    if awaiting_confirm > 0:
        st.info(
            f"You have **{awaiting_confirm}** resolved complaint(s) awaiting your confirmation. "
            "Open them to **Close** or **Reopen** within 7 days."
        )

    st.subheader("Recent Complaints")
    render_complaint_table(items, "cit_dash")


def render_report_issue(user: dict[str, Any]) -> None:
    st.title("Report a Civic Issue")
    st.caption("Pin the issue location and optionally attach a photo so teams can triage faster.")

    area = st.selectbox("Neighborhood / Area", options=list(AREA_COORDS.keys()), key="report_area")
    default_lat, default_lon = AREA_COORDS[area]

    with st.form("report_issue_form", clear_on_submit=False):
        title = st.text_input("Issue Title", placeholder="e.g., Broken streetlight outside library gate")
        category = st.selectbox("Category", options=list(CATEGORIES), format_func=labelize)
        address = st.text_input("Address / Landmark", placeholder="e.g., Cross Cut Road, Ward 42")
        description = st.text_area("Detailed Description", height=110)

        c1, c2 = st.columns(2)
        lat = c1.number_input("Latitude", value=float(default_lat), format="%.5f")
        lon = c2.number_input("Longitude", value=float(default_lon), format="%.5f")

        before_photo = st.file_uploader(
            "Before Photo (optional, PNG/JPG/WEBP, max 5MB)",
            type=["png", "jpg", "jpeg", "webp"],
        )

        if st.form_submit_button("Submit Complaint", type="primary", width="stretch"):
            created, err = db.create_complaint(
                citizen_id=user["id"],
                title=title,
                description=description,
                category=category,
                area=area,
                address=address,
                latitude=lat,
                longitude=lon,
                before_photo=before_photo,
            )
            if created:
                st.success(f"Complaint submitted! Tracking code: **{created['tracking_code']}**")
                st.session_state.selected_complaint_id = created["id"]
                st.rerun()
            else:
                st.error(err)

    st.caption("Selected area preview:")
    render_map(
        [
            {
                "tracking_code": "NEW",
                "title": area,
                "category": "Preview",
                "status": "SUBMITTED",
                "priority": "—",
                "area": area,
                "latitude": default_lat,
                "longitude": default_lon,
                "is_overdue": False,
            }
        ],
        height=240,
    )


def render_my_complaints(user: dict[str, Any]) -> None:
    st.title("My Complaints")
    c1, c2 = st.columns([1.2, 2])
    st_filter = c1.selectbox("Filter by Status", options=["ALL", *STATUSES], format_func=lambda s: "All" if s == "ALL" else labelize(s))
    search = c2.text_input("Search", placeholder="Tracking code, title, or address")
    items = db.list_complaints("CITIZEN", user["id"], status=st_filter, search=search)
    render_complaint_table(items, "cit_list")


# ── Worker Pages ──────────────────────────────────────────────────────────────

def render_worker_dashboard(user: dict[str, Any]) -> None:
    st.title(f"Field Dashboard — {user['name']}")
    st.caption(f"{user.get('department') or 'Field Operations'} • {user.get('area') or 'All Areas'}")

    items = db.list_complaints("WORKER", user["id"])
    assigned = sum(1 for c in items if c["status"] == "ASSIGNED")
    in_prog = sum(1 for c in items if c["status"] == "IN_PROGRESS")
    overdue = sum(1 for c in items if c.get("is_overdue"))
    resolved = sum(1 for c in items if c["status"] in ("RESOLVED", "CLOSED"))

    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Assigned", assigned)
    k2.metric("In Progress", in_prog)
    k3.metric("Overdue", overdue)
    k4.metric("Completed", resolved)

    st.subheader("Active Tasks")
    active_items = [c for c in items if c["status"] in ("ASSIGNED", "IN_PROGRESS", "REOPENED")]
    render_complaint_table(active_items or items, "wrk_dash")


def render_worker_tasks(user: dict[str, Any]) -> None:
    st.title("My Assigned Tasks")
    c1, c2 = st.columns([1.2, 2])
    st_filter = c1.selectbox(
        "Status",
        options=["ALL", "ASSIGNED", "IN_PROGRESS", "REOPENED", "RESOLVED", "CLOSED"],
        format_func=lambda s: "All" if s == "ALL" else labelize(s),
    )
    search = c2.text_input("Search", placeholder="Tracking code or address")
    items = db.list_complaints("WORKER", user["id"], status=st_filter, search=search)
    render_complaint_table(items, "wrk_list")


def render_worker_map(user: dict[str, Any]) -> None:
    st.title("Assigned Task Map")
    items = db.list_complaints("WORKER", user["id"])
    render_map(items, height=500)


# ── Admin Pages ───────────────────────────────────────────────────────────────

def render_admin_dashboard(user: dict[str, Any]) -> None:
    st.title("Municipal Operations Dashboard")
    st.caption("Live overview of citizen reports, SLA deadlines, and field worker workload.")

    items = db.list_complaints("ADMIN", user["id"])
    total = len(items)
    open_cnt = sum(1 for c in items if c["status"] in OPEN_STATUSES)
    overdue_cnt = sum(1 for c in items if c.get("is_overdue"))
    pending_verify = sum(1 for c in items if c["status"] == "SUBMITTED")
    resolved_cnt = sum(1 for c in items if c["status"] in ("RESOLVED", "CLOSED"))

    k1, k2, k3, k4, k5 = st.columns(5)
    k1.metric("Total Issues", total)
    k2.metric("Open", open_cnt)
    k3.metric("Pending Verify", pending_verify)
    k4.metric("Overdue", overdue_cnt)
    k5.metric("Resolved / Closed", resolved_cnt)

    if items:
        df = pd.DataFrame(items)
        c_left, c_right = st.columns(2)
        with c_left:
            status_counts = df["status"].value_counts().reset_index()
            status_counts.columns = ["status", "count"]
            status_counts["label"] = status_counts["status"].map(labelize)
            fig = px.bar(
                status_counts,
                x="label",
                y="count",
                color="status",
                color_discrete_map=STATUS_COLORS,
                title="Complaints by Status",
                labels={"label": "Status", "count": "Count"},
            )
            fig.update_layout(showlegend=False, height=310, margin=dict(l=10, r=10, t=40, b=10))
            st.plotly_chart(fig, width="stretch")

        with c_right:
            cat_counts = df["category"].value_counts().reset_index()
            cat_counts.columns = ["category", "count"]
            cat_counts["label"] = cat_counts["category"].map(labelize)
            fig2 = px.pie(
                cat_counts,
                names="label",
                values="count",
                hole=0.45,
                title="Complaints by Category",
            )
            fig2.update_layout(height=310, margin=dict(l=10, r=10, t=40, b=10))
            st.plotly_chart(fig2, width="stretch")

    st.subheader("Recent Queue")
    render_complaint_table(items, "adm_dash")


def render_admin_queue(user: dict[str, Any]) -> None:
    st.title("Complaint Queue & Triage")
    c1, c2, c3, c4 = st.columns(4)
    st_f = c1.selectbox("Status", ["ALL", *STATUSES], format_func=lambda s: "All" if s == "ALL" else labelize(s))
    pr_f = c2.selectbox("Priority", ["ALL", *PRIORITIES])
    ct_f = c3.selectbox("Category", ["ALL", *CATEGORIES], format_func=lambda s: "All" if s == "ALL" else labelize(s))
    search = c4.text_input("Search", placeholder="Code, title, address")

    items = db.list_complaints("ADMIN", user["id"], status=st_f, priority=pr_f, category=ct_f, search=search)
    render_complaint_table(items, "adm_queue")


def render_admin_alerts(user: dict[str, Any]) -> None:
    st.title("SLA & Overdue Alerts")
    if st.button("Scan & Send Overdue Alerts Now", type="primary"):
        count = db.trigger_overdue_alerts()
        if count > 0:
            st.success(f"Sent overdue notifications for {count} complaint(s).")
        else:
            st.info("No new overdue complaints needed alerts.")

    items = db.list_complaints("ADMIN", user["id"])
    overdue_items = [c for c in items if c.get("is_overdue")]
    reopened_items = [c for c in items if c["status"] == "REOPENED"]

    st.subheader(f"Overdue Complaints ({len(overdue_items)})")
    render_complaint_table(overdue_items, "adm_overdue")

    st.subheader(f"Reopened Complaints ({len(reopened_items)})")
    render_complaint_table(reopened_items, "adm_reopened")


def render_admin_workers() -> None:
    st.title("Field Workers")
    workers = db.list_workers(active_only=False)

    if workers:
        wdf = pd.DataFrame(
            [
                {
                    "Name": w["name"],
                    "Email": w["email"],
                    "Department": w["department"] or "—",
                    "Area": w["area"] or "—",
                    "Active Tasks": int(w["active_tasks"] or 0),
                    "Completed": int(w["completed_tasks"] or 0),
                    "Status": "Active" if w["is_active"] else "Inactive",
                }
                for w in workers
            ]
        )
        st.dataframe(wdf, hide_index=True, width="stretch")

        st.subheader("Activate / Deactivate Worker")
        for w in workers:
            c1, c2 = st.columns([4, 1])
            c1.write(f"**{w['name']}** — {w['department']} ({w['area']})")
            btn_lbl = "Deactivate" if w["is_active"] else "Activate"
            if c2.button(btn_lbl, key=f"toggle_w_{w['id']}", width="stretch"):
                db.toggle_worker_active(w["id"], not bool(w["is_active"]))
                st.rerun()

    st.divider()
    st.subheader("Add New Worker")
    with st.form("new_worker_form"):
        c1, c2 = st.columns(2)
        name = c1.text_input("Full Name")
        email = c2.text_input("Email")
        dept = c1.text_input("Department", placeholder="Roads & Drainage")
        area = c2.selectbox("Assigned Area", options=list(AREA_COORDS.keys()))
        phone = c1.text_input("Phone (optional)")
        password = c2.text_input("Temporary Password", type="password")
        if st.form_submit_button("Create Worker Account", type="primary"):
            created, err = db.create_worker(name, email, password, dept, area, phone=phone)
            if created:
                st.success(f"Worker account created for {created['name']}.")
                st.rerun()
            else:
                st.error(err)


def render_admin_map(user: dict[str, Any]) -> None:
    st.title("City Issue Map")
    c1, c2 = st.columns(2)
    st_f = c1.selectbox("Filter Status", ["ALL", *STATUSES], format_func=lambda s: "All" if s == "ALL" else labelize(s))
    ct_f = c2.selectbox("Filter Category", ["ALL", *CATEGORIES], format_func=lambda s: "All" if s == "ALL" else labelize(s))
    items = db.list_complaints("ADMIN", user["id"], status=st_f, category=ct_f)
    render_map(items, height=520)


def render_admin_analytics(user: dict[str, Any]) -> None:
    st.title("Civic Analytics")
    items = db.list_complaints("ADMIN", user["id"])
    if not items:
        st.info("No data available yet.")
        return
    df = pd.DataFrame(items)

    c1, c2 = st.columns(2)
    with c1:
        area_df = df.groupby("area").size().reset_index(name="count").sort_values("count", ascending=False)
        fig_area = px.bar(area_df, x="area", y="count", title="Complaints by Neighborhood", color="count", color_continuous_scale="Teal")
        fig_area.update_layout(height=340, margin=dict(l=10, r=10, t=40, b=10))
        st.plotly_chart(fig_area, width="stretch")

    with c2:
        prio_df = df["priority"].fillna("UNSET").value_counts().reset_index()
        prio_df.columns = ["priority", "count"]
        fig_prio = px.pie(
            prio_df,
            names="priority",
            values="count",
            color="priority",
            color_discrete_map={**PRIORITY_COLORS, "UNSET": "#94A3B8"},
            hole=0.4,
            title="Priority Breakdown",
        )
        fig_prio.update_layout(height=340, margin=dict(l=10, r=10, t=40, b=10))
        st.plotly_chart(fig_prio, width="stretch")

    sla_df = pd.DataFrame(
        [
            {"State": "Overdue", "Count": int(df["is_overdue"].sum())},
            {"State": "On Track / Completed", "Count": int((~df["is_overdue"]).sum())},
        ]
    )
    fig_sla = px.bar(
        sla_df,
        x="State",
        y="Count",
        color="State",
        color_discrete_map={"Overdue": "#DC2626", "On Track / Completed": "#0F766E"},
        title="SLA Health Overview",
    )
    fig_sla.update_layout(showlegend=False, height=280, margin=dict(l=10, r=10, t=40, b=10))
    st.plotly_chart(fig_sla, width="stretch")


# ── Main Router ───────────────────────────────────────────────────────────────

def main() -> None:
    user = current_user()
    if not user:
        render_auth_screen()
        return

    unread = db.unread_notification_count(user["id"])
    notif_label = f"Notifications ({unread})" if unread > 0 else "Notifications"

    role = user["role"]
    if role == "CITIZEN":
        nav_items = ["Dashboard", "Report Issue", "My Complaints", notif_label]
    elif role == "WORKER":
        nav_items = ["Dashboard", "My Tasks", "Task Map", notif_label]
    else:
        nav_items = ["Dashboard", "Queue & Triage", "Overdue Alerts", "Workers", "City Map", "Analytics", notif_label]

    with st.sidebar:
        st.markdown(
            """
            <div class="cf-brand">
                <div style="font-size:1.75rem;">🏙️</div>
                <div>
                    <div class="cf-brand-title">CivicFix</div>
                    <div class="cf-brand-sub">Civic Issue Platform</div>
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )
        st.markdown(
            f"**{user['name']}**  \n{badge_html(role, '#0F766E')}",
            unsafe_allow_html=True,
        )
        st.caption(user["email"])
        st.divider()

        page = st.radio("Navigation", options=nav_items, label_visibility="collapsed")
        st.divider()
        if st.button("Sign Out", width="stretch"):
            sign_out()
        st.caption("Running in Streamlit • SQLite local storage")

    # Reset detail view when switching nav tabs
    if st.session_state.get("_last_page") != page:
        st.session_state.selected_complaint_id = None
        st.session_state["_last_page"] = page

    if st.session_state.selected_complaint_id:
        render_complaint_detail(user, st.session_state.selected_complaint_id)
        return

    if page == notif_label:
        render_notifications_page(user)
    elif role == "CITIZEN":
        if page == "Dashboard":
            render_citizen_dashboard(user)
        elif page == "Report Issue":
            render_report_issue(user)
        elif page == "My Complaints":
            render_my_complaints(user)
    elif role == "WORKER":
        if page == "Dashboard":
            render_worker_dashboard(user)
        elif page == "My Tasks":
            render_worker_tasks(user)
        elif page == "Task Map":
            render_worker_map(user)
    else:
        if page == "Dashboard":
            render_admin_dashboard(user)
        elif page == "Queue & Triage":
            render_admin_queue(user)
        elif page == "Overdue Alerts":
            render_admin_alerts(user)
        elif page == "Workers":
            render_admin_workers()
        elif page == "City Map":
            render_admin_map(user)
        elif page == "Analytics":
            render_admin_analytics(user)


if __name__ == "__main__":
    main()
