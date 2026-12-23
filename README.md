# Castrum

Castrum is a self-hosted management framework for pentesters to track and manage hosts, services, and findings during testing. It is designed to be an AI-assisted pentesting framework, allowing you to connect your favorite capable AI-client to the MCP to help track your test.

**Beta release:** Castrum is still being tested. Please report bugs and feature requests through the project's issue tracker.

Each engagement is intended to use a new, short-lived Castrum instance and database. As such in-place upgrades and database migrations are not supported.

## What you can do

- Create projects and manage hosts, services, and findings manually.
- Import Nmap XML, Nmap greppable (`.gnmap`), and Nessus (`.nessus`) reports. Imports run in the background, show progress and history, and merge hosts and services with existing records.
- Track workflow status for hosts and services, and review a finding separately on each affected host.
- Add notes and review recent account and agent activity.
- Create additional user accounts. Every user can access and change every project.
- Optionally give an MCP agent access to selected projects. Agent access starts read-only; write access must be enabled separately.


## Run with Docker

From the repository root, create a local configuration file:

```bash
test -f .env || cp .env.example .env
```

Edit `.env` before starting, especially `POSTGRES_PASSWORD`. The defaults bind the web app to `127.0.0.1:3000`. MCP starts disabled and can be enabled after sign-in from Account settings.

```bash
docker compose up -d --build
docker compose logs app
```

On first startup, the app prints a temporary password in its logs. Open [Castrum](http://127.0.0.1:3000), sign in as `castrum` within 24 hours, and set a new password of 12–128 characters. Keep the temporary password and application logs private.


### Configuration

| Setting | Default | Purpose |
| --- | --- | --- |
| `POSTGRES_USER`, `POSTGRES_DB` | `castrum` | Database identity for a new instance. |
| `POSTGRES_PASSWORD` | `castrum` | Database password; change before first start. |
| `APP_BIND_IP` | `127.0.0.1` | Address on which Docker publishes the web app. |
| `AUTH_IDLE_TIMEOUT_MINUTES` | `30` | Session inactivity limit. |
| `AUTH_SESSION_LIFETIME_HOURS` | `24` | Maximum session lifetime. |
| `IMPORT_MAX_MB` | `1024` | Per-file upload limit in MiB. |
| `IMPORT_MAX_HOST_MCHARS` | `32` | Maximum size of one XML host or greppable line, in units of 1,048,576 characters. |
| `MCP_ORIGIN` | `http://127.0.0.1:3000` | Exact public origin used by MCP clients, without `/mcp`.  |
| `MCP_LOG_LEVEL` | `error` | MCP diagnostics: `off`, `error`, `info`, or `debug`. |

Compose constructs `DATABASE_URL` from the `POSTGRES_*` settings and sets `NODE_ENV=production`. Leave those entries alone for the Docker setup. MCP's on/off setting is stored with the instance data, not in `.env`; an old `MCP_ENABLED` entry has no effect. See [`.env.example`](.env.example) for the complete template.

## Work on an engagement

1. Create a project from the Projects page.
2. Add hosts, services, and findings manually, or open **Import scans** to upload reports. You can select multiple files or drop them on the import page. Keep that page open until the uploads finish; processing continues in the background once each file is queued.
3. Review imported records. Update host and service statuses, connect findings to affected hosts, and track each host's finding review separately. Add notes as needed.
4. Use the project's summary, host, service, and finding pages to follow progress. The import page shows job status and supports cancellation or retry where available.

The import limit applies to each file. Large reports also depend on available disk space and the worker's memory limit. For a single unusually large XML host or greppable line, adjust `IMPORT_MAX_HOST_MCHARS` on the worker.

**Clearing data:** The import page can clear a project's data while keeping its name and description. Deleting a project also removes the project itself. Both actions remove manual entries, reviews, notes, import history, and staged reports; they require typing the project name to confirm.

## Account access

Use **Account settings** to change your password, sign out of your sessions, review recent activity, manage agents, and open **Users**. Changing your password keeps the current browser signed in and revokes your other sessions.

Any signed-in user can create another account from **Account settings → Users**. All users have the same access to every project; there are no separate roles. The new account's temporary password is displayed once, expires after 24 hours, and must be changed at first sign-in. Share it privately with the new user.

If the temporary password expires or you lose access, run:

```bash
docker compose exec app castrum reset-password
```

This resets the `castrum` account, signs out its sessions, revokes its agent tokens, and prints a new temporary password that expires after 24 hours. You will be prompted to change it after signing in. To reset another account, add its username: `docker compose exec app castrum reset-password <username>`.

## Optional MCP access

MCP is off by default. Its switch is on **Account settings → Manage agents** and takes effect immediately, without rebuilding or restarting the app. The switch applies to the whole instance; agents and tokens belong to the user who creates them.

1. Create at least one project, then open **Account settings → Manage agents** and select **Enable MCP**. The page shows the MCP URL based on `MCP_ORIGIN`.
2. Select **New agent**, give it a name, and choose the projects it may access. New agents start with read-only access. Project selections can be changed later.
3. Select **Generate token** for the agent, choose a lifetime of 1–365 days, and copy the token when shown. The token cannot be viewed again. Keep it private.
4. Optionally, the agent can add new findings, hosts, and services, or update existing. To allow write actions, use the **Enable writes** button.
5. Configure an MCP client for **Streamable HTTP** using the URL shown on the Agents page and an `Authorization: Bearer <token>` header. For the default local setup, use `http://127.0.0.1:3000/mcp`. Ask the client to call `list_projects` to confirm it can see only the assigned projects.

The client must use the same hostname and protocol configured in `MCP_ORIGIN`; `localhost` and `127.0.0.1` are not interchangeable here. Set `MCP_ORIGIN` to the origin alone, with no trailing slash or path. 

Write-enabled agents can import new Nessus and Nmap scan files, though larger files require  an API call rather than using the direct MCP tool. Depending on your AI client, they may be able to handle this API call.

Disabling MCP blocks all MCP connections and agent uploads immediately; existing unexpired tokens work again if MCP is re-enabled. Disabling one agent suspends its tokens until that agent is enabled again. Revoking a token is permanent. Agent changes and writes appear in the activity history. Grant only the projects needed and revoke tokens when they are no longer needed.

## Inspiration Credit

This project was inspired by [lair-framework](https://github.com/lair-framework)

## License

[MIT](LICENSE)
