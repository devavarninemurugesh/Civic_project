# CivicFix — Streamlit Edition

Standalone Python/Streamlit version of **CivicFix** ready to run locally or deploy on **Streamlit Community Cloud**.

## Files
- `app.py` — Multi-role Streamlit UI (Citizen, Worker, Admin)
- `db.py` — SQLite schema, password hashing (`pbkdf2_hmac`), uploads, and seed data
- `workflow.py` — SLA deadlines, transition rules, map coordinates, and UI helpers
- `requirements.txt` — Python dependencies for Streamlit Community Cloud
- `.streamlit/config.toml` — Theme and server settings

## Run Locally
```bash
cd streamlit_app
pip install -r requirements.txt
streamlit run app.py
```

## Deploy to Streamlit Community Cloud
1. Commit and push the `streamlit_app/` folder (and updated `.gitignore`) to GitHub (`devavarninemurugesh/Civic_project`).
2. Go to [share.streamlit.io](https://share.streamlit.io) and sign in with GitHub.
3. Click **Create app** / **New app** and select:
   - **Repository**: `devavarninemurugesh/Civic_project`
   - **Branch**: `main`
   - **Main file path**: `streamlit_app/app.py`
4. Click **Deploy**.

## Demo Accounts
| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `admin@civicfix.local` | `Admin@1234` |
| Worker | `ravi.worker@civicfix.local` | `Worker@1234` |
| Worker | `meena.worker@civicfix.local` | `Worker@1234` |
| Worker | `arjun.worker@civicfix.local` | `Worker@1234` |
| Citizen | `ananya.citizen@civicfix.local` | `Citizen@1234` |
| Citizen | `karthik.citizen@civicfix.local` | `Citizen@1234` |
| Citizen | `priya.citizen@civicfix.local` | `Citizen@1234` |

> **Note:** Streamlit Community Cloud uses ephemeral local storage. Data stored in `civicfix.db` and uploaded images in `uploads/` persist while the container is running, and re-seed automatically after a cold rebuild/restart.
