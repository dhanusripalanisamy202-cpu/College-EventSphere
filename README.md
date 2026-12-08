# EventSphere — Campus Event Management Portal

Full-stack Event Management System built with **React + Tailwind CSS** (frontend), **Python + Flask** (backend), and **MySQL** (database).

## Setup & Run

### 1. Configure MySQL
1. Copy `backend/.env.example` to `backend/.env`:
   ```env
   FLASK_SECRET_KEY=your-secret-key
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=YOUR_MYSQL_ROOT_PASSWORD
   MYSQL_DB=event_portal
   ```
2. On startup, the Flask backend automatically runs `backend/schema.sql` to create the `event_portal` database and all tables (`users`, `password_resets`, `events`, `registrations`, `payments`, `certificates`, `notifications`).

### 2. Start Flask Backend
```powershell
cd backend
pip install -r requirements.txt
python app.py
```
Backend runs at `http://127.0.0.1:5000`.

### 3. Start React + Tailwind Frontend
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Frontend runs at `http://localhost:5173` (proxying `/api` and `/uploads` to Flask on port `5000`).


## Event editing and organizer controls
- Event creators can edit their event for **10 minutes after publishing**. The backend calculates the remaining time with MySQL `NOW()` and rejects expired edits with HTTP 403.
- Open an event and use **Edit Event** in Organizer Controls to update its details and replace/remove its poster or replace its payment QR image.
- Only the event creator can delete the poster or the full event. Full deletion also removes related registrations, payments, certificates and notifications, plus the local poster/scanner files.
- Organizer controls show the edit countdown and a confirmation dialog that displays the current registration count before event deletion.

## Run API tests
From the `backend` folder, after installing the backend requirements:
```powershell
python -m unittest discover -s tests -v
```
