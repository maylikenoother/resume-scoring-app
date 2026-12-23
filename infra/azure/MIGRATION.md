# Release checks for the CV review API

A healthy process can still fail to review a CV if PostgreSQL is unreachable or the schema is out of date. This offline lab models when to withhold traffic from a new Azure Container Apps revision.

## Run locally

From the repository root with Node.js 24, run

```sh
cd infra/azure
node --test network.test.mjs
node migration.mjs
```

The [network checks](README.md) inspect the declared rules. The [release simulation](migration.mjs) accepts a [synthetic revision](revision.json) and changes one field at a time. The six failures below should each block the candidate. No Azure credentials or CVs are needed.

## Troubleshooting

| Failed check | Action before retrying |
| --- | --- |
| Target port | Match ingress to the root Dockerfile's Uvicorn port 10000. |
| Startup migration | Run migrations once in a release job instead of on each replica. |
| Schema mismatch | Compare the database Alembic revision with the release manifest. |
| Private DNS | Verify the VNet link and resolve the server name from the candidate. |
| TLS verification | Check the certificate chain and server hostname. |
| Readiness | Keep traffic on the previous revision while investigating dependencies. |

## Before a real rollout

Replace fixture values with fresh measurements. Read the expected schema independently from the release manifest. Use a bounded read-only database query for readiness. Keep liveness independent of database availability so an outage does not trigger repeated restarts.

If a migration fails, stop the rollout. Revert the image only if the previous version supports the current schema. Otherwise pause writes while validating a corrective migration or a tested restore.
