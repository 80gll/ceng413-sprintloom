# Sprintloom

[![Quality gate](https://github.com/80gll/ceng413-sprintloom/actions/workflows/quality.yml/badge.svg)](https://github.com/80gll/ceng413-sprintloom/actions/workflows/quality.yml)

Sprintloom connects an epic to its functional requirements, ordered tests and run results. The sprint board shows which requirements are verified, failed or still waiting. This is the CENG413 Group 8 term project.

## Try it

Use Node.js 24 or newer. From the repository root run `npm start` and open http://127.0.0.1:8080. Choose **Explore sample project** to open the fictional railway example or **New workspace** to start empty. Save the manager key privately. The server shows it once.

The local version uses built-in SQLite and works without installing packages. For a browser-only demo run `npm run preview` and open **Sprintloom.html**. This generated file uses local browser storage and has no server, sharing or authentication. The Actions artifact also includes the generated file.

## Five-minute demo

1. Create a project in Projects, then create a high-priority epic named Booking in Epics.
2. Add a requirement named Prevent a duplicate reservation. Write an acceptance criterion that the same seat cannot be sold twice.
3. Open the requirement, add a test and enter two steps. Reserve seat 12A and expect a confirmation. Try the same seat in another session and expect an unavailable message.
4. Create a sprint in Sprints. Choose Scope, assign the requirement, then start the sprint.
5. In Sprint board, click Run. Pass the first step, fail the second and add an observation. Save the run. The card moves to Failed.
6. Repeat with both steps passed. The requirement moves to Verified. Run history retains both outcomes. Copy the test to show why a new unexecuted case returns the requirement to Waiting.

## How the system works

The web client sends commands to a Node HTTP service. The service checks the workspace key and role, validates the command, then saves a new revision. One SQL row holds the project data for a workspace. Each update checks the previous revision to prevent two writers from silently overwriting one another. A stale write gets HTTP 409. Open clients check the revision every three seconds and refresh when no dialog is open. The writer sees its own changes immediately.

Manager keys allow project planning and all analyst actions. **Manage keys** issues a separate business analyst or QA key for the workspace. The business analyst can edit requirements. The QA analyst can create, copy, edit and execute tests. A new key for the same analyst role invalidates its previous key. Use a separate browser profile to demonstrate each role. Keys are random, stored as SHA-256 digests in the database and used in HttpOnly cookies. Production requires HTTPS.

A failed step takes precedence over every other result. A nonempty test passes only if every step passes. Blocked or incomplete runs cannot verify a requirement. A requirement with zero cases waits. Any failed current case fails the requirement. Otherwise all cases must pass. The board derives these values from the latest run of the current case and requirement versions in the selected sprint. Closing a sprint freezes its board.

## Tests and deployment

- Run `npm run check` and `npm test`. The local tests need Node 24+ only.
- Run `npm ci --ignore-scripts` for PostgreSQL. Set DATABASE_URL to the database connection supplied by the platform. Use a separate empty database for TEST_DATABASE_URL.
- Run `docker build -t sprintloom:1.0 .` then `docker run --rm --memory=256m --cpus=0.5 -e DATABASE_URL -p 8080:8080 sprintloom:1.0` behind HTTPS. The container uses a non-root user and fails to start without a database.
- Check `/healthz` for liveness and `/readyz` for database connectivity. The service listens on PORT, default 8080. On SIGTERM it stops accepting requests, closes the database and allows up to 20 seconds to exit.
- The [quality gate](.github/workflows/quality.yml) checks syntax, runs tests against PostgreSQL, audits dependencies, scans common credential patterns, creates a CycloneDX SBOM, builds the image and checks the running container.

## Scope and limits

The role model applies to a workspace. Use separate workspaces for different teams. Evidence is text. This version does not upload files or call an AI service. There is an 8 MiB workspace limit and a 64 KiB command limit. The single-row model is intended for small course projects. Restrict public workspace creation and configure rate limits before opening the service to a larger audience. Use fictional data for demonstrations.

[Feature coverage](docs/coverage.md) · [Operations](docs/operations.md) · [AI use log](docs/ai-use.md) · [Course brief](https://github.com/mehmet-kahraman/okan-uni-ceng413/tree/main/Term%20Project)
