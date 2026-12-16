-- CoolerCheck schema · idempotent (applied by start.mjs on every container start)
CREATE TABLE IF NOT EXISTS users (
  id            serial PRIMARY KEY,
  username      text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('staff', 'reviewer', 'admin')),
  unit          text NULL CHECK (unit IN ('U1', 'U2'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      text PRIMARY KEY,
  user_id    int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS batches (
  id         bigserial PRIMARY KEY,
  user_id    int NOT NULL REFERENCES users(id),
  unit       text NOT NULL,
  urgent     boolean NOT NULL,
  item_count int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- items is also the Outbox: status QUEUED = waiting for the Dispatcher
CREATE TABLE IF NOT EXISTS items (
  id              bigserial PRIMARY KEY,
  batch_id        bigint NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  unit            text NOT NULL,
  urgent          boolean NOT NULL,
  item_name       text NOT NULL,
  position        int NOT NULL,
  filename        text NULL,
  content_text    text NULL,
  status          text NOT NULL DEFAULT 'QUEUED'
                  CHECK (status IN ('QUEUED', 'PROCESSING', 'OK', 'WARN', 'ALERT', 'INVALID', 'ERROR')),
  original_status text NULL,
  seq             bigint NULL,
  attempts        int NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  upstream        text NULL,
  request_id      text NULL,
  raw             jsonb NULL,
  answer          jsonb NULL,
  reasons         text NULL,
  error           text NULL,
  reply           text NULL,
  ttft_ms         int NULL,
  received_at     timestamptz NOT NULL DEFAULT clock_timestamp(),
  submit_date     date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Bangkok')::date),
  picked_at       timestamptz NULL,
  finished_at     timestamptz NULL,
  overridden      boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS items_outbox_idx ON items (urgent, id) WHERE status = 'QUEUED';
CREATE INDEX IF NOT EXISTS items_pending_idx ON items (urgent) WHERE status IN ('QUEUED', 'PROCESSING');
CREATE INDEX IF NOT EXISTS items_unit_idx ON items (unit, id DESC);
CREATE INDEX IF NOT EXISTS items_day_idx ON items (submit_date, unit);

CREATE TABLE IF NOT EXISTS item_blobs (
  item_id bigint PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  mime    text NOT NULL,
  data    bytea NOT NULL
);

-- append-only history of reviewer overrides (G8)
CREATE TABLE IF NOT EXISTS overrides (
  id          bigserial PRIMARY KEY,
  item_id     bigint NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  from_status text NOT NULL,
  to_status   text NOT NULL,
  reason      text NOT NULL,
  user_id     int NOT NULL REFERENCES users(id),
  username    text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dispatcher_state (
  id            int PRIMARY KEY CHECK (id = 1),
  paused        boolean NOT NULL DEFAULT false,
  seq_counter   bigint NOT NULL DEFAULT 0,
  urgent_streak int NOT NULL DEFAULT 0
);
INSERT INTO dispatcher_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS upstream_stats (
  upstream     text PRIMARY KEY,
  resp_count   bigint NOT NULL DEFAULT 0,
  last_ok_at   timestamptz NULL,
  last_fail_at timestamptz NULL,
  last_result  text NULL
);
ALTER TABLE upstream_stats ADD COLUMN IF NOT EXISTS last_resp_at timestamptz NULL;
