import os
import re
import sqlite3
import sys
import unittest
from datetime import date, timedelta
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import app as app_module  # noqa: E402


class FakeMySQLCursor:
    """Translates simple MySQL SQL statements to SQLite for isolated API unit tests."""

    def __init__(self, conn):
        self._conn = conn
        self._cur = conn.cursor()
        self.lastrowid = None

    def _translate(self, sql, params):
        s = sql.replace("%s", "?")
        s = re.sub(r"INSERT\s+IGNORE\s+INTO", "INSERT OR IGNORE INTO", s, flags=re.IGNORECASE)
        s = re.sub(r"\bNOW\(\)", "CURRENT_TIMESTAMP", s, flags=re.IGNORECASE)
        return s, params or ()

    def execute(self, sql, params=None):
        s, p = self._translate(sql, params)
        self._cur.execute(s, p)
        self.lastrowid = self._cur.lastrowid

    def fetchone(self):
        row = self._cur.fetchone()
        return dict(row) if row is not None else None

    def fetchall(self):
        return [dict(r) for r in self._cur.fetchall()]

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self._cur.close()


class FakeMySQLConnection:
    def __init__(self, sqlite_conn):
        self._conn = sqlite_conn

    def cursor(self):
        return FakeMySQLCursor(self._conn)

    def commit(self):
        self._conn.commit()

    def close(self):
        pass


SQLITE_SCHEMA = """
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    college TEXT DEFAULT '',
    department TEXT DEFAULT '',
    year TEXT DEFAULT '',
    contact TEXT DEFAULT '',
    profile_logo TEXT DEFAULT '',
    notify_reminders INTEGER DEFAULT 1,
    notify_updates INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizer_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    poster_url TEXT DEFAULT '',
    description TEXT NOT NULL,
    rules TEXT NOT NULL,
    category TEXT NOT NULL,
    participation_mode TEXT NOT NULL DEFAULT 'individual',
    sub_events TEXT DEFAULT '',
    reg_start_date TEXT NOT NULL,
    reg_end_date TEXT NOT NULL,
    event_date TEXT NOT NULL,
    scanner_url TEXT DEFAULT '',
    upi_id TEXT DEFAULT '',
    fee REAL DEFAULT 0.0,
    status TEXT NOT NULL DEFAULT 'active',
    status_note TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    year TEXT NOT NULL,
    participating_events TEXT NOT NULL,
    email TEXT NOT NULL,
    contact TEXT NOT NULL,
    college_name TEXT NOT NULL,
    is_team INTEGER DEFAULT 0,
    team_name TEXT DEFAULT '',
    team_members_json TEXT,
    payment_status TEXT DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    amount REAL DEFAULT 0.0,
    transaction_ref TEXT DEFAULT '',
    proof_url TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE certificates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    certificate_code TEXT NOT NULL UNIQUE,
    event_id INTEGER NOT NULL,
    registration_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    organizer_id INTEGER NOT NULL,
    recipient_name TEXT NOT NULL,
    college_name TEXT DEFAULT '',
    department TEXT DEFAULT '',
    award_type TEXT NOT NULL DEFAULT 'Participant',
    remarks TEXT DEFAULT '',
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_id INTEGER NULL,
    type TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    unique_key TEXT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
"""


class EventPortalAPITests(unittest.TestCase):
    def setUp(self):
        self.sqlite_conn = sqlite3.connect(":memory:", detect_types=sqlite3.PARSE_DECLTYPES)
        self.sqlite_conn.row_factory = sqlite3.Row
        self.sqlite_conn.executescript(SQLITE_SCHEMA)
        self.patcher = patch.object(
            app_module,
            "get_connection",
            side_effect=lambda include_db=True: FakeMySQLConnection(self.sqlite_conn),
        )
        self.patcher.start()
        flask_app = app_module.create_app(initialize_database=False)
        flask_app.config["TESTING"] = True
        self.client = flask_app.test_client()

    def tearDown(self):
        self.patcher.stop()
        self.sqlite_conn.close()

    def register_user(self, username, email, password="password123"):
        resp = self.client.post(
            "/api/auth/register",
            json={"username": username, "email": email, "password": password},
        )
        self.assertEqual(resp.status_code, 201, resp.get_json())
        return resp.get_json()

    def test_auth_protection_and_password_reset(self):
        self.assertEqual(self.client.get("/api/events").status_code, 401)
        self.assertEqual(self.client.get("/api/notifications").status_code, 401)
        self.assertEqual(self.client.get("/api/certificates/my").status_code, 401)

        reg = self.register_user("Alice", "alice@college.edu")
        self.assertTrue(reg["token"])

        forgot = self.client.post("/api/auth/forgot-password", json={"email": "alice@college.edu"})
        self.assertEqual(forgot.status_code, 200)
        otp = forgot.get_json()["dev_otp"]

        reset = self.client.post(
            "/api/auth/reset-password",
            json={"email": "alice@college.edu", "otp": otp, "new_password": "newpass456"},
        )
        self.assertEqual(reset.status_code, 200)

        login_resp = self.client.post(
            "/api/auth/login",
            json={"email": "alice@college.edu", "password": "newpass456"},
        )
        self.assertEqual(login_resp.status_code, 200)

    def test_profile_and_event_filtering_and_deadline(self):
        org = self.register_user("Organizer", "org@college.edu")
        org_headers = {"Authorization": f"Bearer {org['token']}"}

        prof = self.client.put(
            "/api/profile",
            headers=org_headers,
            json={
                "username": "Org Lead",
                "email": "org@college.edu",
                "college": "MIT",
                "department": "CSE",
                "year": "4th Year",
                "contact": "9876543210",
            },
        )
        self.assertEqual(prof.status_code, 200)
        self.assertEqual(prof.get_json()["user"]["college"], "MIT")

        today = date.today()
        ev1 = self.client.post(
            "/api/events",
            headers=org_headers,
            json={
                "name": "AI Hackathon",
                "description": "Build AI apps",
                "rules": "Original code only",
                "category": "Technology",
                "participation_mode": "team",
                "reg_start_date": (today - timedelta(days=2)).isoformat(),
                "reg_end_date": (today + timedelta(days=1)).isoformat(),
                "event_date": (today + timedelta(days=2)).isoformat(),
                "upi_id": "org@upi",
                "fee": 250,
            },
        )
        self.assertEqual(ev1.status_code, 201)

        ev2 = self.client.post(
            "/api/events",
            headers=org_headers,
            json={
                "name": "Annual Cricket",
                "description": "Inter-college cricket",
                "rules": "11 players",
                "category": "Sports",
                "participation_mode": "individual",
                "reg_start_date": (today - timedelta(days=10)).isoformat(),
                "reg_end_date": (today - timedelta(days=1)).isoformat(),
                "event_date": (today + timedelta(days=5)).isoformat(),
            },
        )
        self.assertEqual(ev2.status_code, 201)
        ev2_id = ev2.get_json()["event"]["id"]

        tech_list = self.client.get("/api/events?category=Technology", headers=org_headers).get_json()["events"]
        self.assertEqual(len(tech_list), 1)
        self.assertEqual(tech_list[0]["name"], "AI Hackathon")

        ev2_detail = self.client.get(f"/api/events/{ev2_id}", headers=org_headers).get_json()["event"]
        self.assertTrue(ev2_detail["is_registration_ended"])

        stu = self.register_user("Bob", "bob@college.edu")
        stu_headers = {"Authorization": f"Bearer {stu['token']}"}
        reg_ended_resp = self.client.post(
            f"/api/events/{ev2_id}/register",
            headers=stu_headers,
            json={
                "name": "Bob",
                "department": "ECE",
                "year": "2nd Year",
                "participating_events": "Annual Cricket",
                "email": "bob@college.edu",
                "contact": "9999999999",
                "college_name": "ABC College",
            },
        )
        self.assertEqual(reg_ended_resp.status_code, 400)
        self.assertIn("ended", reg_ended_resp.get_json()["error"].lower())

    def test_team_registration_organizer_only_view_payments_certs_and_notifications(self):
        org = self.register_user("OrgOne", "org1@college.edu")
        other_org = self.register_user("OrgTwo", "org2@college.edu")
        student = self.register_user("Student", "student@college.edu")

        org_h = {"Authorization": f"Bearer {org['token']}"}
        other_h = {"Authorization": f"Bearer {other_org['token']}"}
        stu_h = {"Authorization": f"Bearer {student['token']}"}

        today = date.today()
        ev_resp = self.client.post(
            "/api/events",
            headers=org_h,
            json={
                "name": "RoboWars",
                "description": "Team robotics competition",
                "rules": "Max 4 members",
                "category": "Technology",
                "participation_mode": "team",
                "reg_start_date": (today - timedelta(days=1)).isoformat(),
                "reg_end_date": (today + timedelta(days=1)).isoformat(),
                "event_date": (today + timedelta(days=2)).isoformat(),
                "upi_id": "robowars@upi",
                "fee": 500,
            },
        )
        ev_id = ev_resp.get_json()["event"]["id"]

        reg_resp = self.client.post(
            f"/api/events/{ev_id}/register",
            headers=stu_h,
            json={
                "name": "Student Lead",
                "department": "MECH",
                "year": "3rd Year",
                "participating_events": ["RoboWars", "Line Follower"],
                "email": "student@college.edu",
                "contact": "9123456780",
                "college_name": "NIT",
                "team_name": "CyberBots",
                "team_members": [
                    {
                        "name": "Teammate A",
                        "email": "a@college.edu",
                        "contact": "9000000001",
                        "college_name": "NIT",
                    }
                ],
            },
        )
        self.assertEqual(reg_resp.status_code, 201)
        reg_data = reg_resp.get_json()
        self.assertTrue(reg_data["needs_payment"])

        self.assertEqual(self.client.get(f"/api/events/{ev_id}/registrations", headers=other_h).status_code, 403)
        self.assertEqual(self.client.get(f"/api/events/{ev_id}/registrations", headers=stu_h).status_code, 403)

        org_view = self.client.get(f"/api/events/{ev_id}/registrations", headers=org_h)
        self.assertEqual(org_view.status_code, 200)
        regs = org_view.get_json()["registrations"]
        self.assertEqual(len(regs), 1)
        self.assertEqual(regs[0]["team_name"], "CyberBots")

        pay_submit = self.client.post(
            f"/api/payments/{reg_data['payment_id']}/submit",
            headers=stu_h,
            json={"transaction_ref": "UTR12345678"},
        )
        self.assertEqual(pay_submit.status_code, 200)

        pay_verify = self.client.patch(
            f"/api/payments/{reg_data['payment_id']}/verify",
            headers=org_h,
            json={"status": "verified"},
        )
        self.assertEqual(pay_verify.status_code, 200)

        cert_resp = self.client.post(
            f"/api/events/{ev_id}/certificates",
            headers=org_h,
            json={
                "registration_id": reg_data["registration_id"],
                "award_type": "1st Prize Winner",
                "remarks": "Outstanding robot design",
            },
        )
        self.assertEqual(cert_resp.status_code, 201)

        my_certs = self.client.get("/api/certificates/my", headers=stu_h).get_json()["certificates"]
        self.assertEqual(len(my_certs), 1)
        self.assertEqual(my_certs[0]["award_type"], "1st Prize Winner")

        postpone = self.client.patch(
            f"/api/events/{ev_id}/status",
            headers=org_h,
            json={"status": "postponed", "status_note": "Moved to main auditorium"},
        )
        self.assertEqual(postpone.status_code, 200)

        notifs = self.client.get("/api/notifications", headers=stu_h).get_json()["notifications"]
        notif_types = {n["type"] for n in notifs}
        self.assertIn("reminder_2d", notif_types)
        self.assertIn("certificate", notif_types)
        self.assertIn("postponed", notif_types)
        self.assertIn("payment", notif_types)


    def _make_event_for_edit_tests(self, headers):
        today = date.today()
        response = self.client.post("/api/events", headers=headers, json={
            "name": "Editable Meetup", "description": "Initial description", "rules": "Be kind",
            "category": "Technology", "participation_mode": "individual",
            "reg_start_date": today.isoformat(), "reg_end_date": (today + timedelta(days=5)).isoformat(),
            "event_date": (today + timedelta(days=6)).isoformat(), "fee": 0, "upi_id": "host@upi"
        })
        self.assertEqual(response.status_code, 201, response.get_json())
        return response.get_json()["event"]["id"]

    def test_event_edit_window_permissions_poster_and_full_delete(self):
        organizer = self.register_user("EditOwner", "editowner@college.edu")
        other = self.register_user("OtherUser", "otheruser@college.edu")
        owner_headers = {"Authorization": f"Bearer {organizer['token']}"}
        other_headers = {"Authorization": f"Bearer {other['token']}"}
        event_id = self._make_event_for_edit_tests(owner_headers)

        payload = {"name": "Updated Meetup", "description": "Updated details", "rules": "Bring ID",
                   "category": "Education", "participation_mode": "team", "sub_events": "Quiz, Talk",
                   "reg_start_date": date.today().isoformat(),
                   "reg_end_date": (date.today() + timedelta(days=8)).isoformat(),
                   "event_date": (date.today() + timedelta(days=9)).isoformat(), "fee": "25", "upi_id": "new@upi"}
        denied = self.client.put(f"/api/events/{event_id}", headers=other_headers, json=payload)
        self.assertEqual(denied.status_code, 403)

        updated = self.client.put(f"/api/events/{event_id}", headers=owner_headers, json=payload)
        self.assertEqual(updated.status_code, 200, updated.get_json())
        self.assertEqual(updated.get_json()["event"]["name"], "Updated Meetup")
        self.assertEqual(updated.get_json()["event"]["participation_mode"], "team")

        self.sqlite_conn.execute("UPDATE events SET created_at = datetime('now', '-11 minutes') WHERE id = ?", (event_id,))
        self.sqlite_conn.commit()
        expired = self.client.put(f"/api/events/{event_id}", headers=owner_headers, json=payload)
        self.assertEqual(expired.status_code, 403)

        # Poster endpoint is organizer-only and removes the local file as well as the DB URL.
        poster_name = "unit_test_poster.png"
        poster_path = os.path.join(app_module.UPLOAD_DIRS["posters"], poster_name)
        with open(poster_path, "wb") as poster_file: poster_file.write(b"test-image")
        self.sqlite_conn.execute("UPDATE events SET poster_url = ? WHERE id = ?", (f"/uploads/posters/{poster_name}", event_id))
        self.sqlite_conn.commit()
        self.assertEqual(self.client.delete(f"/api/events/{event_id}/poster", headers=other_headers).status_code, 403)
        poster_deleted = self.client.delete(f"/api/events/{event_id}/poster", headers=owner_headers)
        self.assertEqual(poster_deleted.status_code, 200)
        self.assertFalse(os.path.exists(poster_path))
        self.assertEqual(self.sqlite_conn.execute("SELECT poster_url FROM events WHERE id=?", (event_id,)).fetchone()[0], "")

        # Seed child records and verify the event deletion cleans them up too.
        owner_id = self.sqlite_conn.execute("SELECT id FROM users WHERE email=?", ("editowner@college.edu",)).fetchone()[0]
        student_id = self.sqlite_conn.execute("SELECT id FROM users WHERE email=?", ("otheruser@college.edu",)).fetchone()[0]
        self.sqlite_conn.execute("""INSERT INTO registrations
            (event_id,user_id,name,department,year,participating_events,email,contact,college_name)
            VALUES (?,?,?,?,?,?,?,?,?)""",
            (event_id, student_id, "Student", "CSE", "2nd", "Quiz", "otheruser@college.edu", "9000000000", "College"))
        registration_id = self.sqlite_conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        self.sqlite_conn.execute("INSERT INTO payments (registration_id,event_id,user_id) VALUES (?,?,?)", (registration_id,event_id,student_id))
        self.sqlite_conn.execute("""INSERT INTO certificates
            (certificate_code,event_id,registration_id,user_id,organizer_id,recipient_name,award_type)
            VALUES (?,?,?,?,?,?,?)""", ("TEST-CERT-1",event_id,registration_id,student_id,owner_id,"Student","Participant"))
        self.sqlite_conn.execute("INSERT INTO notifications (user_id,event_id,type,title,message) VALUES (?,?,?,?,?)", (student_id,event_id,"general","Event update","Test"))
        self.sqlite_conn.commit()

        self.assertEqual(self.client.delete(f"/api/events/{event_id}", headers=other_headers).status_code, 403)
        deleted = self.client.delete(f"/api/events/{event_id}", headers=owner_headers)
        self.assertEqual(deleted.status_code, 200, deleted.get_json())
        self.assertIsNone(self.sqlite_conn.execute("SELECT id FROM events WHERE id=?", (event_id,)).fetchone())
        for table in ("registrations", "payments", "certificates", "notifications"):
            self.assertEqual(self.sqlite_conn.execute(f"SELECT COUNT(*) FROM {table} WHERE event_id=?", (event_id,)).fetchone()[0], 0)



if __name__ == "__main__":
    unittest.main()
