# Saad Portal

![CI](https://github.com/Hunterf16/smart-portal-devops/actions/workflows/ci.yml/badge.svg)

A customer registration portal built as a Software Engineering graduation project at the University of Hail.
Customers register; staff log in to search records. Every search is written to an audit log.
The project focuses on DevOps: automated tests, security scanning, automatic deployment, and monitoring.

## Features
- Registration form with validation (National ID, mobile, region, address)
- Staff login (JWT) and a staff-only search with an audit log
- Business dashboard: customers per region
- 20 automated API tests
- CI/CD with GitHub Actions: test, build, Trivy security scan, deploy to AWS
- Docker Compose deployment with automatic restart of crashed containers
- Prometheus and Grafana monitoring with alerts

## Architecture
GitHub push -> GitHub Actions (test -> build and scan -> deploy over SSH) -> AWS server running Docker Compose:
nginx (web) -> Node.js API -> PostgreSQL, plus Prometheus, Grafana, and node-exporter for monitoring.

## Run it on any computer

You need **Docker Desktop** (running) and **Git**.

```powershell
git clone https://github.com/Hunterf16/smart-portal-devops.git
cd smart-portal-devops
Copy-Item .env.example .env
notepad .env
```

In `.env`, replace every `change_me...` value. Use letters and numbers only. The password in
`DATABASE_URL` must be the same as `POSTGRES_PASSWORD`. `ADMIN_PASSWORD` is the staff login password.

Start the application (database, API, and website):

```powershell
docker compose up -d --build db api web
docker compose exec api node src/seed.js
```

The second command creates the staff user (`admin`) and a few fake customers.
Open http://localhost:8080 and log in at http://localhost:8080/login.html.

Stop it with `docker compose down` (add `-v` to also delete the database).

### Monitoring (optional)
Prometheus, Grafana, and node-exporter run on the server. The node exporter needs a Linux host and
may not start on Docker Desktop for Windows. The application above does not need it.

## Run the tests

```powershell
docker compose -f docker-compose.test.yml run --rm tests
docker compose -f docker-compose.test.yml down -v
```

Expected result: `Tests: 20 passed, 20 total`.

## Project structure
- `frontend/` static pages served by nginx
- `backend/` Node.js API, tests, Dockerfile
- `db/init.sql` database schema
- `nginx/` reverse proxy configuration
- `monitoring/` Prometheus rules and Grafana dashboard
- `.github/workflows/ci.yml` the CI/CD pipeline

## Security notes
- Secrets live in `.env` and in GitHub Actions secrets. `.env` is never committed.
- Search needs a staff login; passwords are hashed with bcrypt.
- The demo runs over plain HTTP. HTTPS with a domain name is listed as future work.
- All customer data in this repository is fake test data.
