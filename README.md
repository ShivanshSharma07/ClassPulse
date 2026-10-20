# ClassPulse — Real-Time Classroom Engagement & Learning Analytics System

> **B.Tech Computer Science and Engineering — Semester Project**  
> **Course**: GSS302: Web Development Fundamentals (HTML5, CSS3, Vanilla JavaScript)  
> **Backend**: Node.js & Express.js REST API  
> **Database Engine**: MySQL 8.0 (`classpulse_db`)

[![Tests Passing](https://img.shields.io/badge/API%20Tests-14%2F14%20Passing-10b981)](./tests/api.test.js)
[![HTML5](https://img.shields.io/badge/Frontend-HTML5%20%2F%20Semantic-e34f26)](./frontend/)
[![CSS3](https://img.shields.io/badge/Styling-Pure%20CSS3%20Responsive-1572b6)](./frontend/assets/css/)
[![JavaScript](https://img.shields.io/badge/Logic-Vanilla%20JS%20(ES6%2B)-f7df1e)](./frontend/assets/js/)
[![Database](https://img.shields.io/badge/Database-MySQL%208.0-00758f)](./database/migrations/)

---

## 1. Abstract & Problem Statement

In academic environments, assessing student comprehension and maintaining consistent lecture participation is difficult. Manual roll calls are prone to proxy marking, conceptual questions during lectures are answered by only a vocal minority, and academic coordinators lack real-time visibility into students at risk of missing the mandatory **75% attendance criteria**.

**ClassPulse** is a lightweight, responsive web application engineered to solve these challenges using core web standards (**HTML5**, **CSS3**, and **Vanilla JavaScript**). It provides instructors with one-click attendance recording, live multiple-choice polls with instant percentage bar charts, a structured doubt moderation hub, and automated attendance compliance calculations.

---

## 2. GSS302 Syllabus Coverage & Mapping

This project explicitly demonstrates all major competencies outlined in the university Web Development Fundamentals syllabus:

| Syllabus Module | Concepts Taught | Concrete Implementation in ClassPulse |
| :--- | :--- | :--- |
| **HTML Fundamentals** | Document structure, metadata, block vs. inline elements, semantic tags. | Semantic layout using `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<footer>`. Headings hierarchy (`h1`–`h4`), accessible data tables (`thead`, `tbody`, `th`, `td`). |
| **Advanced HTML & Forms** | Form inputs, validation attributes, labels, fieldsets, textareas. | Login and registration forms with `type="email"`, `type="password"`, `type="datetime-local"`, `<select>`, `<textarea>`, `required`, and `minlength`. |
| **CSS Fundamentals** | External stylesheets, box model, colors, typography, borders, specificity. | `frontend/assets/css/styles.css` using CSS custom properties (`--primary`, `--bg-card`, etc.), system font stacks, border-radius, and hover states. |
| **Layout & Responsive Design** | Flexbox, CSS Grid, media queries, mobile-first design, fluid tables. | CSS Grid for dashboard metric cards, Flexbox for navbars and poll option bars, `frontend/assets/css/responsive.css` with `@media (max-width: 768px)` breakpoints. |
| **JavaScript Logic & DOM** | DOM selection, event listeners, array manipulation, calculations. | `app.js`, `auth.js`, `attendance.js`, `polls.js`, `doubts.js`. Safe DOM insertion with `textContent` (preventing XSS), attendance percentage calculation formula, and client-side form validation. |

---

## 3. Technology Stack & Architectural Decision

### Frontend (Pure Web Standards — Zero Frameworks)
- **HTML5**: Standard semantic document templates (`index.html`, `login.html`, `register.html`, `student-dashboard.html`, `teacher-dashboard.html`, `attendance.html`, `polls.html`, `doubts.html`, `profile.html`).
- **CSS3**: Pure CSS with CSS Grid, Flexbox, custom design tokens, and media queries.
- **Vanilla JavaScript (ES6+)**: Pure client-side scripts using `fetch()`, `localStorage`, `addEventListener`, and DOM methods. No React, Angular, Vue, or JSX.

### Backend & Database
- **Node.js & Express.js**: RESTful API running in `server.js` with CORS, parameter parsing, and route modularization.
- **Security**: Password hashing via `bcryptjs` (10 rounds) and token authorization via HS256 JWTs.
- **MySQL 8.0**: Centralized connection pool (`mysql2/promise`) connecting to `classpulse_db` with relational foreign keys and unique constraints.
- **Fault-Tolerant Standalone Mode**: When executed in a sandbox without an active `mysqld` daemon, the system accurately reports database status via `GET /api/health` and activates a persistent in-memory/fallback data store.

---

## 4. Folder Structure

```
ClassPulse/
├── frontend/
│   ├── index.html                  # Landing & overview page
│   ├── login.html                  # University authentication
│   ├── register.html               # Student self-enrollment
│   ├── student-dashboard.html      # Enrolled student portal
│   ├── teacher-dashboard.html      # Faculty command center
│   ├── attendance.html             # Attendance roster & timeline
│   ├── polls.html                  # Live interactive polls
│   ├── doubts.html                 # Question & doubt discussion
│   ├── profile.html                # Account details & settings
│   └── assets/
│       ├── css/
│       │   ├── styles.css          # Design tokens & core styles
│       │   ├── dashboard.css       # Portal layout, cards, tables
│       │   └── responsive.css      # Mobile & tablet media queries
│       └── js/
│           ├── app.js              # Token management, API fetch, toasts
│           ├── auth.js             # Form validation & session tokens
│           ├── dashboard.js        # Metrics calculation & lecture lists
│           ├── attendance.js       # Roster actions & percentage formulas
│           ├── polls.js            # Live poll voting & graph fills
│           └── doubts.js           # XSS-safe textContent Q&A feed
├── backend/
│   └── src/
│       ├── config/
│       │   └── db.js               # mysql2 pool & health ping
│       ├── controllers/            # Pure JS controllers
│       ├── middleware/             # auth.js (JWT) & errorHandler.js
│       ├── routes/                 # Express REST routers
│       └── store/
│           └── classpulseStore.js  # Relational schema store
├── database/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql  # Users, sessions, attendance, polls, doubts
│   │   └── 002_add_quizzes_and_indexes.sql
│   └── seeds/
│       └── seed.sql                # Seeded demo faculty & students
├── tests/
│   └── api.test.js                 # Automated API test suite
├── server.js                       # Express application server
├── .env.example                    # Environment variable template
├── .gitignore                      # Git exclusion rules
└── README.md                       # Evaluation & project documentation
```

---

## 5. Database Schema & Relational Design

The system runs on the verified `classpulse_db` relational schema:

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "teaches"
    USERS ||--o{ ATTENDANCE : "attends"
    USERS ||--o{ POLL_RESPONSES : "votes"
    USERS ||--o{ DOUBTS : "asks"
    SESSIONS ||--o{ ATTENDANCE : "records"
    SESSIONS ||--o{ POLLS : "hosts"
    SESSIONS ||--o{ DOUBTS : "receives"
    POLLS ||--o{ POLL_RESPONSES : "tallies"

    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        enum role "student, teacher"
        string roll_no
        string department
        timestamp created_at
    }

    SESSIONS {
        int id PK
        string title
        string course_code
        int teacher_id FK
        enum status "scheduled, active, completed, cancelled"
        datetime scheduled_at
        timestamp created_at
    }

    ATTENDANCE {
        int id PK
        int session_id FK
        int student_id FK
        enum status "present, absent, late"
        timestamp marked_at
    }

    POLLS {
        int id PK
        int session_id FK
        string question
        json options
        boolean is_active
        int created_by FK
        timestamp created_at
    }

    POLL_RESPONSES {
        int id PK
        int poll_id FK
        int student_id FK
        string response
        timestamp created_at
    }

    DOUBTS {
        int id PK
        int session_id FK
        int student_id FK
        text question
        boolean is_resolved
        text answer
        timestamp resolved_at
        timestamp created_at
    }
```

---

## 6. Mathematical Formulas Implemented

### Attendance Percentage Formula
Standard academic calculation implemented in `attendance.js` and `classpulseStore.js`:
$$\text{Attendance Rate} = \min\left(100, \operatorname{round}\left(\frac{\text{Present Count} + 0.8 \times \text{Late Count}}{\text{Total Sessions}} \times 100\right)\right)$$

### Poll Percentage Distribution
Implemented in `polls.js` to dynamically set CSS fill widths:
$$\text{Option Percentage} = \operatorname{round}\left(\frac{\text{Votes for Option}}{\text{Total Poll Responses}} \times 100\right)$$

---

## 7. Setup & Execution Instructions (Windows PowerShell & VS Code)

### Prerequisites
- Node.js (v18+)
- MySQL Server 8.0 running locally on `localhost:3306`

### Commands
```powershell
# 1. Clone & Enter Directory
git clone https://github.com/your-username/ClassPulse.git
cd ClassPulse

# 2. Configure Environment
Copy-Item .env.example .env

# 3. Setup MySQL 8.0 Database & Seed Records
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS classpulse_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p classpulse_db < database/migrations/001_initial_schema.sql
mysql -u root -p classpulse_db < database/migrations/002_add_quizzes_and_indexes.sql
mysql -u root -p classpulse_db < database/seeds/seed.sql

# 4. Install Dependencies
npm install

# 5. Run API Tests
npm test

# 6. Start Server
npm run dev
```
Navigate to `http://localhost:3000` in Google Chrome or any modern browser.

---

## 8. Faculty Viva Demonstration Accounts

All demo accounts use password: `Password@123`

| Persona | Role | Email | Demonstration Purpose |
| :--- | :--- | :--- | :--- |
| **Dr. Rajesh Sharma** | Teacher | `rajesh.sharma@college.edu` | Lecture management, taking attendance, creating polls, answering doubts |
| **Priya Patel** | Student | `priya.patel@student.edu` | High attendance (>90%), active participation, voting |
| **Aarav Mehta** | Student | `aarav.mehta@student.edu` | Demonstrates the `< 75%` attendance risk warning |

*Tip: Click the "Viva Switch" buttons in the top navbar on any page for immediate one-click account switching during the evaluation.*

---

## 9. Test Verification Checklist

| Test Item | Verification Method | Status |
| :--- | :--- | :--- |
| Health Check & `SELECT 1` ping | Automated test (`node --test`) | **PASS** |
| Teacher Demo Login | Automated test | **PASS** |
| Student Demo Login | Automated test | **PASS** |
| Teacher Public Registration Blocked | Tested with HTTP 403 response | **PASS** |
| Student Registration & Duplicate Check | Tested with HTTP 409 response | **PASS** |
| Unauthorized Session Creation Blocked | Tested with HTTP 403 response | **PASS** |
| Teacher Creates Lecture Session | Verified database insert | **PASS** |
| Attendance Record Creation | Tested single & batch marking | **PASS** |
| Student Attendance Stats Query | Verified percentage calculation | **PASS** |
| Interactive Poll Creation | Verified JSON options persistence | **PASS** |
| Student Poll Voting & Duplicate Rejection | Tested with duplicate prevention | **PASS** |
| Student Doubt Submission & Teacher Answer | Verified textContent and resolution | **PASS** |
| Analytics Overview Aggregation | Verified risk list (< 75%) calculation | **PASS** |
| Responsive Layout on Mobile (< 768px) | Media query and toggle inspection | **PASS** |

---

## 10. Common Viva Questions & Answers

**Q1: Why did you choose HTML5, CSS3, and Vanilla JavaScript instead of React?**  
*Answer*: This project is for GSS302 (Web Development Fundamentals), where evaluation focuses on direct DOM manipulation, understanding the CSS box model, semantic HTML, and core browser APIs without framework abstraction.

**Q2: How do you prevent Cross-Site Scripting (XSS) when displaying student doubts?**  
*Answer*: Rather than using unsafe properties like `innerHTML`, all user-submitted text strings are assigned via the DOM property `element.textContent`, ensuring the browser interprets the input strictly as text rather than executable markup.

**Q3: How is duplicate voting prevented in classroom polls?**  
*Answer*: In MySQL, the `poll_responses` table enforces a composite unique constraint `UNIQUE KEY unique_poll_student (poll_id, student_id)`. The server-side controller verifies existing records and rejects duplicate attempts with an HTTP 400 error.

**Q4: How does your attendance calculation handle late arrivals?**  
*Answer*: In accordance with academic university policy, present records receive full 100% weight, while late arrivals receive an 80% (0.8) weight: $\text{Attendance} = \frac{\text{Present} + 0.8 \times \text{Late}}{\text{Total Sessions}} \times 100$.
