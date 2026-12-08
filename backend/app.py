import json
import os
import random
import smtplib
import time
import uuid
from datetime import date, datetime, timedelta, timezone
from email.message import EmailMessage
from functools import wraps

import jwt
from flask import Flask, Response, jsonify, request, send_from_directory, stream_with_context
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

from db import get_connection, init_db

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_ROOT = os.path.join(BASE_DIR, "uploads")
UPLOAD_DIRS = {
    "posters": os.path.join(UPLOAD_ROOT, "posters"),
    "scanners": os.path.join(UPLOAD_ROOT, "scanners"),
    "profiles": os.path.join(UPLOAD_ROOT, "profiles"),
    "proofs": os.path.join(UPLOAD_ROOT, "proofs"),
}
for d in UPLOAD_DIRS.values():
    os.makedirs(d, exist_ok=True)

ALLOWED_CATEGORIES = {"Technology", "Education", "Sports", "Business", "ECA"}
ALLOWED_AWARDS = {
    "Participant",
    "1st Prize Winner",
    "2nd Prize Winner",
    "3rd Prize Winner",
    "Special Mention",
}
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "gif", "webp", "pdf"}


def create_app(initialize_database=True):
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.environ.get(
        "FLASK_SECRET_KEY", "dev-event-portal-secret-key-change-in-prod-2026"
    )
    app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16 MB
    CORS(app, resources={r"/api/*": {"origins": "*"}, r"/uploads/*": {"origins": "*"}})

    if initialize_database:
        try:
            init_db()
        except Exception as exc:
            app.logger.warning("Could not auto-initialize MySQL on startup: %s", exc)

    def serialize_dates(obj):
        if isinstance(obj, dict):
            return {k: serialize_dates(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [serialize_dates(v) for v in obj]
        if isinstance(obj, (datetime, date)):
            return obj.isoformat()
        if hasattr(obj, "quantize"):
            return float(obj)
        return obj

    def save_uploaded_file(file_storage, folder_key):
        if not file_storage or not file_storage.filename:
            return ""
        filename = secure_filename(file_storage.filename)
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(f"Unsupported file type: .{ext}")
        unique_name = f"{uuid.uuid4().hex}_{filename}"
        dest = os.path.join(UPLOAD_DIRS[folder_key], unique_name)
        file_storage.save(dest)
        return f"/uploads/{folder_key}/{unique_name}"

    def make_token(user_id, email):
        payload = {
            "sub": str(user_id),
            "email": email,
            "exp": datetime.now(timezone.utc) + timedelta(days=7),
        }
        return jwt.encode(payload, app.config["SECRET_KEY"], algorithm="HS256")

    def decode_token(token):
        return jwt.decode(token, app.config["SECRET_KEY"], algorithms=["HS256"])

    def get_current_user_from_request():
        auth_header = request.headers.get("Authorization", "")
        token = ""
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
        elif request.args.get("token"):
            token = request.args.get("token", "").strip()
        if not token:
            return None
        try:
            payload = decode_token(token)
            user_id = int(payload["sub"])
        except Exception:
            return None
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, username, email, college, department, year, contact, "
                    "profile_logo, notify_reminders, notify_updates, created_at "
                    "FROM users WHERE id = %s",
                    (user_id,),
                )
                return cur.fetchone()
        finally:
            conn.close()

    def auth_required(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user_from_request()
            if not user:
                return jsonify({"error": "Authentication required. Please register or login."}), 401
            return fn(user, *args, **kwargs)

        return wrapper

    def sync_event_reminders(conn, user_id):
        """Generate 2-day and 1-day reminder notifications for registered events."""
        with conn.cursor() as cur:
            cur.execute("SELECT notify_reminders FROM users WHERE id = %s", (user_id,))
            u = cur.fetchone()
            if u and not u.get("notify_reminders", True):
                return

            cur.execute(
                """
                SELECT e.id, e.name, e.event_date, e.status
                FROM registrations r
                JOIN events e ON e.id = r.event_id
                WHERE r.user_id = %s AND e.status != 'cancelled'
                """,
                (user_id,),
            )
            rows = cur.fetchall()
            today = date.today()
            for row in rows:
                ev_date = row["event_date"]
                if isinstance(ev_date, str):
                    ev_date = date.fromisoformat(ev_date)
                days_left = (ev_date - today).days
                if days_left == 2:
                    ukey = f"rem2d_{user_id}_{row['id']}_{ev_date.isoformat()}"
                    cur.execute(
                        """
                        INSERT IGNORE INTO notifications
                        (user_id, event_id, type, title, message, unique_key)
                        VALUES (%s, %s, 'reminder_2d', %s, %s, %s)
                        """,
                        (
                            user_id,
                            row["id"],
                            f"2-Day Reminder: {row['name']}",
                            f"Your registered event '{row['name']}' is in 2 days on {ev_date.isoformat()}.",
                            ukey,
                        ),
                    )
                elif days_left in (0, 1):
                    ukey = f"rem1d_{user_id}_{row['id']}_{ev_date.isoformat()}"
                    when_text = "tomorrow" if days_left == 1 else "today"
                    cur.execute(
                        """
                        INSERT IGNORE INTO notifications
                        (user_id, event_id, type, title, message, unique_key)
                        VALUES (%s, %s, 'reminder_1d', %s, %s, %s)
                        """,
                        (
                            user_id,
                            row["id"],
                            f"1-Day Reminder: {row['name']}",
                            f"Reminder: Your registered event '{row['name']}' takes place {when_text} ({ev_date.isoformat()}).",
                            ukey,
                        ),
                    )
        conn.commit()

    def send_reset_email(to_email, otp_code):
        smtp_host = os.environ.get("SMTP_HOST", "").strip()
        smtp_user = os.environ.get("SMTP_USER", "").strip()
        smtp_pass = os.environ.get("SMTP_PASSWORD", "").strip()
        smtp_port = int(os.environ.get("SMTP_PORT", "587") or 587)
        smtp_from = os.environ.get("SMTP_FROM", smtp_user).strip()
        if not (smtp_host and smtp_user and smtp_pass):
            return False
        msg = EmailMessage()
        msg["Subject"] = "Campus Event Portal - Password Reset Code"
        msg["From"] = smtp_from
        msg["To"] = to_email
        msg.set_content(
            f"Your password reset verification code is: {otp_code}\n"
            "It expires in 15 minutes."
        )
        with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)
        return True

    def enrich_event(ev, current_user_id=None):
        raw = dict(ev)
        created_at = raw.get("created_at")
        server_now = raw.get("server_now")
        def as_datetime(value):
            if isinstance(value, datetime):
                return value
            if isinstance(value, str) and value:
                try:
                    return datetime.fromisoformat(value.replace("Z", "+00:00"))
                except ValueError:
                    return None
            return None
        created_dt = as_datetime(created_at)
        now_dt = as_datetime(server_now)
        remaining = 0
        if created_dt and now_dt:
            # MySQL NOW() and created_at are evaluated in the same DB timezone.
            if created_dt.tzinfo and not now_dt.tzinfo:
                now_dt = now_dt.replace(tzinfo=created_dt.tzinfo)
            elif now_dt.tzinfo and not created_dt.tzinfo:
                created_dt = created_dt.replace(tzinfo=now_dt.tzinfo)
            remaining = max(0, 600 - int((now_dt - created_dt).total_seconds()))
        ev = serialize_dates(raw)
        ev["edit_seconds_remaining"] = remaining
        ev["can_edit"] = remaining > 0
        today = date.today().isoformat()
        reg_start = ev.get("reg_start_date", "")
        reg_end = ev.get("reg_end_date", "")
        ev["is_registration_ended"] = bool(reg_end and today > reg_end)
        ev["is_registration_not_started"] = bool(reg_start and today < reg_start)
        ev["is_registration_open"] = (
            not ev["is_registration_ended"]
            and not ev["is_registration_not_started"]
            and ev.get("status") != "cancelled"
        )
        ev["is_organizer"] = bool(current_user_id and ev.get("organizer_id") == current_user_id)
        return ev

    # -------------------- Static Uploads --------------------
    @app.route("/uploads/<folder>/<filename>")
    def serve_upload(folder, filename):
        if folder not in UPLOAD_DIRS:
            return jsonify({"error": "Not found"}), 404
        return send_from_directory(UPLOAD_DIRS[folder], filename)

    @app.route("/api/health")
    def health():
        return jsonify({"status": "ok"})

    # -------------------- Auth Routes --------------------
    @app.route("/api/auth/register", methods=["POST"])
    def register():
        data = request.get_json(silent=True) or {}
        username = (data.get("username") or "").strip()
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""

        if not username or not email or not password:
            return jsonify({"error": "Username, email, and password are required."}), 400
        if len(password) < 6:
            return jsonify({"error": "Password must be at least 6 characters."}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM users WHERE email = %s", (email,))
                if cur.fetchone():
                    return jsonify({"error": "An account with this email already exists."}), 409
                pw_hash = generate_password_hash(password)
                cur.execute(
                    "INSERT INTO users (username, email, password_hash) VALUES (%s, %s, %s)",
                    (username, email, pw_hash),
                )
                user_id = cur.lastrowid
            conn.commit()
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, username, email, college, department, year, contact, "
                    "profile_logo, notify_reminders, notify_updates, created_at "
                    "FROM users WHERE id = %s",
                    (user_id,),
                )
                user = cur.fetchone()
            token = make_token(user_id, email)
            return jsonify({"token": token, "user": serialize_dates(user)}), 201
        finally:
            conn.close()

    @app.route("/api/auth/login", methods=["POST"])
    def login():
        data = request.get_json(silent=True) or {}
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""
        if not email or not password:
            return jsonify({"error": "Email and password are required."}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM users WHERE email = %s", (email,))
                user = cur.fetchone()
            if not user or not check_password_hash(user["password_hash"], password):
                return jsonify({"error": "Invalid email or password."}), 401

            sync_event_reminders(conn, user["id"])
            user.pop("password_hash", None)
            token = make_token(user["id"], user["email"])
            return jsonify({"token": token, "user": serialize_dates(user)})
        finally:
            conn.close()

    @app.route("/api/auth/forgot-password", methods=["POST"])
    def forgot_password():
        data = request.get_json(silent=True) or {}
        email = (data.get("email") or "").strip().lower()
        if not email:
            return jsonify({"error": "Email is required."}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM users WHERE email = %s", (email,))
                user = cur.fetchone()
                if not user:
                    return jsonify({"error": "No account found with that email address."}), 404

                otp = f"{random.randint(100000, 999999)}"
                expires_at = datetime.now() + timedelta(minutes=15)
                cur.execute(
                    "INSERT INTO password_resets (email, otp_code, expires_at) VALUES (%s, %s, %s)",
                    (email, otp, expires_at),
                )
            conn.commit()

            emailed = False
            try:
                emailed = send_reset_email(email, otp)
            except Exception as exc:
                app.logger.warning("SMTP send failed: %s", exc)

            resp = {
                "message": "Verification code sent to your email."
                if emailed
                else "Verification code generated for your email (local mail mode).",
                "email_sent": emailed,
            }
            if not emailed:
                resp["dev_otp"] = otp
            return jsonify(resp)
        finally:
            conn.close()

    @app.route("/api/auth/reset-password", methods=["POST"])
    def reset_password():
        data = request.get_json(silent=True) or {}
        email = (data.get("email") or "").strip().lower()
        otp = (data.get("otp") or "").strip()
        new_password = data.get("new_password") or ""
        if not email or not otp or not new_password:
            return jsonify({"error": "Email, verification code, and new password are required."}), 400
        if len(new_password) < 6:
            return jsonify({"error": "New password must be at least 6 characters."}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, expires_at, used
                    FROM password_resets
                    WHERE email = %s AND otp_code = %s
                    ORDER BY id DESC LIMIT 1
                    """,
                    (email, otp),
                )
                reset_row = cur.fetchone()
                if not reset_row or reset_row["used"]:
                    return jsonify({"error": "Invalid verification code."}), 400
                if datetime.now() > reset_row["expires_at"]:
                    return jsonify({"error": "Verification code has expired."}), 400

                pw_hash = generate_password_hash(new_password)
                cur.execute("UPDATE users SET password_hash = %s WHERE email = %s", (pw_hash, email))
                cur.execute("UPDATE password_resets SET used = TRUE WHERE id = %s", (reset_row["id"],))
            conn.commit()
            return jsonify({"message": "Password has been reset successfully. You can now login."})
        finally:
            conn.close()

    @app.route("/api/auth/me", methods=["GET"])
    @auth_required
    def me(current_user):
        return jsonify({"user": serialize_dates(current_user)})

    # -------------------- Profile & Settings --------------------
    @app.route("/api/profile", methods=["PUT"])
    @auth_required
    def update_profile(current_user):
        if request.content_type and "multipart/form-data" in request.content_type:
            form = request.form
            username = (form.get("username") or current_user["username"]).strip()
            email = (form.get("email") or current_user["email"]).strip().lower()
            college = (form.get("college") or "").strip()
            department = (form.get("department") or "").strip()
            year = (form.get("year") or "").strip()
            contact = (form.get("contact") or "").strip()
            logo_file = request.files.get("profile_logo")
        else:
            data = request.get_json(silent=True) or {}
            username = (data.get("username") or current_user["username"]).strip()
            email = (data.get("email") or current_user["email"]).strip().lower()
            college = (data.get("college") or "").strip()
            department = (data.get("department") or "").strip()
            year = (data.get("year") or "").strip()
            contact = (data.get("contact") or "").strip()
            logo_file = None

        if not username or not email:
            return jsonify({"error": "Name and email are required."}), 400

        logo_url = current_user.get("profile_logo") or ""
        if logo_file and logo_file.filename:
            try:
                logo_url = save_uploaded_file(logo_file, "profiles")
            except ValueError as e:
                return jsonify({"error": str(e)}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id FROM users WHERE email = %s AND id != %s",
                    (email, current_user["id"]),
                )
                if cur.fetchone():
                    return jsonify({"error": "That email is already in use by another account."}), 409
                cur.execute(
                    """
                    UPDATE users
                    SET username=%s, email=%s, college=%s, department=%s, year=%s, contact=%s, profile_logo=%s
                    WHERE id=%s
                    """,
                    (username, email, college, department, year, contact, logo_url, current_user["id"]),
                )
            conn.commit()
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, username, email, college, department, year, contact, "
                    "profile_logo, notify_reminders, notify_updates, created_at "
                    "FROM users WHERE id = %s",
                    (current_user["id"],),
                )
                updated = cur.fetchone()
            return jsonify({"user": serialize_dates(updated), "message": "Profile updated."})
        finally:
            conn.close()

    @app.route("/api/settings", methods=["PUT"])
    @auth_required
    def update_settings(current_user):
        data = request.get_json(silent=True) or {}
        notify_reminders = bool(data.get("notify_reminders", current_user["notify_reminders"]))
        notify_updates = bool(data.get("notify_updates", current_user["notify_updates"]))
        current_pw = data.get("current_password") or ""
        new_pw = data.get("new_password") or ""

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                if new_pw:
                    if len(new_pw) < 6:
                        return jsonify({"error": "New password must be at least 6 characters."}), 400
                    cur.execute("SELECT password_hash FROM users WHERE id = %s", (current_user["id"],))
                    row = cur.fetchone()
                    if not row or not check_password_hash(row["password_hash"], current_pw):
                        return jsonify({"error": "Current password is incorrect."}), 400
                    cur.execute(
                        "UPDATE users SET password_hash = %s WHERE id = %s",
                        (generate_password_hash(new_pw), current_user["id"]),
                    )
                cur.execute(
                    "UPDATE users SET notify_reminders = %s, notify_updates = %s WHERE id = %s",
                    (notify_reminders, notify_updates, current_user["id"]),
                )
            conn.commit()
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, username, email, college, department, year, contact, "
                    "profile_logo, notify_reminders, notify_updates, created_at "
                    "FROM users WHERE id = %s",
                    (current_user["id"],),
                )
                updated = cur.fetchone()
            return jsonify({"user": serialize_dates(updated), "message": "Settings saved."})
        finally:
            conn.close()

    # -------------------- Events Routes --------------------
    @app.route("/api/events/public", methods=["GET"])
    def list_public_events():
        """Read-only summary of added events for Home page before login."""
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT e.id, e.organizer_id, e.created_at, NOW() AS server_now,
                           e.name, e.poster_url, e.category, e.participation_mode,
                           e.reg_start_date, e.reg_end_date, e.event_date, e.status,
                           u.username AS organizer_name
                    FROM events e
                    JOIN users u ON u.id = e.organizer_id
                    ORDER BY e.created_at DESC
                    """
                )
                rows = cur.fetchall()
            return jsonify({"events": [enrich_event(r) for r in rows]})
        finally:
            conn.close()

    @app.route("/api/events", methods=["GET"])
    @auth_required
    def list_events(current_user):
        category = (request.args.get("category") or "").strip()
        search = (request.args.get("search") or "").strip()
        mine = request.args.get("mine", "").lower() == "true"

        sql = """
            SELECT e.*, NOW() AS server_now, u.username AS organizer_name,
                   (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registration_count,
                   EXISTS(SELECT 1 FROM registrations r2 WHERE r2.event_id = e.id AND r2.user_id = %s) AS is_registered
            FROM events e
            JOIN users u ON u.id = e.organizer_id
            WHERE 1=1
        """
        params = [current_user["id"]]

        if category and category != "All":
            sql += " AND e.category = %s"
            params.append(category)
        if mine:
            sql += " AND e.organizer_id = %s"
            params.append(current_user["id"])
        if search:
            sql += " AND (e.name LIKE %s OR e.description LIKE %s OR e.category LIKE %s OR u.username LIKE %s)"
            like_q = f"%{search}%"
            params.extend([like_q, like_q, like_q, like_q])

        sql += " ORDER BY e.created_at DESC"

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(sql, tuple(params))
                rows = cur.fetchall()
            return jsonify({"events": [enrich_event(r, current_user["id"]) for r in rows]})
        finally:
            conn.close()

    @app.route("/api/events", methods=["POST"])
    @auth_required
    def create_event(current_user):
        is_multipart = bool(request.content_type and "multipart/form-data" in request.content_type)
        data = request.form if is_multipart else (request.get_json(silent=True) or {})

        name = (data.get("name") or "").strip()
        description = (data.get("description") or "").strip()
        rules = (data.get("rules") or "").strip()
        category = (data.get("category") or "").strip()
        participation_mode = (data.get("participation_mode") or "individual").strip().lower()
        sub_events = (data.get("sub_events") or "").strip()
        reg_start_date = (data.get("reg_start_date") or "").strip()
        reg_end_date = (data.get("reg_end_date") or "").strip()
        event_date = (data.get("event_date") or reg_end_date or "").strip()
        upi_id = (data.get("upi_id") or "").strip()
        fee_raw = data.get("fee", 0) or 0

        if not name or not description or not category or not reg_start_date or not reg_end_date:
            return jsonify(
                {
                    "error": "Event name, description, event type/category, registration start date, and end date are required."
                }
            ), 400
        if category not in ALLOWED_CATEGORIES:
            return jsonify({"error": f"Invalid category. Choose one of {sorted(ALLOWED_CATEGORIES)}."}), 400
        if participation_mode not in ("individual", "team"):
            return jsonify({"error": "Participation mode must be individual or team."}), 400
        if reg_end_date < reg_start_date:
            return jsonify({"error": "Registration ending date cannot be before starting date."}), 400

        try:
            fee = float(fee_raw)
            if fee < 0:
                raise ValueError()
        except ValueError:
            return jsonify({"error": "Fee must be a non-negative number."}), 400

        poster_url = ""
        scanner_url = ""
        if is_multipart:
            poster_file = request.files.get("poster")
            scanner_file = request.files.get("scanner")
            try:
                if poster_file and poster_file.filename:
                    poster_url = save_uploaded_file(poster_file, "posters")
                if scanner_file and scanner_file.filename:
                    scanner_url = save_uploaded_file(scanner_file, "scanners")
            except ValueError as e:
                return jsonify({"error": str(e)}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO events
                    (organizer_id, name, poster_url, description, rules, category,
                     participation_mode, sub_events, reg_start_date, reg_end_date,
                     event_date, scanner_url, upi_id, fee)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        current_user["id"],
                        name,
                        poster_url,
                        description,
                        rules or "Follow organizer guidelines and event timings strictly.",
                        category,
                        participation_mode,
                        sub_events,
                        reg_start_date,
                        reg_end_date,
                        event_date,
                        scanner_url,
                        upi_id,
                        fee,
                    ),
                )
                ev_id = cur.lastrowid
            conn.commit()
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT e.*, NOW() AS server_now, u.username AS organizer_name FROM events e "
                    "JOIN users u ON u.id = e.organizer_id WHERE e.id = %s",
                    (ev_id,),
                )
                ev = cur.fetchone()
            return jsonify({"event": enrich_event(ev, current_user["id"]), "message": "Event posted successfully!"}), 201
        finally:
            conn.close()

    def remove_local_upload(url):
        if not url or not isinstance(url, str) or not url.startswith("/uploads/"):
            return
        relative = url.split("/uploads/", 1)[1]
        folder, _, filename = relative.partition("/")
        if folder not in UPLOAD_DIRS or not filename or os.path.basename(filename) != filename:
            return
        path = os.path.join(UPLOAD_DIRS[folder], filename)
        if os.path.isfile(path):
            os.remove(path)

    @app.route("/api/events/<int:event_id>", methods=["PUT"])
    @auth_required
    def edit_event(current_user, event_id):
        is_multipart = bool(request.content_type and "multipart/form-data" in request.content_type)
        data = request.form if is_multipart else (request.get_json(silent=True) or {})
        conn = get_connection()
        new_files = []
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT *, NOW() AS server_now FROM events WHERE id = %s", (event_id,))
                ev = cur.fetchone()
                if not ev:
                    return jsonify({"error": "Event not found."}), 404
                if int(ev["organizer_id"]) != int(current_user["id"]):
                    return jsonify({"error": "Only the event organizer can edit this event."}), 403
                enriched = enrich_event(ev, current_user["id"])
                if not enriched["can_edit"]:
                    return jsonify({"error": "The 10-minute edit window has expired."}), 403

                fields = {
                    "name": (data.get("name", ev.get("name")) or "").strip(),
                    "category": (data.get("category", ev.get("category")) or "").strip(),
                    "participation_mode": (data.get("participation_mode", ev.get("participation_mode")) or "individual").strip().lower(),
                    "sub_events": (data.get("sub_events", ev.get("sub_events")) or "").strip(),
                    "description": (data.get("description", ev.get("description")) or "").strip(),
                    "rules": (data.get("rules", ev.get("rules")) or "").strip(),
                    "reg_start_date": (data.get("reg_start_date", str(ev.get("reg_start_date"))) or "").strip(),
                    "reg_end_date": (data.get("reg_end_date", str(ev.get("reg_end_date"))) or "").strip(),
                    "event_date": (data.get("event_date", str(ev.get("event_date"))) or "").strip(),
                    "upi_id": (data.get("upi_id", ev.get("upi_id")) or "").strip(),
                }
                if not fields["name"] or not fields["description"] or not fields["reg_start_date"] or not fields["reg_end_date"] or not fields["event_date"]:
                    return jsonify({"error": "Name, description, and all event dates are required."}), 400
                if fields["category"] not in ALLOWED_CATEGORIES:
                    return jsonify({"error": "Invalid event category."}), 400
                if fields["participation_mode"] not in ("individual", "team"):
                    return jsonify({"error": "Participation mode must be individual or team."}), 400
                if fields["reg_end_date"] < fields["reg_start_date"]:
                    return jsonify({"error": "Registration ending date cannot be before starting date."}), 400
                try:
                    fee = float(data.get("fee", ev.get("fee", 0)) or 0)
                    if fee < 0:
                        raise ValueError()
                except (TypeError, ValueError):
                    return jsonify({"error": "Fee must be a non-negative number."}), 400

                poster_url = ev.get("poster_url") or ""
                scanner_url = ev.get("scanner_url") or ""
                old_files = []
                if str(data.get("remove_poster", "")).lower() in ("1", "true", "yes"):
                    if poster_url: old_files.append(poster_url)
                    poster_url = ""
                if is_multipart:
                    for key, folder, current in (("poster", "posters", poster_url), ("scanner", "scanners", scanner_url)):
                        uploaded = request.files.get(key)
                        if uploaded and uploaded.filename:
                            saved = save_uploaded_file(uploaded, folder)
                            new_files.append(saved)
                            if current: old_files.append(current)
                            if key == "poster": poster_url = saved
                            else: scanner_url = saved
                cur.execute("""UPDATE events SET name=%s, category=%s, participation_mode=%s,
                    sub_events=%s, description=%s, rules=%s, reg_start_date=%s, reg_end_date=%s,
                    event_date=%s, fee=%s, upi_id=%s, poster_url=%s, scanner_url=%s WHERE id=%s""",
                    (fields["name"], fields["category"], fields["participation_mode"], fields["sub_events"],
                     fields["description"], fields["rules"], fields["reg_start_date"], fields["reg_end_date"],
                     fields["event_date"], fee, fields["upi_id"], poster_url, scanner_url, event_id))
            conn.commit()
            for old in old_files:
                remove_local_upload(old)
            with conn.cursor() as cur:
                cur.execute("SELECT e.*, NOW() AS server_now, u.username AS organizer_name FROM events e JOIN users u ON u.id=e.organizer_id WHERE e.id=%s", (event_id,))
                updated = cur.fetchone()
            return jsonify({"event": enrich_event(updated, current_user["id"]), "message": "Event updated successfully."})
        except Exception:
            for saved in new_files: remove_local_upload(saved)
            raise
        finally:
            conn.close()

    @app.route("/api/events/<int:event_id>/poster", methods=["DELETE"])
    @auth_required
    def delete_event_poster(current_user, event_id):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT organizer_id, poster_url FROM events WHERE id=%s", (event_id,))
                ev = cur.fetchone()
                if not ev: return jsonify({"error": "Event not found."}), 404
                if int(ev["organizer_id"]) != int(current_user["id"]):
                    return jsonify({"error": "Only the event organizer can delete this poster."}), 403
                poster = ev.get("poster_url") or ""
                cur.execute("UPDATE events SET poster_url='' WHERE id=%s", (event_id,))
            conn.commit()
            remove_local_upload(poster)
            return jsonify({"message": "Event poster deleted."})
        finally:
            conn.close()

    @app.route("/api/events/<int:event_id>", methods=["DELETE"])
    @auth_required
    def delete_event(current_user, event_id):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT organizer_id, poster_url, scanner_url FROM events WHERE id=%s", (event_id,))
                ev = cur.fetchone()
                if not ev: return jsonify({"error": "Event not found."}), 404
                if int(ev["organizer_id"]) != int(current_user["id"]):
                    return jsonify({"error": "Only the event organizer can delete this event."}), 403
                files_to_remove = [ev.get("poster_url") or "", ev.get("scanner_url") or ""]
                # Explicit child cleanup works with databases where FK cascades are not enabled.
                cur.execute("SELECT id FROM registrations WHERE event_id=%s", (event_id,))
                registration_ids = [r["id"] for r in cur.fetchall()]
                for reg_id in registration_ids:
                    cur.execute("DELETE FROM payments WHERE registration_id=%s", (reg_id,))
                    cur.execute("DELETE FROM certificates WHERE registration_id=%s", (reg_id,))
                cur.execute("DELETE FROM payments WHERE event_id=%s", (event_id,))
                cur.execute("DELETE FROM certificates WHERE event_id=%s", (event_id,))
                cur.execute("DELETE FROM registrations WHERE event_id=%s", (event_id,))
                cur.execute("DELETE FROM notifications WHERE event_id=%s", (event_id,))
                cur.execute("DELETE FROM events WHERE id=%s", (event_id,))
            conn.commit()
            for file_url in files_to_remove: remove_local_upload(file_url)
            return jsonify({"message": "Event and related records deleted successfully."})
        finally:
            conn.close()

    @app.route("/api/events/<int:event_id>", methods=["GET"])
    @auth_required
    def get_event(current_user, event_id):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT e.*, NOW() AS server_now, u.username AS organizer_name, u.email AS organizer_email,
                           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registration_count
                    FROM events e
                    JOIN users u ON u.id = e.organizer_id
                    WHERE e.id = %s
                    """,
                    (event_id,),
                )
                ev = cur.fetchone()
                if not ev:
                    return jsonify({"error": "Event not found."}), 404

                cur.execute(
                    "SELECT * FROM registrations WHERE event_id = %s AND user_id = %s ORDER BY id DESC LIMIT 1",
                    (event_id, current_user["id"]),
                )
                my_reg = cur.fetchone()
            enriched = enrich_event(ev, current_user["id"])
            enriched["my_registration"] = serialize_dates(my_reg) if my_reg else None
            return jsonify({"event": enriched})
        finally:
            conn.close()

    @app.route("/api/events/<int:event_id>/status", methods=["PATCH"])
    @auth_required
    def update_event_status(current_user, event_id):
        data = request.get_json(silent=True) or {}
        new_status = (data.get("status") or "").strip().lower()
        new_event_date = (data.get("event_date") or "").strip()
        status_note = (data.get("status_note") or "").strip()

        if new_status not in ("active", "postponed", "cancelled"):
            return jsonify({"error": "Status must be active, postponed, or cancelled."}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT *, NOW() AS server_now FROM events WHERE id = %s", (event_id,))
                ev = cur.fetchone()
                if not ev:
                    return jsonify({"error": "Event not found."}), 404
                if ev["organizer_id"] != current_user["id"]:
                    return jsonify({"error": "Only the event organizer can update event status."}), 403

                updated_date = new_event_date or str(ev["event_date"])
                cur.execute(
                    "UPDATE events SET status=%s, event_date=%s, status_note=%s WHERE id=%s",
                    (new_status, updated_date, status_note, event_id),
                )

                # Notify all registered participants when postponed or cancelled
                if new_status in ("postponed", "cancelled"):
                    cur.execute(
                        "SELECT DISTINCT user_id FROM registrations WHERE event_id = %s",
                        (event_id,),
                    )
                    reg_users = cur.fetchall()
                    if new_status == "postponed":
                        title = f"Event Postponed: {ev['name']}"
                        msg = (
                            f"'{ev['name']}' has been postponed to {updated_date}."
                            + (f" Note: {status_note}" if status_note else "")
                        )
                    else:
                        title = f"Event Cancelled: {ev['name']}"
                        msg = (
                            f"'{ev['name']}' has been cancelled by the organizer."
                            + (f" Reason: {status_note}" if status_note else "")
                        )
                    for ru in reg_users:
                        cur.execute(
                            """
                            INSERT INTO notifications (user_id, event_id, type, title, message)
                            VALUES (%s, %s, %s, %s, %s)
                            """,
                            (ru["user_id"], event_id, new_status, title, msg),
                        )
            conn.commit()
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT e.*, NOW() AS server_now, u.username AS organizer_name FROM events e "
                    "JOIN users u ON u.id = e.organizer_id WHERE e.id = %s",
                    (event_id,),
                )
                updated_ev = cur.fetchone()
            return jsonify({"event": enrich_event(updated_ev, current_user["id"]), "message": f"Event marked as {new_status}."})
        finally:
            conn.close()

    # -------------------- Registration Routes --------------------
    @app.route("/api/events/<int:event_id>/register", methods=["POST"])
    @auth_required
    def register_for_event(current_user, event_id):
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        department = (data.get("department") or "").strip()
        year = (data.get("year") or "").strip()
        participating_events = data.get("participating_events")
        if isinstance(participating_events, list):
            participating_events_str = ", ".join(str(x).strip() for x in participating_events if str(x).strip())
        else:
            participating_events_str = (participating_events or "").strip()
        email = (data.get("email") or "").strip()
        contact = (data.get("contact") or "").strip()
        college_name = (data.get("college_name") or "").strip()
        team_name = (data.get("team_name") or "").strip()
        team_members = data.get("team_members") or []

        if not all([name, department, year, email, contact, college_name]):
            return jsonify(
                {"error": "Name, department, year, email, contact, and college name are required."}
            ), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM events WHERE id = %s", (event_id,))
                ev = cur.fetchone()
                if not ev:
                    return jsonify({"error": "Event not found."}), 404
                if ev["status"] == "cancelled":
                    return jsonify({"error": "This event has been cancelled."}), 400

                today = date.today().isoformat()
                reg_end = ev["reg_end_date"].isoformat() if isinstance(ev["reg_end_date"], date) else str(ev["reg_end_date"])
                reg_start = ev["reg_start_date"].isoformat() if isinstance(ev["reg_start_date"], date) else str(ev["reg_start_date"])
                if today > reg_end:
                    return jsonify({"error": "Registration ended."}), 400
                if today < reg_start:
                    return jsonify({"error": "Registration has not started yet."}), 400

                is_team = ev["participation_mode"] == "team"
                if is_team:
                    if not team_name:
                        return jsonify({"error": "Team name is required for team events."}), 400
                    if not isinstance(team_members, list) or len(team_members) == 0:
                        return jsonify({"error": "Team member details are required for team events."}), 400
                    for idx, m in enumerate(team_members, start=1):
                        if not (m.get("name") and m.get("email") and m.get("contact") and m.get("college_name")):
                            return jsonify(
                                {
                                    "error": f"Team member {idx} must include name, email, contact, and college name."
                                }
                            ), 400

                if not participating_events_str:
                    participating_events_str = ev["name"]

                needs_payment = float(ev.get("fee") or 0) > 0 or bool(ev.get("scanner_url")) or bool(ev.get("upi_id"))
                initial_pay_status = "pending" if needs_payment else "not_required"

                cur.execute(
                    """
                    INSERT INTO registrations
                    (event_id, user_id, name, department, year, participating_events,
                     email, contact, college_name, is_team, team_name, team_members_json, payment_status)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        event_id,
                        current_user["id"],
                        name,
                        department,
                        year,
                        participating_events_str,
                        email,
                        contact,
                        college_name,
                        is_team,
                        team_name,
                        json.dumps(team_members),
                        initial_pay_status,
                    ),
                )
                reg_id = cur.lastrowid

                cur.execute(
                    """
                    INSERT INTO payments (registration_id, event_id, user_id, amount, status)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        reg_id,
                        event_id,
                        current_user["id"],
                        float(ev.get("fee") or 0),
                        "pending" if needs_payment else "verified",
                    ),
                )
                pay_id = cur.lastrowid
            conn.commit()
            sync_event_reminders(conn, current_user["id"])
            return jsonify(
                {
                    "message": "Registered successfully!",
                    "registration_id": reg_id,
                    "payment_id": pay_id,
                    "needs_payment": needs_payment,
                }
            ), 201
        finally:
            conn.close()

    @app.route("/api/organizer/events", methods=["GET"])
    @auth_required
    def organizer_events(current_user):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT e.*, NOW() AS server_now,
                           (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registration_count,
                           (SELECT COUNT(*) FROM payments p WHERE p.event_id = e.id AND p.status = 'submitted') AS pending_verifications
                    FROM events e
                    WHERE e.organizer_id = %s
                    ORDER BY e.created_at DESC
                    """,
                    (current_user["id"],),
                )
                rows = cur.fetchall()
            return jsonify({"events": [enrich_event(r, current_user["id"]) for r in rows]})
        finally:
            conn.close()

    @app.route("/api/events/<int:event_id>/registrations", methods=["GET"])
    @auth_required
    def event_registrations(current_user, event_id):
        """Strictly organizer-only: view student registrations for their own event."""
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT *, NOW() AS server_now FROM events WHERE id = %s", (event_id,))
                ev = cur.fetchone()
                if not ev:
                    return jsonify({"error": "Event not found."}), 404
                if ev["organizer_id"] != current_user["id"]:
                    return jsonify(
                        {"error": "Access denied. Only the particular event organizer can view student registration details."}
                    ), 403

                cur.execute(
                    """
                    SELECT r.*, p.id AS payment_id, p.amount, p.transaction_ref, p.proof_url, p.status AS pay_status,
                           c.id AS certificate_id, c.certificate_code, c.award_type
                    FROM registrations r
                    LEFT JOIN payments p ON p.registration_id = r.id
                    LEFT JOIN certificates c ON c.registration_id = r.id
                    WHERE r.event_id = %s
                    ORDER BY r.created_at DESC
                    """,
                    (event_id,),
                )
                rows = cur.fetchall()
                result = []
                for row in rows:
                    item = serialize_dates(dict(row))
                    try:
                        item["team_members"] = json.loads(item.get("team_members_json") or "[]")
                    except Exception:
                        item["team_members"] = []
                    result.append(item)
            return jsonify({"event": enrich_event(ev, current_user["id"]), "registrations": result})
        finally:
            conn.close()

    # -------------------- Payments & Real-Time Module --------------------
    @app.route("/api/payments/my", methods=["GET"])
    @auth_required
    def my_payments(current_user):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT p.*, e.name AS event_name, e.scanner_url, e.upi_id, e.fee AS event_fee,
                           e.event_date, u.username AS organizer_name,
                           r.name AS participant_name, r.participating_events, r.team_name
                    FROM payments p
                    JOIN events e ON e.id = p.event_id
                    JOIN users u ON u.id = e.organizer_id
                    JOIN registrations r ON r.id = p.registration_id
                    WHERE p.user_id = %s
                    ORDER BY p.updated_at DESC
                    """,
                    (current_user["id"],),
                )
                rows = cur.fetchall()
            return jsonify({"payments": [serialize_dates(r) for r in rows]})
        finally:
            conn.close()

    @app.route("/api/payments/organizer", methods=["GET"])
    @auth_required
    def organizer_payments(current_user):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT p.*, e.name AS event_name, e.scanner_url, e.upi_id,
                           r.name AS participant_name, r.email AS participant_email,
                           r.college_name, r.contact
                    FROM payments p
                    JOIN events e ON e.id = p.event_id
                    JOIN registrations r ON r.id = p.registration_id
                    WHERE e.organizer_id = %s
                    ORDER BY p.updated_at DESC
                    """,
                    (current_user["id"],),
                )
                rows = cur.fetchall()
            return jsonify({"payments": [serialize_dates(r) for r in rows]})
        finally:
            conn.close()

    @app.route("/api/payments/<int:payment_id>/submit", methods=["POST"])
    @auth_required
    def submit_payment(current_user, payment_id):
        is_multipart = bool(request.content_type and "multipart/form-data" in request.content_type)
        data = request.form if is_multipart else (request.get_json(silent=True) or {})
        transaction_ref = (data.get("transaction_ref") or "").strip()
        if not transaction_ref:
            return jsonify({"error": "Transaction reference / UTR ID is required."}), 400

        proof_url = ""
        if is_multipart:
            proof_file = request.files.get("proof")
            if proof_file and proof_file.filename:
                try:
                    proof_url = save_uploaded_file(proof_file, "proofs")
                except ValueError as e:
                    return jsonify({"error": str(e)}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT p.*, e.organizer_id, e.name AS event_name
                    FROM payments p
                    JOIN events e ON e.id = p.event_id
                    WHERE p.id = %s
                    """,
                    (payment_id,),
                )
                pay = cur.fetchone()
                if not pay:
                    return jsonify({"error": "Payment record not found."}), 404
                if pay["user_id"] != current_user["id"]:
                    return jsonify({"error": "Unauthorized."}), 403

                cur.execute(
                    """
                    UPDATE payments
                    SET transaction_ref = %s,
                        proof_url = CASE WHEN %s != '' THEN %s ELSE proof_url END,
                        status = 'submitted'
                    WHERE id = %s
                    """,
                    (transaction_ref, proof_url, proof_url, payment_id),
                )
                cur.execute(
                    "UPDATE registrations SET payment_status = 'submitted' WHERE id = %s",
                    (pay["registration_id"],),
                )
                cur.execute(
                    """
                    INSERT INTO notifications (user_id, event_id, type, title, message)
                    VALUES (%s, %s, 'payment', %s, %s)
                    """,
                    (
                        pay["organizer_id"],
                        pay["event_id"],
                        f"Payment Submitted: {pay['event_name']}",
                        f"{current_user['username']} submitted payment ref {transaction_ref} for {pay['event_name']}.",
                    ),
                )
            conn.commit()
            return jsonify({"message": "Payment submitted! Awaiting organizer verification."})
        finally:
            conn.close()

    @app.route("/api/payments/<int:payment_id>/verify", methods=["PATCH"])
    @auth_required
    def verify_payment(current_user, payment_id):
        data = request.get_json(silent=True) or {}
        decision = (data.get("status") or "").strip().lower()
        if decision not in ("verified", "rejected"):
            return jsonify({"error": "Status must be verified or rejected."}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT p.*, e.organizer_id, e.name AS event_name
                    FROM payments p
                    JOIN events e ON e.id = p.event_id
                    WHERE p.id = %s
                    """,
                    (payment_id,),
                )
                pay = cur.fetchone()
                if not pay:
                    return jsonify({"error": "Payment not found."}), 404
                if pay["organizer_id"] != current_user["id"]:
                    return jsonify({"error": "Only the event organizer can verify payments."}), 403

                cur.execute("UPDATE payments SET status = %s WHERE id = %s", (decision, payment_id))
                reg_pay_status = "verified" if decision == "verified" else "pending"
                cur.execute(
                    "UPDATE registrations SET payment_status = %s WHERE id = %s",
                    (reg_pay_status, pay["registration_id"]),
                )
                cur.execute(
                    """
                    INSERT INTO notifications (user_id, event_id, type, title, message)
                    VALUES (%s, %s, 'payment', %s, %s)
                    """,
                    (
                        pay["user_id"],
                        pay["event_id"],
                        f"Payment {decision.title()}: {pay['event_name']}",
                        f"Your payment for '{pay['event_name']}' was {decision} by the organizer.",
                    ),
                )
            conn.commit()
            return jsonify({"message": f"Payment marked as {decision}."})
        finally:
            conn.close()

    @app.route("/api/payments/stream", methods=["GET"])
    @auth_required
    def payments_stream(current_user):
        """Real-time Server-Sent Events stream for live payment status & scanner updates."""

        @stream_with_context
        def event_stream():
            last_signature = None
            for _ in range(25):  # ~50s stream window, browser EventSource auto-reconnects
                conn = get_connection()
                try:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            SELECT p.id, p.status, p.transaction_ref, p.updated_at,
                                   e.name AS event_name, e.scanner_url, e.fee
                            FROM payments p
                            JOIN events e ON e.id = p.event_id
                            WHERE p.user_id = %s OR e.organizer_id = %s
                            ORDER BY p.updated_at DESC
                            """,
                            (current_user["id"], current_user["id"]),
                        )
                        rows = serialize_dates(cur.fetchall())
                finally:
                    conn.close()
                sig = json.dumps(rows, sort_keys=True)
                if sig != last_signature:
                    last_signature = sig
                    yield f"data: {json.dumps({'payments': rows, 'timestamp': datetime.now().isoformat()})}\n\n"
                else:
                    yield ": keepalive\n\n"
                time.sleep(2)

        return Response(event_stream(), mimetype="text/event-stream")

    # -------------------- Notifications Routes --------------------
    @app.route("/api/notifications", methods=["GET"])
    @auth_required
    def list_notifications(current_user):
        conn = get_connection()
        try:
            sync_event_reminders(conn, current_user["id"])
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT n.*, e.name AS event_name
                    FROM notifications n
                    LEFT JOIN events e ON e.id = n.event_id
                    WHERE n.user_id = %s
                    ORDER BY n.created_at DESC
                    """,
                    (current_user["id"],),
                )
                rows = cur.fetchall()
            unread = sum(1 for r in rows if not r["is_read"])
            return jsonify({"notifications": [serialize_dates(r) for r in rows], "unread_count": unread})
        finally:
            conn.close()

    @app.route("/api/notifications/<int:notif_id>/read", methods=["PATCH"])
    @auth_required
    def mark_notification_read(current_user, notif_id):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE notifications SET is_read = TRUE WHERE id = %s AND user_id = %s",
                    (notif_id, current_user["id"]),
                )
            conn.commit()
            return jsonify({"message": "Marked as read."})
        finally:
            conn.close()

    @app.route("/api/notifications/read-all", methods=["POST"])
    @auth_required
    def mark_all_notifications_read(current_user):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE notifications SET is_read = TRUE WHERE user_id = %s",
                    (current_user["id"],),
                )
            conn.commit()
            return jsonify({"message": "All notifications marked as read."})
        finally:
            conn.close()

    # -------------------- E-Certificates Routes --------------------
    @app.route("/api/events/<int:event_id>/certificates", methods=["POST"])
    @auth_required
    def generate_certificate(current_user, event_id):
        data = request.get_json(silent=True) or {}
        registration_id = data.get("registration_id")
        award_type = (data.get("award_type") or "Participant").strip()
        remarks = (data.get("remarks") or "").strip()

        if not registration_id:
            return jsonify({"error": "registration_id is required."}), 400
        if award_type not in ALLOWED_AWARDS:
            return jsonify({"error": f"Invalid award type. Choose one of {sorted(ALLOWED_AWARDS)}."}), 400

        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT *, NOW() AS server_now FROM events WHERE id = %s", (event_id,))
                ev = cur.fetchone()
                if not ev:
                    return jsonify({"error": "Event not found."}), 404
                if ev["organizer_id"] != current_user["id"]:
                    return jsonify({"error": "Only the event organizer can generate e-certificates."}), 403

                cur.execute(
                    "SELECT * FROM registrations WHERE id = %s AND event_id = %s",
                    (registration_id, event_id),
                )
                reg = cur.fetchone()
                if not reg:
                    return jsonify({"error": "Registration not found for this event."}), 404

                cur.execute("SELECT id FROM certificates WHERE registration_id = %s", (registration_id,))
                existing = cur.fetchone()
                if existing:
                    cur.execute(
                        """
                        UPDATE certificates
                        SET award_type = %s, remarks = %s, issued_at = CURRENT_TIMESTAMP
                        WHERE id = %s
                        """,
                        (award_type, remarks, existing["id"]),
                    )
                    cert_id = existing["id"]
                else:
                    cert_code = f"CERT-{datetime.now().year}-{uuid.uuid4().hex[:8].upper()}"
                    cur.execute(
                        """
                        INSERT INTO certificates
                        (certificate_code, event_id, registration_id, user_id, organizer_id,
                         recipient_name, college_name, department, award_type, remarks)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            cert_code,
                            event_id,
                            registration_id,
                            reg["user_id"],
                            current_user["id"],
                            reg["name"],
                            reg["college_name"],
                            reg["department"],
                            award_type,
                            remarks,
                        ),
                    )
                    cert_id = cur.lastrowid

                cur.execute(
                    """
                    INSERT INTO notifications (user_id, event_id, type, title, message)
                    VALUES (%s, %s, 'certificate', %s, %s)
                    """,
                    (
                        reg["user_id"],
                        event_id,
                        f"E-Certificate Uploaded: {ev['name']}",
                        f"Your e-certificate ({award_type}) for '{ev['name']}' has been uploaded by the organizer.",
                    ),
                )
            conn.commit()
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT c.*, e.name AS event_name, e.event_date, e.category, u.username AS organizer_name
                    FROM certificates c
                    JOIN events e ON e.id = c.event_id
                    JOIN users u ON u.id = c.organizer_id
                    WHERE c.id = %s
                    """,
                    (cert_id,),
                )
                cert = cur.fetchone()
            return jsonify({"certificate": serialize_dates(cert), "message": "E-Certificate generated and uploaded!"}), 201
        finally:
            conn.close()

    @app.route("/api/events/<int:event_id>/certificates", methods=["GET"])
    @auth_required
    def list_event_certificates(current_user, event_id):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT organizer_id FROM events WHERE id = %s", (event_id,))
                ev = cur.fetchone()
                if not ev:
                    return jsonify({"error": "Event not found."}), 404
                if ev["organizer_id"] != current_user["id"]:
                    return jsonify({"error": "Only the event organizer can view generated event certificates."}), 403

                cur.execute(
                    """
                    SELECT c.*, e.name AS event_name, e.event_date, e.category, u.username AS organizer_name
                    FROM certificates c
                    JOIN events e ON e.id = c.event_id
                    JOIN users u ON u.id = c.organizer_id
                    WHERE c.event_id = %s
                    ORDER BY c.issued_at DESC
                    """,
                    (event_id,),
                )
                rows = cur.fetchall()
            return jsonify({"certificates": [serialize_dates(r) for r in rows]})
        finally:
            conn.close()

    @app.route("/api/certificates/my", methods=["GET"])
    @auth_required
    def my_certificates(current_user):
        conn = get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT c.*, e.name AS event_name, e.event_date, e.category, u.username AS organizer_name
                    FROM certificates c
                    JOIN events e ON e.id = c.event_id
                    JOIN users u ON u.id = c.organizer_id
                    WHERE c.user_id = %s
                    ORDER BY c.issued_at DESC
                    """,
                    (current_user["id"],),
                )
                rows = cur.fetchall()
            return jsonify({"certificates": [serialize_dates(r) for r in rows]})
        finally:
            conn.close()

    return app


if __name__ == "__main__":
    application = create_app(initialize_database=True)
    application.run(host="127.0.0.1", port=5000, debug=True, threaded=True)
