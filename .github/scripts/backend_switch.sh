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

# 在替换前等待维护队列空闲；旧环境不依赖新表和控制开关。
if test -f .deployment/admin-operations-enabled; then
  sudo -n python3 -B deploy/admin/idle.py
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
