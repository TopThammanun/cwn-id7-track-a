#!/usr/bin/env bash
# CoolerCheck serving cluster on the rented box: detect servers (FastAPI, 127.0.0.1 only) behind NGINX :8080.
#
#   cluster.sh apikey                 write /etc/nginx/hw_api_key.conf (+ ~/hw/run/api_key) from $AI_API_KEY
#   cluster.sh c1                     1 process GPU 0 port 8101, MAX_BATCH=1               + nginx_c1.conf
#   cluster.sh c2                     1 process GPU 0 port 8101, MAX_BATCH=32 MAX_WAIT_MS=5 + nginx_c2.conf
#   cluster.sh c3                     4 processes per GPU: 8101-8104 (GPU 0), 8201-8204 (GPU 1) + nginx.conf
#   cluster.sh model baseline|trained choose the weights (baseline.pt | best.pt); restarts running servers,
#                                     NGINX keeps running (its log stays one continuous file)
#   cluster.sh stop-gpu1              failover: kill -9 every 82xx server at once (NGINX is not told)
#   cluster.sh start-gpu1             start the 82xx servers again (c3 only)
#   cluster.sh status                 servers, NGINX, GPUs
#   cluster.sh stop                   stop NGINX and every server
#   cluster.sh nginx-test             nginx -t on the three configs
#
# CONF_THRESHOLD and IMGSZ come from ~/hw/results/train/train-config.json (one value used everywhere).
# Env overrides: HW_ROOT (/root/hw) PYTHON (python3) NGINX_BIN (nginx) MAX_BATCH_MICRO (32) MAX_WAIT_MS_MICRO (5)
#                PER_GPU_C3 (4) READY_TIMEOUT (600) HW_API_KEY_CONF (/etc/nginx/hw_api_key.conf)
#                HW_SERVER_CMD (offline rehearsal only: command that replaces uvicorn; gets PORT etc. by env)
set -u
SERVE_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
HW=${HW_ROOT:-/root/hw}
RESULTS=$HW/results
SERVING=$RESULTS/serving
WEIGHTS=$RESULTS/train/weights
TRAIN_CONFIG=$RESULTS/train/train-config.json
RUN=$HW/run
LOGS=$RUN/logs
STATE=$RUN/cluster.state
MODEL_FILE=$RUN/model
PY=${PYTHON:-python3}
NGINX_BIN=${NGINX_BIN:-nginx}
KEY_INCLUDE=${HW_API_KEY_CONF:-/etc/nginx/hw_api_key.conf}
MAX_BATCH_MICRO=${MAX_BATCH_MICRO:-32}
MAX_WAIT_MS_MICRO=${MAX_WAIT_MS_MICRO:-5}
PER_GPU_C3=${PER_GPU_C3:-4}
READY_TIMEOUT=${READY_TIMEOUT:-600}
LB=http://127.0.0.1:8080
mkdir -p "$LOGS" "$SERVING" "$RUN/nginx_tmp"

say() { echo "[cluster] $*"; }
die() { echo "[cluster] ERROR: $*" >&2; exit 1; }
utc() { date -u +%Y-%m-%dT%H:%M:%S.%3NZ; }
http_code() { curl -s -o /dev/null -m 3 -w '%{http_code}' "$1" 2>/dev/null; }
port_of() { echo $(( 8000 + 100 * ($1 + 1) + $2 )); }          # port_of <gpu> <k>: 8101.. / 8201..
gpu_of() { echo $(( $1 / 100 - 81 )); }                         # 81xx -> 0, 82xx -> 1
alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }
conf_of() { case "$1" in c1) echo "$SERVE_DIR/nginx_c1.conf";; c2) echo "$SERVE_DIR/nginx_c2.conf";; c3) echo "$SERVE_DIR/nginx.conf";; esac; }
command -v curl >/dev/null || die "curl is missing (apt-get install -y curl)"
[ "$HW" = /root/hw ] || say "WARNING: HW_ROOT=$HW but nginx*.conf write logs to /root/hw/results/serving"

# shellcheck disable=SC1090
load_state() { CONFIG=""; PORTS=""; MODEL=""; [ -f "$STATE" ] && . "$STATE"; return 0; }

current_model() { if [ -s "$MODEL_FILE" ]; then cat "$MODEL_FILE"; else echo trained; fi; }

model_params() {   # sets MODEL MODEL_PATH CONF IMGSZ
  MODEL=$(current_model)
  case "$MODEL" in
    baseline) MODEL_PATH=$WEIGHTS/baseline.pt;;
    trained)  MODEL_PATH=$WEIGHTS/best.pt;;
    *) die "unknown model '$MODEL' in $MODEL_FILE";;
  esac
  [ -f "$MODEL_PATH" ] || [ -n "${HW_SERVER_CMD:-}" ] || die "weights not found: $MODEL_PATH"
  [ -f "$TRAIN_CONFIG" ] || die "missing $TRAIN_CONFIG"
  read -r CONF IMGSZ < <("$PY" -c "
import json, sys
c = json.load(open(sys.argv[1]))
t, s = c.get('conf_threshold'), c.get('image_size')
if t is None or s is None: sys.exit('conf_threshold / image_size missing in train-config.json')
print('%.2f %d' % (float(t), int(s)))" "$TRAIN_CONFIG") || die "cannot read conf_threshold/image_size"
  [ -n "${CONF:-}" ] || die "conf_threshold missing in $TRAIN_CONFIG (run train/select_threshold.py)"
}

# ---------------------------------------------------------------- servers
server_pid() { cat "$RUN/server_$1.pid" 2>/dev/null; }

launch_server() {   # launch_server <port> <max_batch> <max_wait_ms> <gpu_mem_fraction>
  local port=$1 mb=$2 mw=$3 frac=$4 gpu
  gpu=$(gpu_of "$port")
  (
    cd "$SERVE_DIR" || exit 1
    export CUDA_VISIBLE_DEVICES=$gpu HW_GPU=$gpu PORT=$port MODEL_PATH="$MODEL_PATH" MODEL_NAME="$MODEL" \
           CONF_THRESHOLD="$CONF" IMGSZ="$IMGSZ" MAX_BATCH=$mb MAX_WAIT_MS=$mw GPU_MEM_FRACTION=$frac \
           YOLO_VERBOSE=False OMP_NUM_THREADS=${OMP_NUM_THREADS:-4} PYTHONUNBUFFERED=1
    if [ -n "${HW_SERVER_CMD:-}" ]; then
      # shellcheck disable=SC2086
      nohup setsid $HW_SERVER_CMD > "$LOGS/server_$port.log" 2>&1 < /dev/null &
    else
      nohup setsid "$PY" -m uvicorn server:app --app-dir "$SERVE_DIR" --host 127.0.0.1 --port "$port" \
            --workers 1 --no-access-log --timeout-keep-alive 120 --backlog 2048 --log-level warning \
            > "$LOGS/server_$port.log" 2>&1 < /dev/null &
    fi
    echo $! > "$RUN/server_$port.pid"
  )
}

wait_ready() {   # wait_ready <port>...
  local t0 ready last=-1 port
  t0=$(date +%s)
  while :; do
    ready=0
    for port in "$@"; do
      if [ "$(http_code "http://127.0.0.1:$port/health")" = 200 ]; then ready=$((ready + 1))
      elif ! alive "$(server_pid "$port")"; then
        tail -20 "$LOGS/server_$port.log"; die "server $port died while starting (log: $LOGS/server_$port.log)"
      fi
    done
    [ "$ready" != "$last" ] && { say "servers ready: $ready/$# ($(( $(date +%s) - t0 ))s)"; last=$ready; }
    [ "$ready" = "$#" ] && return 0
    [ $(( $(date +%s) - t0 )) -gt "$READY_TIMEOUT" ] && die "timeout: only $ready/$# servers ready"
    sleep 1
  done
}

kill_servers() {   # kill_servers <signal> <port>...   (waits until every one is gone)
  local sig=$1 port pid pids=() i left; shift
  for port in "$@"; do pid=$(server_pid "$port"); alive "$pid" && pids+=("$pid"); done
  [ ${#pids[@]} -eq 0 ] && return 0
  kill "-$sig" "${pids[@]}" 2>/dev/null
  for i in $(seq 1 100); do
    left=0; for pid in "${pids[@]}"; do alive "$pid" && left=$((left + 1)); done
    [ "$left" = 0 ] && break
    [ "$i" = 40 ] && kill -9 "${pids[@]}" 2>/dev/null
    sleep 0.1
  done
  for port in "$@"; do rm -f "$RUN/server_$port.pid"; done
}

params_for() {   # params_for <config> -> "max_batch max_wait frac"
  case "$1" in
    c1) echo "1 0 0";;
    c2) echo "$MAX_BATCH_MICRO $MAX_WAIT_MS_MICRO 0";;
    c3) echo "$MAX_BATCH_MICRO $MAX_WAIT_MS_MICRO $("$PY" -c "print(round(0.85 / $PER_GPU_C3, 4))")";;
  esac
}

ports_for() {
  case "$1" in
    c1|c2) echo 8101;;
    c3) local k g out=""; for g in 0 1; do for k in $(seq 1 "$PER_GPU_C3"); do out="$out $(port_of $g $k)"; done; done; echo $out;;
  esac
}

start_servers() {   # start_servers <config> <port>...
  local cfg=$1 port mb mw frac; shift
  read -r mb mw frac < <(params_for "$cfg")
  for port in "$@"; do launch_server "$port" "$mb" "$mw" "$frac"; done
  wait_ready "$@"
}

# ---------------------------------------------------------------- nginx
nginx_master() { local p; p=$(cat "$RUN/nginx.pid" 2>/dev/null); alive "$p" && echo "$p"; }

stop_nginx() {
  local m i w; m=$(nginx_master)
  [ -z "$m" ] && return 0
  w=$(pgrep -P "$m" 2>/dev/null)
  kill -QUIT "$m" 2>/dev/null
  for i in $(seq 1 100); do alive "$m" || break; sleep 0.1; done
  # shellcheck disable=SC2086
  alive "$m" && kill -9 "$m" $w 2>/dev/null
  for i in $(seq 1 50); do [ "$(http_code "$LB/lb/health")" = 000 ] && break; sleep 0.1; done
  return 0
}

start_nginx() {   # start_nginx <conf>
  local conf=$1 i
  [ -f "$KEY_INCLUDE" ] || die "missing $KEY_INCLUDE: export AI_API_KEY=... && bash cluster.sh apikey"
  "$NGINX_BIN" -t -c "$conf" > "$LOGS/nginx_test.log" 2>&1 || { cat "$LOGS/nginx_test.log"; die "nginx -t failed for $conf"; }
  "$NGINX_BIN" -c "$conf" || die "nginx did not start"
  for i in $(seq 1 50); do [ "$(http_code "$LB/lb/health")" = 200 ] && return 0; sleep 0.1; done
  die "nginx did not open :8080"
}

check_through_nginx() {   # every upstream must answer /health through NGINX with the right model
  local total=$1 seen="" i hdr up model
  [ -n "${MODEL:-}" ] || die "internal: MODEL is empty"
  for i in $(seq 1 $((total * 6))); do
    hdr=$(curl -s -m 5 -D - "$LB/health" | tr -d '\r')
    up=$(echo "$hdr" | awk 'tolower($1)=="x-upstream:"{print $2}')
    model=$(echo "$hdr" | tail -1 | "$PY" -c "import json,sys; print(json.load(sys.stdin).get('model'))" 2>/dev/null)
    [ "$model" = "$MODEL" ] || die "upstream $up answers model=$model, expected $MODEL"
    case " $seen " in *" $up "*) ;; *) seen="$seen $up";; esac
    [ "$(echo $seen | wc -w)" = "$total" ] && break
  done
  [ "$(echo $seen | wc -w)" = "$total" ] || die "nginx reached only:$seen (expected $total upstreams)"
  say "through nginx: all $total upstream(s) answer model=$MODEL"
}

# ---------------------------------------------------------------- commands
cmd_config() {   # c1 | c2 | c3
  local cfg=$1 conf ports n
  conf=$(conf_of "$cfg")
  load_state                     # old PORTS to stop; must come before model_params (it resets MODEL)
  local old_ports=$PORTS
  model_params
  if [ "$cfg" = c3 ] && command -v nvidia-smi >/dev/null; then
    n=$(nvidia-smi --query-gpu=index --format=csv,noheader | wc -l)
    [ "$n" -ge 2 ] || die "c3 needs 2 GPUs, found $n"
  fi
  say "$cfg: model=$MODEL ($(basename "$MODEL_PATH")) conf_threshold=$CONF imgsz=$IMGSZ nginx=$(basename "$conf")"
  stop_nginx
  # shellcheck disable=SC2086
  kill_servers TERM $old_ports
  ports=$(ports_for "$cfg")
  # shellcheck disable=SC2086
  start_servers "$cfg" $ports
  start_nginx "$conf"
  # shellcheck disable=SC2086
  check_through_nginx "$(echo $ports | wc -w)"
  printf 'CONFIG=%s\nPORTS="%s"\nMODEL=%s\nSTARTED_UTC=%s\n' "$cfg" "$ports" "$MODEL" "$(utc)" > "$STATE"
  say "READY $cfg: nginx :8080 -> [$ports] model=$MODEL"
}

cmd_model() {
  local m=${1:-}
  case "$m" in baseline|trained) ;; *) die "usage: cluster.sh model baseline|trained";; esac
  echo "$m" > "$MODEL_FILE"
  load_state
  if [ -z "$CONFIG" ]; then say "model=$m (no config running; used by the next c1/c2/c3)"; return 0; fi
  model_params
  say "switching running $CONFIG to model=$m: restarting servers [$PORTS], nginx keeps running"
  # shellcheck disable=SC2086
  kill_servers TERM $PORTS
  # shellcheck disable=SC2086
  start_servers "$CONFIG" $PORTS
  # reload = fresh nginx workers: no cached keep-alive connections or failure marks from the old servers;
  # the log files are reopened in append mode, so the access log stays one continuous file
  if [ -n "$(nginx_master)" ]; then kill -HUP "$(nginx_master)"; sleep 1; else start_nginx "$(conf_of "$CONFIG")"; fi
  # shellcheck disable=SC2086
  check_through_nginx "$(echo $PORTS | wc -w)"
  sed -i "s/^MODEL=.*/MODEL=$m/" "$STATE"
  say "READY $CONFIG model=$m"
}

cmd_stop_gpu1() {
  local port pid pids=() ports=() ups="" t i left
  load_state
  [ "$CONFIG" = c3 ] || die "stop-gpu1 needs config c3 (running: ${CONFIG:-none})"
  for port in $PORTS; do
    [ "$(gpu_of "$port")" = 1 ] || continue
    pid=$(server_pid "$port")
    alive "$pid" && { pids+=("$pid"); ports+=("$port"); ups="$ups,127.0.0.1:$port"; }
  done
  [ ${#pids[@]} -gt 0 ] || die "no running GPU 1 server found"
  t=$(utc)
  kill -9 "${pids[@]}" 2>/dev/null           # one call: the whole GPU 1 group dies at the same moment
  for i in $(seq 1 100); do
    left=0; for pid in "${pids[@]}"; do alive "$pid" && left=$((left + 1)); done
    [ "$left" = 0 ] && break; sleep 0.02
  done
  [ "$left" = 0 ] || die "$left GPU 1 server(s) still alive"
  for port in "${ports[@]}"; do rm -f "$RUN/server_$port.pid"; done
  echo "KILLED_GPU=1 KILLED_UTC=$t" >> "$STATE"
  echo "STOP_UTC=$t STOPPED_UPSTREAMS=${ups#,} SIGNAL=KILL"
}

cmd_start_gpu1() {
  local port gports=""
  load_state
  [ "$CONFIG" = c3 ] || die "start-gpu1 needs config c3 (running: ${CONFIG:-none})"
  model_params
  for port in $PORTS; do [ "$(gpu_of "$port")" = 1 ] && gports="$gports $port"; done
  echo "RESTART_UTC=$(utc) PORTS=$(echo $gports | tr ' ' ',')"
  # shellcheck disable=SC2086
  start_servers c3 $gports
  sed -i '/^KILLED_/d' "$STATE"
  say "GPU 1 servers back: [$gports]"
}

cmd_stop() {
  load_state
  stop_nginx
  # shellcheck disable=SC2086
  kill_servers TERM $PORTS
  rm -f "$STATE"
  say "stopped nginx and servers"
}

cmd_status() {
  local port pid code info bad=0
  load_state
  say "config=${CONFIG:-none} model(next/now)=$(current_model)/${MODEL:-none} ports=[${PORTS:-}]"
  for port in $PORTS; do
    pid=$(server_pid "$port")
    code=$(http_code "http://127.0.0.1:$port/health")
    info=$(curl -s -m 3 "http://127.0.0.1:$port/health" 2>/dev/null | "$PY" -c "
import json, sys
try:
    h = json.load(sys.stdin)
    print('model=%s gpu=%s conf=%s imgsz=%s max_batch=%s queue=%s images=%s' % (h['model'], h['gpu'],
          h['conf_threshold'], h['imgsz'], h['max_batch'], h['queue_len'], h.get('images')))
except Exception:
    print('-')")
    { alive "$pid" && [ "$code" = 200 ]; } || bad=$((bad + 1))
    echo "  server 127.0.0.1:$port pid=${pid:--} health=$code $info"
  done
  code=$(http_code "$LB/lb/health")
  echo "  nginx :8080 master=$(nginx_master || echo -) lb_health=$code"
  [ -n "$PORTS" ] && [ "$code" != 200 ] && bad=$((bad + 1))
  command -v nvidia-smi >/dev/null && nvidia-smi --query-gpu=index,memory.used,utilization.gpu --format=csv,noheader | sed 's/^/  gpu /'
  [ "$bad" = 0 ] && say "status: OK" || { say "status: $bad problem(s)"; return 1; }
}

cmd_apikey() {
  [ -n "${AI_API_KEY:-}" ] || die "export AI_API_KEY=<the same key as AI_API_KEY in the web .env> first"
  echo "$AI_API_KEY" | grep -Eq '^[A-Za-z0-9._~+/=-]{16,200}$' || die "AI_API_KEY must be 16-200 chars of [A-Za-z0-9._~+/=-]"
  mkdir -p "$(dirname "$KEY_INCLUDE")"
  # "Bearer <key>" longer than ~40 chars does not fit the default 64-byte map hash bucket (nginx -t: could not build map_hash)
  ( umask 077
    printf 'map_hash_bucket_size 256;\nmap $http_authorization $hw_api_key_ok {\n    default 0;\n    "Bearer %s" 1;\n}\n' "$AI_API_KEY" > "$KEY_INCLUDE"
    printf '%s\n' "$AI_API_KEY" > "$RUN/api_key" )
  chmod 600 "$KEY_INCLUDE" "$RUN/api_key"
  say "API key written to $KEY_INCLUDE and $RUN/api_key (chmod 600, not printed)"
  if [ -n "$(nginx_master)" ]; then kill -HUP "$(nginx_master)" && say "nginx reloaded"; fi
}

cmd_nginx_test() {
  local c
  [ -f "$KEY_INCLUDE" ] || die "missing $KEY_INCLUDE (cluster.sh apikey)"
  for c in nginx_c1.conf nginx_c2.conf nginx.conf; do
    "$NGINX_BIN" -t -c "$SERVE_DIR/$c" 2>&1 | sed "s/^/  [$c] /"
  done
}

case "${1:-}" in
  c1|c2|c3)   cmd_config "$1";;
  model)      shift; cmd_model "${1:-}";;
  stop-gpu1)  cmd_stop_gpu1;;
  start-gpu1) cmd_start_gpu1;;
  status)     cmd_status;;
  stop)       cmd_stop;;
  apikey)     cmd_apikey;;
  nginx-test) cmd_nginx_test;;
  *) sed -n '2,20p' "$0"; exit 2;;
esac
