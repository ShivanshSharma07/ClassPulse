# ClassPulse — Real-Time Classroom Engagement & Learning Analytics System

> **B.Tech Computer Science and Engineering — Semester Project**  
> **Course**: GSS302: Web Development Fundamentals (HTML5, CSS3, Vanilla JavaScript)  
> **Backend**: Node.js & Express.js REST API  
> **Database Engine**: MySQL 8.0 (`classpulse_db`)

---

## 1. Abstract & Problem Statement

In academic environments, assessing student comprehension and maintaining consistent lecture participation is difficult. Manual roll calls are prone to proxy marking, conceptual questions during lectures are answered by only a vocal minority, and academic coordinators lack real-time visibility into students at risk of missing the mandatory **75% attendance requirement**.

**ClassPulse** is a full-stack web application built with core web standards (**HTML5**, **CSS3**, and **Vanilla ES6+ JavaScript**) backed by a **Node.js / Express.js** REST API and **MySQL 8.0**. It provides instructors with lecture scheduling and lifecycle controls, one-click and batch attendance recording, live multiple-choice polls with real-time vote bars, a structured doubt resolution hub, and automated 75% attendance compliance analytics.

---

## 2. GSS302 Syllabus Coverage & Mapping

| Syllabus Module | Concepts Covered | Implementation in ClassPulse |
| :--- | :--- | :--- |
| **HTML5 Fundamentals** | Semantic layout, metadata, tables, accessible forms | `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<footer>`, `<thead>`/`<tbody>`, form inputs (`email`, `password`, `datetime-local`, `select`, `textarea`) |
| **CSS3 & Responsive Design** | Box model, custom properties, Flexbox, CSS Grid, media queries | `frontend/assets/css/styles.css`, `dashboard.css`, `responsive.css` with custom design tokens, tabular numeric metrics, focus rings, and mobile slide-out navigation |
| **Vanilla JavaScript (ES6+)** | DOM manipulation, safe rendering, event handling, REST Fetch API | `app.js`, `auth.js`, `dashboard.js`, `attendance.js`, `polls.js`, `doubts.js`, `profile.js` using `textContent`, `escapeHtml`, JWT headers, and live `GET /api/health` checks |

---

## 3. Architecture & Technology Stack

- **Frontend**: Plain **HTML5**, **CSS3**, and **Vanilla JavaScript (ES6+)** — zero frontend frameworks.
- **Backend**: **Node.js** & **Express.js** modular MVC architecture (`server.js`, `backend/config/database.js`, `backend/src/services/dataService.js`, controllers, routes, middleware).
- **Database**: **MySQL 8.0** via `mysql2/promise` connection pooling with parameterized prepared statements, foreign keys, composite unique constraints, and transactions (`database/schema.sql`, `database/seed.sql`).
- **Security**: `bcryptjs` password hashing, JWT authentication with server-side role enforcement, restricted CORS policy, hardened HTTP headers, and strict request validation.
- **Honest Health Reporting**: `GET /api/health` runs a live `SELECT 1` ping against MySQL and reports real `Connected` or `Disconnected` status without exposing credentials or internal host configuration. When MySQL is offline in a local sandbox, an automatic in-memory fallback keeps the application testable while honestly displaying `Disconnected` for MySQL.

---

## 4. Folder Structure

```text
ClassPulse/
├── frontend/
│   ├── index.html                        # Landing page & live Project/System Status bar
│   ├── login.html                        # Academic sign in & Viva demo switcher
│   ├── register.html                     # Student self-enrollment
│   ├── teacher-dashboard.html            # Faculty command center & risk analytics
│   ├── student-dashboard.html            # Student portal & compliance tracker
│   ├── attendance.html                   # Faculty roster & student personal log
│   ├── polls.html                        # Live interactive classroom polls
│   ├── doubts.html                       # Session Q&A & faculty resolution board
│   ├── profile.html                      # Account identity & settings
│   └── assets/
│       ├── css/
│       │   ├── styles.css                # Design tokens, status bar, forms, buttons
│       │   ├── dashboard.css             # Portal sidebar, cards, tables, polls, doubts
│       │   └── responsive.css            # Tablet & mobile layout + drawer rules
│       ├── img/                          # SVG lecture banner & persona avatars
│       └── js/
│           ├── app.js                    # API client, live health checker, toasts, nav
│           ├── auth.js                   # Login & registration form validation
│           ├── dashboard.js              # Teacher & student dashboard controllers
│           ├── attendance.js             # Roster actions, search, student timeline
│           ├── polls.js                  # Poll creation, voting, vote bars
│           ├── doubts.js                 # XSS-safe Q&A feed & filter persistence
│           └── profile.js                # Authoritative /api/auth/me & profile updates
├── backend/
│   ├── config/
│   │   └── database.js                   # MySQL 8.0 connection pool, SELECT 1 ping & transactions
│   └── src/
│       ├── config/
│       │   └── db.js                     # Compatibility re-export of backend/config/database.js
│       ├── controllers/                  # Auth, sessions, attendance, polls, doubts, quizzes, analytics
│       ├── middleware/                   # JWT auth, role checks & centralized error handler
│       ├── routes/                       # Express REST routers (/api/*)
│       ├── services/
│       │   └── dataService.js            # Parameterized MySQL 8.0 CRUD + fallback layer
│       └── store/
│           └── classpulseStore.js        # Standalone fallback store when MySQL is unavailable
├── database/
│   ├── schema.sql                        # Complete idempotent MySQL 8.0 schema (9 tables)
│   ├── seed.sql                          # Verified sample data (valid bcrypt hashes)
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   └── 002_add_quizzes_and_indexes.sql
│   └── seeds/
│       └── seed.sql
├── api/
│   └── index.js                          # Vercel serverless entry point
├── tests/
│   └── api.test.js                       # Automated API test suite (Node test runner)
├── server.js                             # Main Express server
├── package.json                          # Dependencies & npm scripts
├── vercel.json                           # Vercel routing configuration
├── .env.example                          # Environment variable template (safe placeholders)
├── .gitignore                            # Git exclusions
└── README.md                             # Project documentation & setup guide
```

---

## 5. MySQL 8.0 Database Setup Instructions

1. Ensure **MySQL Server 8.0+** is installed and running locally (default `localhost:3306`).
2. Copy the environment template and update your local MySQL credentials:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set `DB_HOST`, `DB_PORT`, `DB_NAME=classpulse_db`, `DB_USER`, `DB_PASSWORD`, and a strong `JWT_SECRET`.
3. Import the complete schema and verified seed dataset:
   ```bash
   mysql -u root -p < database/schema.sql
   mysql -u root -p < database/seed.sql
   ```
   *(Windows PowerShell alternative)*:
   ```powershell
   Get-Content database/schema.sql | mysql -u root -p
   Get-Content database/seed.sql | mysql -u root -p
   ```

---

## 6. Installation & Execution Commands

```bash
# 1. Install dependencies
npm install

# 2. Verify syntax lint
npm run lint

# 3. Start the server (runs on http://localhost:3000)
npm start

# 4. Run automated API tests (in a second terminal while server is running)
npm test
```

Open `http://localhost:3000` in your browser. The **Project & System Status** bar at the top of the landing page calls `GET /api/health` and displays real Backend and MySQL Database connectivity.

---

## 7. Faculty Viva Demonstration Accounts

All pre-seeded demonstration accounts use password: **`Password@123`**

| Persona | Role | Email | Purpose |
| :--- | :--- | :--- | :--- |
| **Dr. Rajesh Sharma** | Teacher | `rajesh.sharma@college.edu` | Schedule lectures, update session status, mark attendance, launch polls, resolve doubts |
| **Priya Patel** | Student | `priya.patel@student.edu` | High-attendance student (>90%), poll voting, submitting doubts |
| **Rahul Verma** | Student | `rahul.verma@student.edu` | Enrolled student testing duplicate-vote protection & attendance log |
| **Aarav Mehta** | Student | `aarav.mehta@student.edu` | Demonstrates `< 75%` attendance risk alert monitoring |
