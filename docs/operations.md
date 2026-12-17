# Deploying Sprintloom

1. Select the course tenant, connect the repository on main and use the root Dockerfile for the web service. Read access to the repository contents is sufficient for a normal clone.
2. Add PostgreSQL and link it to the web service. Confirm that the binding provides DATABASE_URL. Keep the connection string in the platform only. Production deliberately refuses a local database.
3. Select port 8080, a starting CPU limit of 0.5 core and a memory limit of 256 MiB. Set the liveness path to /healthz and the readiness path to /readyz. Use an HTTPS endpoint.
4. Build the exact tested revision and review the scan report. Check any high or critical findings before release. Deploy and confirm both probes. Verify that an example workspace survives a service restart.
5. Publish a Market page with the live URL after verification. Never include workspace keys, credentials or student details.

## Market copy

**Sprintloom**

Plan a sprint and trace every requirement to the steps that prove it works. Run a test, record what happened and see the sprint board update. Compare retests with earlier results and keep a snapshot when a sprint closes.

**Getting started**

Choose Explore sample project for a guided railway booking example. Save the private key to reopen the workspace. Open a requirement, run its test and inspect the result in Run history.

## Troubleshooting

A failed readiness probe indicates that the service could not query storage. Check the component binding and database availability. An HTTP 401 means a key is missing or has been replaced. HTTP 403 means the action is unavailable to this role. A 409 can indicate stale data, an archived project or a sprint state conflict. Read the message and retry only after resolving the cause.
