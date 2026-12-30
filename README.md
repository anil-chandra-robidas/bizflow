# BizFlow – Enterprise ERP Management System

BizFlow is a full-stack Enterprise Resource Planning (ERP) web application designed for small and medium-sized businesses.

> **Current Status:** Phase 2 (Project Foundation Setup) complete. Database tables and business modules await schema review before implementation.

---

## Technology Stack

- **Frontend:** React.js (Vite), Tailwind CSS (`@tailwindcss/forms`), React Router DOM, Redux Toolkit, Axios, Recharts, Lucide React
- **Backend:** Node.js, Express.js, `express-validator`, `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`
- **Database:** PostgreSQL using native parameterized SQL via `pg` (`node-postgres`) — **no ORMs**

---

## Project Structure

```text
BizFlow/
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── features/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── store/
│   │   ├── hooks/
│   │   ├── utils/
│   │   └── App.jsx
│   └── package.json
├── server/                  # Express.js + pg backend
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── middlewares/
│   │   ├── validators/
│   │   ├── utils/
│   │   └── app.js
│   └── package.json
├── database/                # Native SQL schemas, migrations, and seeds
│   ├── migrations/
│   ├── seeds/
│   └── schema.sql
├── docs/                    # PRD, Design Audit, Page Mapping, Component & Implementation Plans
├── design-reference/        # Original Google Stitch HTML exports (read-only)
├── .gitignore
├── package.json
└── README.md
```

---

## Setup Instructions

### 1. Install Dependencies

From the project root (`D:\BizFlow`):

```bash
npm run install:all
```

### 2. Configure Environment Variables

Create local `.env` files from the provided examples (never commit `.env` files):

- Copy `server/.env.example` to `server/.env` and configure PostgreSQL credentials and `JWT_SECRET`.
- Copy `client/.env.example` to `client/.env` (optional; defaults to `/api` via Vite dev proxy).

### 3. Run Development Servers

Run both frontend (`http://localhost:5173`) and backend (`http://localhost:5000`) concurrently from the project root:

```bash
npm run dev
```

Or run them individually:

```bash
npm run dev:server
npm run dev:client
```

### 4. Verify Health Endpoint

- Backend health check: `GET http://localhost:5000/api/health`
- Frontend foundation status page: `http://localhost:5173/`

### 5. Build Frontend for Production

```bash
npm run build
```

## Live Deployment (Neon + Render + Vercel)

1. Push this project to a GitHub repository, then create a Neon PostgreSQL database.
2. Create a Vercel project using `client` as its root directory. Set `VITE_API_BASE_URL` to a temporary placeholder and deploy once to obtain the site origin.
3. In Neon, copy the pooled connection string and run migrations from the project root with `DATABASE_URL` set:

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

   Do not commit the Neon connection string or any `.env` file.
4. Create a Render Blueprint from the repository root using `render.yaml`. Set `DATABASE_URL` to the Neon connection string and `CLIENT_URL` to the Vercel site origin. Render generates `JWT_SECRET`.
5. Set Vercel's `VITE_API_BASE_URL` to `https://<render-service>.onrender.com/api` and redeploy the client.
6. Bootstrap your private owner login using `npm run db:bootstrap-admin` from the project root with `DATABASE_URL`, `BOOTSTRAP_ADMIN_EMAIL`, and a private `BOOTSTRAP_ADMIN_PASSWORD` of at least 12 characters set in your shell. The bootstrap command never prints the password. Do not reuse the public demo password.

The login page provides a restricted shared demo account for the seeded sample company. It can create and update sample business records, but cannot delete records, manage users or roles, change company settings, or read salary data. Changes to sample data are visible to other demo users. Do not use demo data or demo credentials for private business data.
