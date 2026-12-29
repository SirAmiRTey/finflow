# FinFlow (فین‌فلو)

> **Personal Finance & Double-Entry Accounting Platform for Iran ($10M Product Class)**  
> Built with strict double-entry ledger mechanics ($\text{Assets} = \text{Liabilities} + \text{Equity}$), atomic Rial precision (`BIGINT`), executive k-Toman presentation, Jalali solar calendar integration, Iranian bank SMS parsing, and responsive OLED Dark theme.

---

## 🏗️ Architecture & Technology Stack

| Layer | Technologies | Key Responsibilities |
|---|---|---|
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.0 (Async), asyncpg, Pydantic v2 | Double-entry transaction engine, bank SMS parser, Jalali calendar operations, REST API |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS, Lucide React, Apache ECharts, TanStack Query v5, Zustand | RTL UI, Sub-3s quick entry (`[N]` shortcut), 5 visual financial analytics tools |
| **Database** | PostgreSQL 16 Alpine | Atomic Rial balances, double-entry journal entries, ACID transaction consistency |
| **Containers** | Docker, Docker Compose, Nginx Alpine | Multi-service orchestration, SPA routing & reverse proxying |

---

## 🚀 Quickstart with Docker Compose

To spin up the entire FinFlow platform (Database, Backend API, and Frontend SPA):

```bash
# 1. Clone and enter the repository
git clone https://github.com/SirAmiRTey/finflow.git
cd finflow

# 2. Copy the environment variables template
cp .env.example .env

# 3. Start all services in detached mode
docker compose up -d --build

# 4. Check service status
docker compose ps
```

### Access Points
- **Frontend Application:** [http://localhost:3001](http://localhost:3001)
- **Backend API Documentation:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **API Health Check:** [http://localhost:8000/health](http://localhost:8000/health)
- **PostgreSQL Database:** `localhost:5432` (`finflow_db`)

---

## 💻 Local Development Setup

### Prerequisites
- Python 3.12+
- Node.js 22+ & pnpm
- Docker & Docker Compose (or local PostgreSQL 16)

### 1. Backend Development

```bash
cd backend

# Create virtual environment and install dependencies
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Run test suite
pytest -v

# Start development server with auto-reload
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend Development

```bash
cd frontend

# Install dependencies
pnpm install

# Run test suite
pnpm test

# Build for production
pnpm build

# Start Vite dev server (with hot module replacement)
pnpm dev
```

---

## 🧪 Testing Infrastructure

FinFlow enforces strict verification via automated test suites:
- **Backend Tests:** `cd backend && pytest -v` (Verifies health endpoints, ledger balance invariants, and API routing).
- **Frontend Tests:** `cd frontend && pnpm test` (Verifies React components, design system tokens, and RTL dashboard shell).
- **Container Verification:** `docker compose config` (Validates multi-service topology and port mappings).

---

## 🎨 Design System

FinFlow follows the **OLED Dark Obsidian** design system specified in `design-system/finflow/MASTER.md`:
- **Background:** `#020617` (Deep Obsidian)
- **Card / Surface:** `#0E1223` (Midnight Slate)
- **Accent / CTA:** `#22C55E` (Emerald Green)
- **Primary / Border:** `#0F172A` / `#334155`
- **Typography:** `Vazirmatn` (Persian UI) & `Fira Code` (Financial figures & monospace)

---

## Documentation & Author

- **Live Demo:** [finflow.noxt.ir](https://finflow.noxt.ir)
- **Case Study:** [English](https://siramirtey.ir/en/projects/finflow) · [فارسی](https://siramirtey.ir/projects/finflow)
- **Author:** [Amirhossein Teymourzadeh (SirAmiRTey)](https://siramirtey.ir)
