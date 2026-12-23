# CV review API | Azure network design

**Design and offline testing only.** This lab models the network for a FastAPI and PostgreSQL migration in UK South. No subscription, real CVs or API keys are needed. No deployment workflow is included here.

## Architecture

```mermaid
flowchart TD
  subgraph VNet["UK South | 10.42.0.0/16"]
    A["Apps subnet | 10.42.0.0/24"] -->|TCP 5432| N["Database subnet security group"]
    N --> B["Data subnet | 10.42.1.0/24"]
    C["Other client subnet"] -->|TCP 5432 denied| N
  end
  D["Private PostgreSQL DNS zone"] --- VNet
```

[main.tf](main.tf) defines the resource group, VNet and delegations. [network.tf.json](network.tf.json) adds DNS and traffic rules. Terraform reads both files together. JSON lets the offline tests inspect the same rule definitions without downloading a parser.

The target workloads are Azure Container Apps with workload profiles and PostgreSQL Flexible Server with VNet integration. Neither workload is provisioned here. The other client is a negative test case. The DNS link alone creates no database record.

## Why these rules?

| Priority | Source | TCP 5432 to data subnet | Reason |
| --- | --- | --- | --- |
| 100 | Application subnet | Allow | API connections |
| 110 | Database subnet | Allow | Preserve communication between database nodes |
| 120 | All remaining sources | Deny | Override the default allowance for other VNet clients |

Delegation reserves each subnet for a service. The security group filters connections. These rules cover PostgreSQL only. They do not block every other port or restrict outbound traffic. Every workload in the app subnet shares the same network access. Database roles and TLS verification remain necessary.

A single VNet keeps this one-application lab small. A shared hub would be worth revisiting if several teams needed central routing or on-premises access.

## Reproduce the checks

From the repository root with Node.js 22 or later, run

```sh
cd infra/azure
node --test network.test.mjs
```

The six checks inspect subnet binding, ordered rule matches, DNS linkage and the test mode. They model the declared rules only. They cannot prove Azure routing or live connectivity.

**Local result on Node.js 24.24.0** — All six checks passed. In a separate copy with the deny rule changed to allow, exactly one check failed for the unrelated client. Terraform validation and the mocked plan remain unverified.

For a negative control, in a disposable copy change the final rule from Deny to Allow. The unrelated client test should fail. Restore the file and rerun.

### Optional provider schema and mock checks

Use Terraform 1.7 or later within the 1.x series in this directory. Initialisation downloads provider software from the registry. No Azure sign-in is needed for these checks.

```sh
terraform init -backend=false
terraform validate
terraform test -filter=network.tftest.hcl
```

The [test](network.tftest.hcl) specifies a mocked provider and a plan-only run. Avoid ordinary plan or apply commands in this lab. The resource definitions could create real infrastructure if separately applied with credentials. Never commit state, saved plans or credentials.

## Application readiness and recovery

The [root Dockerfile](../../Dockerfile) starts Uvicorn on port 10000. [Compose](../../docker-compose.yml) references a different backend Dockerfile. Confirm the image build context before choosing a deployment target.

| Symptom in a future environment | First check | Recovery decision |
| --- | --- | --- |
| Health passes but reviews fail | The [health handler](../../api/main.py) returns a constant. Check name resolution, TLS and a read-only database query from the API separately. | Keep the revision out of service until a dedicated readiness check succeeds. |
| Database hostname fails to resolve | Check the private zone link and server record before changing firewall rules. | Restore the link or record and confirm the expected private address. |
| Database connection times out | Compare the actual client subnet with the effective inbound rules and route table. | Restore the last reviewed rule set and repeat allowed and denied probes. |
| New revision reports missing columns | Startup catches migration failures. Compare the Alembic revision with the application release. | Stop rollout. Run migrations once as a release step. Only revert the image when the schema remains compatible. |

## Evidence still needed before deployment

- Validate the provider schema and run the mock plan. Review the provider lock file.
- Design private database authentication, secret handling, backup retention and DNS record ownership.
- Test with synthetic CVs and a stubbed AI response. Exclude CV text and credentials from logs.
- Measure recovery time after a restore drill before claiming a recovery target.

[Azure PostgreSQL networking](https://learn.microsoft.com/en-us/azure/postgresql/network/concepts-networking-private) · [Terraform tests](https://developer.hashicorp.com/terraform/cli/commands/test)
