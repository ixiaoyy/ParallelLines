#!/bin/sh
# 日常换版只持工作台锁，首次挂载才持共享 TLS 锁，read_live 由同一提交的只读脚本提供。
set -eu
TARGET_SHA="$1"
REPO=parallellines-desk-web
MARKER=.deployment/desk-enabled
PENDING=.deployment/desk-release-pending
ROOT=.deployment/desk-root-enabled
mkdir -p .deployment
for path in "$MARKER" "$PENDING" "$ROOT"; do
  test ! -L "$path"
  test ! -e "$path" || test -f "$path"
done

# 不相信构建前的标记快照；容器实际版本、镜像 ID 和待恢复状态均须匹配。
live=$(read_live)
test "$live" = "$EXPECTED"
previous=disabled
if test -f "$MARKER"; then
  previous=$(cat "$MARKER")
  case "$previous" in ''|*[!a-f0-9]*) exit 1 ;; esac
  test "${#previous}" -eq 40
else
  # 仅显式首次启用才允许添加挂载；自动更新和版本恢复不能开站。
  test "$MODE" = manual
  test "$live" = disabled
  test ! -e "$ROOT"
fi

# 既有机房配方仅用作运行约束，不能拿其他版本的 compose 或挂载替代。
if sudo -n docker compose version >/dev/null 2>&1; then
  COMPOSE="sudo -n docker compose"
else
  COMPOSE="sudo -n docker-compose"
fi
if test "$previous" = disabled; then
  . .github/scripts/select_compose_files.sh
  COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.desk.yml"
fi

# 只检查当前网关的工作台只读挂载，不打印其他服务路径或环境。
check_mounts() {
  gateway=$(sudo -n docker ps --no-trunc --filter label=com.docker.compose.project=parallellines \
    --filter label=com.docker.compose.service=nginx --filter label=com.docker.compose.oneoff=False \
    --format '{{.ID}}')
  test "${#gateway}" -eq 64
  mounts=$(sudo -n docker inspect --format '{{range .Mounts}}{{println .Source .Destination .RW}}{{end}}' "$gateway")
  printf '%s\n' "$mounts" | grep -Fxq "$PWD/deploy/nginx/desk-main.conf /etc/nginx/desk-main/desk.conf false"
  if test -f "$ROOT"; then
    printf '%s\n' "$mounts" | grep -Fxq "$PWD/deploy/nginx/desk-root-switch.conf /etc/nginx/desk-main/root-switch.conf false"
  elif printf '%s\n' "$mounts" | grep -Fq ' /etc/nginx/desk-main/root-switch.conf '; then
    return 1
  fi
}

# 校验源码标签和本地不可变镜像 ID，不以名称相同代替实际镜像。
image_id() {
  label=$(sudo -n docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$1") || return 1
  test "$label" = "$2" || return 1
  sudo -n docker image inspect --format '{{.Id}}' "$1" || return 1
}

if test "$previous" != disabled; then
  check_mounts
  previous_id=$(image_id "$REPO:$previous" "$previous")
  test -n "$previous_id"
fi
case "$MODE" in
  rollback)
    # 恢复必须同时命中预期在用版本和已登记的旧镜像，禁止用 candidate 代替。
    test "$previous" = "$ROLLBACK_FROM"
    test "$previous" != "$TARGET_SHA"
    image="$REPO:$TARGET_SHA"
    wanted=$(image_id "$image" "$TARGET_SHA")
    ;;
  manual|automatic)
    image="$REPO:candidate-$TARGET_SHA"
    wanted=$(image_id "$REPO:$STAGED" "$TARGET_SHA")
    test "$wanted" = "$LOADED_ID"
    existing=$(sudo -n docker image ls -q "$REPO:$TARGET_SHA")
    if test -n "$existing"; then
      existing_id=$(image_id "$REPO:$TARGET_SHA" "$TARGET_SHA")
      test "$existing_id" = "$wanted"
    fi
    sudo -n docker tag "$REPO:$STAGED" "$image"
    ;;
  *) exit 1 ;;
esac
test -n "$wanted"
work=$(mktemp -d .deployment/.desk-switch.XXXXXX)
override="$work/compose.yml"
restore=no

# 从本机 HTTPS 网关读取首响应，不能用重定向、旧页面或 SPA 返回的 HTML 代替脚本。
probe() {
  result=$(curl --silent --show-error --noproxy '*' --connect-timeout 3 --max-time 7 \
    --max-filesize 8388608 --resolve pingxingxian.space:443:127.0.0.1 \
    -H 'Accept-Encoding: identity' -H 'Cache-Control: no-cache' \
    -o "$work/page" -w '%{http_code}:%{content_type}' "https://pingxingxian.space$1") || return 1
  case "$2:$result" in
    html:200:text/html*|js:200:application/javascript*|js:200:text/javascript*) ;;
    *) return 1 ;;
  esac
  cmp -s "$work/$2" "$work/page"
}

# 只继承 desk-web，使用原项目网络；不触发其他服务，不依赖服务器上已有新发布脚本。
activate() {
  printf 'services:\n  desk-web:\n    extends:\n      file: %s/docker-compose.desk.yml\n      service: desk-web\n    image: %s\n' \
    "$PWD" "$1" > "$override"
  $COMPOSE -p parallellines --project-directory "$PWD" --env-file /dev/null -f "$override" up -d --no-deps --no-build --force-recreate desk-web
  container=$($COMPOSE -p parallellines --project-directory "$PWD" --env-file /dev/null -f "$override" ps -q desk-web)
  test -n "$container"
  test "$(sudo -n docker inspect --format '{{.Image}}' "$container")" = "$2"
  i=0
  until test "$(sudo -n docker inspect --format '{{.State.Health.Status}}' "$container")" = healthy; do
    i=$((i + 1))
    test "$i" -lt 30
    sleep 2
  done
  if test "$previous" = disabled; then
    $COMPOSE $COMPOSE_FILES up -d --no-deps --no-build nginx
    $COMPOSE $COMPOSE_FILES exec -T nginx nginx -t
    $COMPOSE $COMPOSE_FILES exec -T nginx nginx -s reload
    check_mounts
  fi
  sudo -n docker exec "$container" cat /usr/share/nginx/html/index.html > "$work/html"
  # 旧的已发布镜像可无标记；新构建必须携带对应源提交，不静默接受旧版本的 200。
  if test "$4" = required || grep -Fq 'name="desk-revision"' "$work/html"; then
    grep -Fq "<meta name=\"desk-revision\" content=\"$3\">" "$work/html"
  fi
  script=$(sed -nE 's/.*<script[^>]*type="module"[^>]*src="\/desk\/assets\/([A-Za-z0-9_.-]+\.js)".*/\1/p' "$work/html")
  case "$script" in ''|*[!a-zA-Z0-9_.-]*) exit 1 ;; esac
  sudo -n docker exec "$container" cat "/usr/share/nginx/html/assets/$script" > "$work/js"
  test -s "$work/js"
  # 网关动态 DNS 可能尚指向旧容器，只有读请求可在短窗口内重复。
  i=0
  until probe /desk/ html && { test ! -f "$ROOT" || probe / html; }; do
    i=$((i + 1))
    test "$i" -lt 8
    sleep 2
  done
  probe "/desk/assets/$script" js
}

# 失败自动复原并复核旧入口；强制中断或恢复失败时保留 pending 和上次成功标签。
finish() {
  status=$?
  trap - EXIT
  trap 'rm -f "$override" "$work/page" "$work/html" "$work/js" "$work/state"; rmdir "$work"' EXIT
  if test "$restore" = yes && test "$previous" != disabled; then
    echo "[desk] restoring revision=$previous" >&2
    activate "$REPO:$previous" "$previous_id" "$previous" optional
    sudo -n docker tag "$REPO:$previous" "$REPO:local"
    printf '%s\n' "$previous" > "$work/state"
    mv -f "$work/state" "$MARKER"
    rm -f "$PENDING"
    echo "[desk] restored revision=$previous" >&2
  fi
  exit "$status"
}
trap finish EXIT
printf '%s:%s\n' "$previous" "$TARGET_SHA" > "$work/state"
mv -f "$work/state" "$PENDING"
restore=yes
activate "$image" "$wanted" "$TARGET_SHA" "$MARKER_POLICY"
if test "$MODE" != rollback; then
  sudo -n docker tag "$image" "$REPO:$TARGET_SHA"
fi
sudo -n docker tag "$image" "$REPO:local"
printf '%s\n' "$TARGET_SHA" > "$work/state"
mv -f "$work/state" "$MARKER"
restore=no
rm -f "$PENDING"
# 新容器仍按 candidate 标签启动；除了固定成功版本，还保留在用别名，恢复则已直接使用成功标签。
echo "[desk] mode=$MODE previous=$previous revision=$TARGET_SHA"
