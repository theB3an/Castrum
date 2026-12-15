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

## Optional read-only MCP

Castrum serves stateless Streamable HTTP at `/mcp` on the web app's port.
It is disabled by default. The client must support a custom Bearer header.
OAuth discovery, browser sessions and agent writes are not supported.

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
```

The `projects` command replaces all assignments for the agent. Supply 1–100
existing project IDs. Disabling an agent suspends all its tokens. Revocation
is permanent. Changes apply to subsequent requests without a restart.
These agents belong to the single Castrum administrator account.

- `list_projects` returns assigned project names and IDs.
- `get_project_summary` takes `projectId` and returns the project's name, ID,
  dates and aggregate host, finding and note counts.

Project names may be sensitive. Review assignments before connecting an
external AI provider. Descriptions, note contents and raw reports are excluded.
To turn off MCP, set `MCP_ENABLED=false` and run `docker compose up -d`.
This does not revoke existing credentials.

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
| `MCP_ENABLED` | `false` | Set to `true` to enable the read-only MCP endpoint. |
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
