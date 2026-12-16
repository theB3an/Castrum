# Castrum

Castrum is a self-hosted workspace for pentesters to track and manage hosts, services, and findings during testing. This project was inspired by [lair-framework](https://github.com/lair-framework).

**This project is still in alpha stage so bugs are likely, but I wanted to share it with the world. I will include a more thorough user guide once it is ready for a stable 1.0. Feel free to open issues and feature requests to contribute!**

When Nessus reports the same issue on multiple hosts, Castrum groups it into
one finding. Each host has its own status and notes, so you can confirm the
issue on one server, mark it as a false positive on another and see which
hosts still need review. Open a host’s review to inspect the original plugin
details and the output for each affected service.

Large reports import in the background. Re-importing updates the reported
results while preserving your validation decisions and notes.

Within a project, Castrum matches hosts by IP address and services by port
and protocol. Nmap takes priority when service details conflict. Nessus fills
gaps from structured fields. You can review free-form plugin output in the
finding.

Castrum was developed with the help of AI.

Castrum requires a login and has one local account, `castrum`. The app
serves HTTP on localhost by default. For remote use, keep the default
binding and forward the port over SSH, or use an HTTPS reverse proxy
that preserves the Host header and sets X-Forwarded-Proto. Direct HTTP
over a network exposes passwords and session cookies.

## Run with Docker

> [!IMPORTANT]
> Alpha 2 requires a fresh database when moving from a build that used
> pg-boss 10. The new worker cannot upgrade that queue schema directly.
> Rebuilding the containers alone reuses the existing PostgreSQL volume.

From the repository root, create a local configuration file.

```bash
test -f .env || cp .env.example .env
```

Before the first start, set `POSTGRES_PASSWORD` in `.env` to a unique, randomly
generated password. Use letters and digits so it works in the database URL.
Then start the app, PostgreSQL and the background worker.

```bash
docker compose up -d --build
```

On first startup with a new database, the app prints a temporary password once.
Keep access to these logs private.

```bash
docker compose logs app
```

Open [Castrum](http://127.0.0.1:3000), sign in as `castrum` within 24 hours
and choose a new password (12–128 characters). Rebuilding or restarting the
app with the same database keeps the account intact. If you run the code
outside Docker, use Node.js 24.7 or newer for Argon2id support and run
`npm run build:auth && node build/auth-cli.cjs init` after migrating the database.

## Manage access

Use the account menu to change your password or sign out. Changing the
password keeps this browser signed in and revokes other sessions.
If the temporary password expires or you lose access, run the following
command on the Docker host.

```bash
docker compose exec app castrum reset-password
```

This signs out every session, revokes all agent tokens and prints a fresh 24-hour temporary password
in your terminal. You'll be prompted to change it on sign-in.

By default, a warning appears two minutes before the 30-minute idle timeout.
You can extend the session up to its 24-hour lifetime. Queued imports keep
running after sign-out and automatic status updates don't extend a session.

## Optional MCP

Castrum serves stateless Streamable HTTP at `/mcp` on the web app's port.
It is disabled by default. The client must support a custom Bearer header.
OAuth discovery and browser sessions are not supported. Agent writes require an explicit permission.

For local use, set these values in `.env` and run `docker compose up -d --build`.
Startup applies the database migration. No additional port is needed.

```dotenv
MCP_ENABLED=true
MCP_ORIGIN=http://127.0.0.1:3000
```

Connect to `http://127.0.0.1:3000/mcp` using that exact hostname. For a shared
deployment, use an HTTPS reverse proxy and set `MCP_ORIGIN` to the external
origin, for example `https://castrum.internal`, without a path or trailing slash.
Restrict direct access to the app. Preserve Host and Authorization, overwrite
X-Forwarded-Proto with the actual scheme and keep bearer tokens out of logs.
Plain HTTP is intended only for loopback. A mismatched Host, scheme or supplied
Origin is rejected. An invalid configuration leaves the endpoint disabled.

After changing the initial administrator password, open **Account settings → Manage agents**
or choose **Agents** in the account menu. Select **New agent**, give it a unique
name and choose its projects. Select **Generate token**, choose a lifetime
and copy the secret before closing the dialog. Use a separate agent for each
integration. The page shows the endpoint, assigned projects, token IDs,
expiration and last use in UTC. Refresh to see updated usage. You can edit
projects, suspend access or revoke individual tokens here even when MCP is off.

The CLI manages the same agents. Copy the project ID from `/projects/<id>` in the web UI.
Replace PROJECT_ID below. The second command issues a token valid for 30 days.

```bash
docker compose exec app castrum agent create consultant-a PROJECT_ID
docker compose exec app castrum agent token consultant-a 30
```

Store the token in the client's secret store. It is displayed once. Send
`Authorization: Bearer <token>` on each request. Only the token hash is stored
in PostgreSQL. The token lifetime defaults to 30 days and accepts 1–365 days.
Issue another token for rotation and revoke the old one by ID.

```bash
docker compose exec app castrum agent list
docker compose exec app castrum agent projects consultant-a PROJECT_ID OTHER_PROJECT_ID
docker compose exec app castrum agent disable consultant-a
docker compose exec app castrum agent enable consultant-a
docker compose exec app castrum agent revoke TOKEN_ID
docker compose exec app castrum agent write-enable consultant-a
docker compose exec app castrum agent write-disable consultant-a
```

The `projects` command replaces all assignments for the agent. Supply 1–100
existing project IDs. Disabling an agent suspends all its tokens. Revocation
is permanent. Changes apply to subsequent requests without a restart.
These agents belong to the single Castrum administrator account. Agents begin
with read access only. Enable **Write access** for an agent in the settings
page, or use `write-enable` in the CLI. The permission applies to its assigned
projects, can be disabled immediately, and does not require a new token.
Successful MCP changes are logged with agent, project, action, target and time.

- `list_projects` returns assigned project names and IDs.
- `get_project_summary` takes `projectId` and returns the project's name, ID,
  dates and aggregate host, finding and note counts.
- `get_finding_summary` counts distinct findings by severity, including
  findings with no host links.
- `get_review_summary` counts reviews by status. Each finding and host pair
  counts once, regardless of the number of services or report results.
  Optionally filter by `severity` (`critical`, `high`, `medium`, `low` or `info`).
- `get_project_progress` counts hosts and services separately by workflow
  status (`new`, `in_progress`, `done` or `other` for custom values).
- `list_findings` returns each finding once with its ID, title, Castrum path, severity,
  update time and matching review count. Filter by title, `severity` and/or `status`
  (`unverified`, `confirmed`, `false_positive` or `remediated`). A finding
  matches when at least one linked review has that status. Without a status
  filter, the count includes every linked review and can be zero.
- `list_hosts` and `list_services` return workflow records with internal IDs,
  status and update time. Filter by `status` using the project progress labels.
  These workflow lists contain internal IDs and status only.
- `list_imports` shows job IDs, progress, host counts, dates and status.
  Optionally filter by `status` (`queued`, `running`, `completed`, `failed` or
  `cancelled`). Results are newest first.

The finding, host and service lists sort by most recent update. These lists
and import history accept `limit` from 1–50 (default 10). Pass `nextOffset`
as `offset` with the same filters until it returns null. For example, call
`list_findings` with `severity=critical` and `status=unverified` to list
remaining critical reviews grouped by finding.

- `find_hosts_by_port` takes a `port` from 0–65535 and an optional `protocol`
  (`tcp` or `udp`). It returns matching host addresses, hostnames, service
  details and Castrum host links. The result includes one row per matching
  service. Use `limit` and `nextOffset` for additional pages.
- `get_host_findings` takes a project ID and either a host ID or exact IP address. It returns the host's
  linked finding titles, severities and review statuses, with links to each
  finding. Use `limit` and `nextOffset` for additional pages.
- `get_finding_hosts` takes a finding ID and returns affected hostnames when
  available, IP addresses, review statuses and Castrum host links.
- `get_host_services` takes a host ID or exact IP address and returns its
  recorded ports, protocols, service names, products, versions and statuses.
  Use `limit` and `nextOffset` for additional pages.

- `get_finding_details` returns description, severity, CVSS, references,
  tags and up to 20 recent finding notes.
- `get_host_details` returns OS, tags, status and host notes for a host ID or
  exact IP address.
- `get_service_details` returns product, version, banner, status and service
  notes for a service ID.
- `get_review_details` returns one finding's review status, notes, dates and
  up to 50 linked services for a host ID.
- `get_service_findings` returns findings linked to a service, with review
  status and pages of up to 50 results.
- `search_project` searches one record type at a time. Choose `hosts` for IP,
  hostname or OS, `services` for name, product or version, or `findings` for
  title or description. Supply a query of at least two characters. Results
  are paginated.

All tools except `list_projects` require a `projectId` from the agent's assignments.
Existing tokens can access all nineteen tools. Finding totals and review totals
can differ. For example, one finding linked to three hosts counts as one
finding and three reviews. These reports describe current state, not a
history of status changes.

Project names may be sensitive. Review assignments before connecting an
external AI provider. The new host queries can reveal internal addresses,
hostnames and finding titles. Detailed read tools expose host, service and finding notes, finding descriptions
and service banners to agents with project access. Credentials, import errors,
filenames and raw report output remain excluded.
To turn off MCP, set `MCP_ENABLED=false` and run `docker compose up -d`.
This does not revoke existing credentials.

If Codex CLI returns HTTP 401 after token rotation but a direct request
works, check that the configured bearer token variable is exported. Run
`codex --no-daemon` in that terminal to bypass a background process that
may still have the previous environment.

## MCP write tools

Agents with write access can call `set_finding_severity`, `add_finding`,
`add_occurrence`, `add_occurrence_note`, `set_occurrence_status`,
`add_service`, `set_service_status`, `set_host_status` and `add_host_note`.
Additional tools include `add_service_note`, `add_finding_note`,
`update_finding_details`, `link_service_to_occurrence`, `add_host`,
`update_host_details` and `update_service_details`. The three detail update
tools require `expectedUpdatedAt` from the corresponding read tool and reject
stale edits. The finding note creates a separate note record, while host,
service and occurrence notes append to existing text.
Use the existing read tools to obtain record IDs. Notes are appended to the
existing text. `get_host_details`, `get_service_details` and
`get_review_details` read the current notes. Agents cannot delete records or
change credentials. Writes are limited to assigned projects and recorded in
an audit log with the names of the fields changed. Duplicate service ports or finding occurrences return an error.

Write-enabled agents can also queue nmap XML, nmap greppable or Nessus reports.
Use `import_scan` with a filename and full UTF-8 file content for reports up to
256 KiB. It returns a job ID. For larger files, call `get_import_upload` to get
the upload URL and size limit, then send the raw file bytes to that URL using
the same bearer token as `/mcp`. For example:

```bash
curl --fail-with-body -X POST \
  -H "Authorization: Bearer $CASTRUM_AGENT_TOKEN" \
  -H "X-Import-Name: scan.xml" \
  --data-binary @scan.xml \
  "http://127.0.0.1:3000/api/agent-imports/PROJECT_ID"
```

The upload returns HTTP 202 and a job ID. `list_imports` shows its progress.
Imports use the same worker and merge rules as web uploads. Agent write access
and the project assignment are checked again when the upload finishes, and the
queued import is recorded in the agent audit log. Clients need an HTTP upload
capability to send files larger than the inline tool limit.

## Import reports

Create a project and go to **Import**.
Upload a Nessus `.nessus` file, Nmap XML or greppable output. Keep the page open until the upload
finishes. Once the file is queued, you can leave and check progress later.

## Configure `.env`

Edit `.env` in the repository root. The defaults in [`.env.example`](.env.example)
suit most local installations once you've changed the database password.

| Setting | Default | When to change it |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | `castrum` | Set before the first start. Editing this later won't reset the password in an existing database. |
| `POSTGRES_USER`, `POSTGRES_DB` | `castrum` | Change before the first start if you prefer a different database user or database name. |
| `APP_BIND_IP` | `127.0.0.1` | Keep for local use or SSH forwarding. Restrict access to the proxy if using HTTPS. |
| `MCP_ENABLED` | `false` | Set to `true` to enable the MCP endpoint and agent uploads. |
| `MCP_ORIGIN` | `http://127.0.0.1:3000` | Exact origin clients use, without the `/mcp` path. |
| `AUTH_IDLE_TIMEOUT_MINUTES` | `30` | Positive whole minutes of inactivity before sign-out. |
| `AUTH_SESSION_LIFETIME_HOURS` | `24` | Maximum session lifetime in whole hours. |
| `IMPORT_MAX_MB` | `1024` | Maximum upload size per file in MiB. Set to `2048` for 2 GiB reports if you have enough disk space. |
| `IMPORT_MAX_HOST_MCHARS` | `32` | Raise only if one XML host or text line exceeds the parser limit. Each unit is 1,048,576 characters. The worker has a 1 GiB memory limit. |

Compose builds `DATABASE_URL` from the `POSTGRES_*` settings and keeps
PostgreSQL internal. It sets `NODE_ENV` and `EVIDENCE_PATH` directly.
You can leave those three entries alone.

Apply changes with `docker compose up -d`. If you changed `APP_BIND_IP`,
open the new address on port `3000`.

## License

[MIT](LICENSE)
