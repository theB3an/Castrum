# Castrum

Castrum is a self-hosted workspace for pentesters to track and manage hosts, services, and findings during testing. This project was inspired by [lair-framework](https://github.com/lair-framework). It is designed to be an AI-assisted pentesting framework. Allowing you to connect your favorite AI to the mcp to help track your tasks and update your project.

**This project is still in alpha stage so bugs are likely, but I wanted to share it with the world. I will include a more thorough user guide once it is ready for a stable 1.0. Feel free to open issues and feature requests to contribute!**

Castrum can ingest .nessus and nmap xml/gnmap files, it will then parse it to organize the findings, hosts, and services discovered. The tester can then track validation statuses on a per occurence basis and add manually discovered findings, hosts, and services.  

Castrum was developed with the help of AI.

Each engagement uses a fresh, short-lived instance and database. In-place upgrades are not supported.


## Run with Docker

From the repository root, create a local configuration file.

```bash
test -f .env || cp .env.example .env
```

Edit `.env` in the repository root. The defaults in [`.env.example`](.env.example)
suit most local installations once you've changed the database password.

| Setting | Default | When to change it |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | `castrum` | Set before the first start. Editing this later won't reset the password in an existing database. |
| `POSTGRES_USER`, `POSTGRES_DB` | `castrum` | Change before the first start if you prefer a different database user or database name. |
| `APP_BIND_IP` | `127.0.0.1` | Keep for local use or SSH forwarding. Restrict access to the proxy if using HTTPS. |
| `MCP_ENABLED` | `false` | Set to `true` to enable the MCP endpoint and agent uploads. |
| `MCP_LOG_LEVEL` | `error` | MCP diagnostics in app logs. Choose `off`, `error`, `info` or `debug`. |
| `MCP_ORIGIN` | `http://127.0.0.1:3000` | Exact origin clients use, without the `/mcp` path. |
| `AUTH_IDLE_TIMEOUT_MINUTES` | `30` | Positive whole minutes of inactivity before sign-out. |
| `AUTH_SESSION_LIFETIME_HOURS` | `24` | Maximum session lifetime in whole hours. |
| `IMPORT_MAX_MB` | `1024` | Maximum upload size per file in MiB. Set to `2048` for 2 GiB reports if you have enough disk space. |
| `IMPORT_MAX_HOST_MCHARS` | `32` | Raise only if one XML host or text line exceeds the parser limit. Each unit is 1,048,576 characters. The worker has a 1 GiB memory limit. |

Compose builds `DATABASE_URL` from the `POSTGRES_*` settings and keeps
PostgreSQL internal. It sets `NODE_ENV` directly.
You can leave those two entries alone.


Build and start the app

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
`npm run db:push && npm run build:auth && node build/auth-cli.cjs init`
against a fresh database.

## Manage access

Use the account menu to change your password or sign out. Changing the password keeps this browser signed in and revokes other sessions.

If the temporary password expires or you lose access, run the following command on the Docker host.

```bash
docker compose exec app castrum reset-password
```

This signs out every session, revokes all agent tokens and prints a fresh 24-hour temporary password in your terminal. You'll be prompted to change it on sign-in.

## Optional MCP

MCP is off by default. To connect an AI client locally, set `MCP_ENABLED=true` in `.env`. In **Account settings → Manage agents**, create an agent, assign projects and generate a token.

Connect using **Streamable HTTP** at `http://127.0.0.1:3000/mcp` with
`Authorization: Bearer <token>`. Try “List my Castrum projects.” Agents start read-only. Enable writes explicitly for edits and report imports.

## License

[MIT](LICENSE)
