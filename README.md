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

> [!WARNING]
> Castrum is currently a single-user app with no login. Anyone who can reach the web
> port can read, change or delete project data. Keep it on a trusted machine.

## Run with Docker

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

Open [Castrum](http://127.0.0.1:3000), create a project and go to **Import**.
Upload a Nessus `.nessus`
file, Nmap XML or greppable output. Keep the page open until the upload
finishes. Once the file is queued, you can leave and check progress later.

Keep your original reports separately. Castrum removes successful uploads
after processing and retains failed uploads for retry for 24 hours.

## Configure `.env`

Edit `.env` in the repository root. The defaults in [`.env.example`](.env.example)
suit most local installations once you've changed the database password.

| Setting | Default | When to change it |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | `castrum` | Set before the first start. Editing this later won't reset the password in an existing database. |
| `POSTGRES_USER`, `POSTGRES_DB` | `castrum` | Change before the first start if you prefer a different database user or database name. |
| `APP_BIND_IP` | `127.0.0.1` | Keep for local use. For trusted LAN access, use the Docker host's LAN address, such as `192.168.1.20`, and restrict access to the web port. |
| `IMPORT_MAX_MB` | `1024` | Maximum upload size per file in MiB. Set to `2048` for 2 GiB reports if you have enough disk space. |
| `IMPORT_MAX_HOST_MCHARS` | `32` | Raise only if one XML host or text line exceeds the parser limit. Each unit is 1,048,576 characters. The worker has a 1 GiB memory limit. |

Compose builds `DATABASE_URL` from the `POSTGRES_*` settings and keeps
PostgreSQL internal. It sets `NODE_ENV` and `EVIDENCE_PATH` directly.
You can leave those three entries alone.

Apply changes with `docker compose up -d`. If you changed `APP_BIND_IP`,
open the new address on port `3000`.


## License

[MIT](LICENSE)
