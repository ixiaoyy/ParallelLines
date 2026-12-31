# 只由 Deploy 在固定工作树和原 TLS 写锁中载入。保留调用方的 $@ 组件列表。
tree_guard() {
    sudo -n python3 -B .github/scripts/tree_web_recovery.py "$1" "$DEPLOY_REVISION"
}

# 失败先按回执恢复已替换的 Web 外壳，不重建其他服务、不撤销预置文件。
restore_tree_web() {
    status=$?
    trap - EXIT HUP TERM
    if [ "$status" -ne 0 ]; then
        tree_guard recover ||
            echo "::error::Tree Web recovery unconfirmed; run Tree Web recovery for $DEPLOY_REVISION."
    fi
    exit "$status"
}

# 仅首装绑定这次预置的两个 SHA。之后主站换版不得覆盖任何独立站点的选版。
check_tree_sites() {
    for tree in christmas-tree legacy-tree; do
        if [ "$TREE_HANDOFF" = true ]; then
            sudo -n python3 -B .github/scripts/tree_site.py --site "$tree" "$1" --revision "$DEPLOY_REVISION"
        else
            sudo -n python3 -B .github/scripts/tree_site.py --site "$tree" "$1"
        fi
    done
}

# 任何未决恢复都要先按原前像处理，严禁用普通全栈发布掩盖故障。
prepare_web() {
    if test -e .deployment/tree-web-pending.json || test -L .deployment/tree-web-pending.json; then
        echo "::error::Unresolved tree handoff; recover the recorded Web revision first."
        exit 1
    fi
    TREE_HANDOFF=false
    marker=.deployment/tree-web-enabled
    test ! -L "$marker"
    if test -e "$marker"; then
        test -f "$marker" && test "$(cat "$marker")" = v1
    else
        test "$DEPLOY_JOB" = deploy-frontend && test "$FORUM_SHELL" = true || exit 1
        TREE_HANDOFF=true
    fi
    if [ "$TREE_HANDOFF" = true ]; then
        check_tree_sites --handoff
        tree_guard prepare
        trap restore_tree_web EXIT
        trap 'exit 1' HUP TERM
    fi
    record_release "$@"
}

# 持锁期间仅加载本次主站镜像；与另两个独立标签的外壳并行，父进程等待全组核验结果。
load_primary_web() {
    WEB_IMAGE_BASE="/tmp/parallellines-web-$DEPLOY_REVISION"
    WEB_IMAGE_ARCHIVE="$WEB_IMAGE_BASE.tar.gz"
    # 保留归档和跨 classic/containerd 的 config 身份核验。
    (cd /tmp && sha256sum -c "${WEB_IMAGE_ARCHIVE}.sha256")
    sudo docker load -i "${WEB_IMAGE_ARCHIVE}"
    sudo python3 -B .github/scripts/deploy_artifacts.py verify-loaded --sha "$DEPLOY_REVISION" \
        --receipt "$WEB_IMAGE_BASE.image.json" --run-id "$WEB_SOURCE_RUN_ID" \
        --expected-config-digest "$(cat "$WEB_IMAGE_BASE.image-config-digest")"
    rm -f "${WEB_IMAGE_ARCHIVE}" "${WEB_IMAGE_ARCHIVE}.sha256" "$WEB_IMAGE_BASE.image-id" \
        "$WEB_IMAGE_BASE.image-config-digest" "$WEB_IMAGE_BASE.image.json"
}

# 圈子与游戏站只按提交标签核验，全部任务成功后由调用方统一切换运行别名。
load_site_web() {
    archive="/tmp/parallellines-$1-$DEPLOY_REVISION.tar.gz"
    test -s "$archive" && test -s "$archive.sha256" || {
        echo "::error::Release pending: missing $1 archive for $DEPLOY_REVISION."
        return 1
    }
    (cd /tmp && sha256sum --strict -c "$archive.sha256")
    sudo docker load -i "$archive"
    test "$(sudo docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "parallellines-$1:$DEPLOY_REVISION")" = "$DEPLOY_REVISION"
    rm -f "$archive" "$archive.sha256"
}
