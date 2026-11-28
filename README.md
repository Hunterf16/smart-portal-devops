# Smart Portal DevOps

![CI](https://github.com/Hunterf16/smart-portal-devops/actions/workflows/ci.yml/badge.svg)

A customer registration portal with staff login, an audit log of every search, Docker Compose deployment, and a CI pipeline.

## What the pipeline does
1. Starts a temporary Postgres database and runs 18 automated API tests.
2. Builds the API Docker image (only if the tests pass).
3. Scans the image for known vulnerabilities with Trivy.

## Run it locally
1. Copy `.env.example` to `.env` and set your own passwords.
2. Run `docker compose up -d --build`.
3. Open http://localhost:8080

## Run the tests locally
    docker compose -f docker-compose.test.yml run --rm tests
