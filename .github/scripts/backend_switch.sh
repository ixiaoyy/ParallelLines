#!/bin/sh
# 由 Deploy 在原 TLS 锁内 source。Runner 只负责分析受信源码，两端版本在锁内重新核实。
if sudo -n test -s .deployment/project-apis/routes.pending/enabled; then
  # 首次接入只允许预置后核准的单一 API 变化，失败不得退化为联合部署。
  sudo -n python3 -I -B deploy/project-api/attach.py "$DEPLOY_REVISION"
  exit 0
fi
case "$BACKEND_ROLE" in
  api|worker)
    # 单独更新时由同一个操作器负责换版、角色健康、回执与恢复，不能掉入下面的共同换版。
    sudo -n python3 -B .github/scripts/backend_pool_release.py single "$DEPLOY_REVISION" "$BACKEND_BASE" "$BACKEND_ROLE"
    exit 0 ;;
  both) ;;
  *) exit 1 ;;
esac

# 参数指明即将换版的角色。受管 worker 核对本代心跳，其他环境继续按维护窗口等待。
wait_worker_idle() {
    start_idle=$(date +%s)
    case " $COMPOSE_FILES " in
        *" -f deploy/desk-reminders/platform.yml "*)
            idle_id=$(sudo -n python3 -B deploy/admin/idle.py --managed)
            # API 就绪前不停止旧任务。最终交接只通知刚核对过的实例，禁止超时转强杀。
            if [ "$1" = api ]; then
                previous_worker=$idle_id
            else
                test "$1" = worker && test "$idle_id" = "$previous_worker" || {
                    echo "::error::Worker changed during API deployment."; return 1
                }
                timeout 145 sudo -n docker stop --timeout -1 "$idle_id" >/dev/null
            fi
            ;;
        *) sudo -n python3 -B deploy/admin/idle.py ;;
    esac
    echo "[deploy] queue handoff before $1 took $(($(date +%s) - start_idle))s"
}

# 切 API 和交接 worker 前分别读取当前队列，不能沿用上一次的空闲结果。
if test -f .deployment/admin-operations-enabled; then
  wait_worker_idle api
fi
# 只有已核实两份镜像、当前健康、无迁移且仅改变连接池时才自动回退。
pool_mode=$(sudo -n python3 -B .github/scripts/backend_pool_release.py prepare "$DEPLOY_REVISION")
case "$pool_mode" in
  protected)
    restore_pool() {
      status=$?
      trap - EXIT HUP TERM
      if [ "$status" -ne 0 ]; then
        sudo -n python3 -B .github/scripts/backend_pool_release.py recover "$DEPLOY_REVISION" ||
          echo "::error::Pool recovery unconfirmed. Use Deploy recover_pool with this exact revision."
      fi
      exit "$status"
    }
    trap restore_pool EXIT
    trap 'exit 1' HUP TERM
    ;;
  standard) ;;
  *) exit 1 ;;
esac
