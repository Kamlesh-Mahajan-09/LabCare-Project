# LabCare - Database folder

The live SQLite database and its schema are created and managed by the backend:

- `backend/database/schema.sql`  – the relational schema (structure only)
- `backend/database/init.js`     – first-run initialiser (creates an EMPTY database)
- `backend/database/database.js` – shared connection
- `backend/database/backups/`    – administrator backups (never web-served)

Running `node backend/database/init.js` produces `backend/database/labcare.db`
containing **zero computers and zero monitoring rows**. The system populates itself
only from real LabCare Agents.

```
cd backend
node database/init.js
```
