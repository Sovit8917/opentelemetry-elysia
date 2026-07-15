# Elysia + OpenTelemetry + OpenObserve (Setup B — buffered)

Architecture:

```
Elysia app  →  otel-collector (always on, disk-backed queue)  →  OpenObserve (can be stopped/started freely)
```

The app only ever talks to the collector. The collector authenticates to
OpenObserve and queues data to disk if OpenObserve is unreachable, then
replays it automatically once OpenObserve comes back up.

## Default credentials (change before real use)

```
Email:    admin@example.com
Password: AdminPassword123!
```

OpenObserve enforces a password policy: 8-128 characters, at least one
uppercase, one lowercase, one digit, and one special character. If you
change the password, you must also regenerate the base64 auth header in
`otel-config.yaml`:

```powershell
# PowerShell
$bytes = [System.Text.Encoding]::UTF8.GetBytes("your_email:your_password")
[Convert]::ToBase64String($bytes)
```

```bash
# bash / macOS / Linux
echo -n "your_email:your_password" | base64
```

Paste the result into `otel-config.yaml` under `exporters.otlphttp/openobserve.headers.Authorization`,
replacing `Basic <old_value>` with `Basic <new_value>`.

## Run it

```bash
docker compose up -d --build
docker compose ps
```

Wait for all three containers (`openobserve`, `otel_buffer`, `elysia-app`) to show `Up`/`Running`.

## Test it

```bash
curl http://localhost:3000/
curl http://localhost:3000/user/42
```

Wait ~10 seconds (spans are batched, not sent instantly), then open:

```
http://localhost:5080
```

Log in with the credentials above, go to **Traces**, select the `default` stream.

## Files

- `src/index.ts` — the Elysia app with two sample routes
- `src/instrumentation.ts` — OpenTelemetry plugin setup, exports to the collector
- `bunfig.toml` — preloads instrumentation.ts before the app starts (needed for instrumentations that must patch modules before import, e.g. `pg`)
- `Dockerfile` — builds the app image
- `docker-compose.yml` — wires up app + collector + OpenObserve
- `otel-config.yaml` — collector config: receives OTLP, buffers to disk, exports to OpenObserve with auth + infinite retry

## Turning OpenObserve off/on to save resources

```bash
docker compose stop openobserve
# ... do other work, traces queue up on disk in the otel_queue volume ...
docker compose start openobserve
# collector flushes the queued traces automatically
```

The app and collector never need to be restarted for this.

## Troubleshooting

**No data in OpenObserve after requests:**
```bash
docker compose logs app --tail 50
docker compose logs otel-collector --tail 50
docker compose logs openobserve --tail 50
```

**OpenObserve container keeps restarting/exiting:**
Almost always the password policy — check `docker compose logs openobserve`
for a line like `ZO_ROOT_USER_PASSWORD is too weak`. Fix the password in
`docker-compose.yml`, regenerate the base64 header, run `docker compose down -v`
(the `-v` wipes the volume so the new password actually takes effect), then
`docker compose up -d --build` again.

**Port 3000 already in use / wrong process responding:**
Make sure no local `bun run dev` is running on the host at the same time
as the Docker container — both will try to bind port 3000.
```bash
docker compose ps
netstat -ano | findstr :3000   # Windows
lsof -i :3000                   # macOS/Linux
```

**Spans named `anonymous` in traces:**
Convert arrow functions in Elysia lifecycle hooks (`.derive`, `.onBeforeHandle`,
etc.) to named functions — Elysia's OpenTelemetry plugin uses the function
name as the span name.

## Setup A (direct to OpenObserve, no buffer)

If you don't need the buffering behavior, you can skip the collector
entirely and point `src/instrumentation.ts` straight at OpenObserve with
an `OTEL_EXPORTER_OTLP_TRACES_HEADERS` env var for auth. Ask if you'd like
that version instead.
