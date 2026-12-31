#!/bin/sh
# 在各发布路径中接续论坛启用状态；本文件只被 source，不替代独立论坛发布。
select_parallellines_compose_files() {
    COMPOSE_FILES="-f docker-compose.yml -f deploy/docker-compose.migration.yml"
    FORUM_ENABLED=false
    test -f deploy/docker-compose.migration.yml || return 1

    # 所有生产入口沿用同一份 worker 隔离规则。缺文件时不能退回共享的环境变量。
    if test -L deploy/docker-compose.worker-isolation.yml || ! test -s deploy/docker-compose.worker-isolation.yml; then
        echo "[deploy] missing worker isolation policy" >&2
        return 1
    fi
    COMPOSE_FILES="$COMPOSE_FILES -f deploy/docker-compose.worker-isolation.yml"

    # 标记只保存已经交付的论坛镜像标签，不执行文件内容，也不自动构建另一个版本。
    if test -e .deployment/forum-enabled; then
        test -f .deployment/forum-enabled || {
            echo "[deploy] forum-enabled must be a regular image-tag file" >&2
            return 1
        }
        FORUM_IMAGE_TAG=$(cat .deployment/forum-enabled)
        case "$FORUM_IMAGE_TAG" in
            ""|*[!A-Za-z0-9_.-]*|[.-]*)
                echo "[deploy] forum-enabled contains an invalid image tag" >&2
                return 1
                ;;
        esac
        if test "${#FORUM_IMAGE_TAG}" -gt 128; then
            echo "[deploy] forum image tag exceeds 128 characters" >&2
            return 1
        fi
        for recipe in docker-compose.forum.yml deploy/nginx/forum.conf deploy/nginx/forum-main-redirects.conf; do
            test -s "$recipe" || {
                echo "[deploy] enabled forum is missing recipe: $recipe" >&2
                return 1
            }
        done
        # 缺证书或已发布镜像时明确停止，不退回会丢失论坛入口的基础 Compose。
        for certificate in fullchain.pem privkey.pem; do
            sudo test -s "/opt/parallellines/var/letsencrypt/live/forum.pingxingxian.space/$certificate" || {
                echo "[deploy] enabled forum certificate is missing: $certificate" >&2
                return 1
            }
        done
        sudo docker image inspect "parallellines-forum-web:$FORUM_IMAGE_TAG" >/dev/null || {
            echo "[deploy] enabled forum image is not loaded" >&2
            return 1
        }
        export FORUM_IMAGE_TAG
        COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.forum.yml"
        FORUM_ENABLED=true
    fi

    # 后续主站/API发布必须接续已启用的统一登录，不能因默认关闭而恢复子站密码入口。
    if test -e .deployment/unified-auth-enabled; then
        test -f .deployment/unified-auth-enabled && test -s docker-compose.unified.yml || {
            echo "[deploy] unified login marker or recipe is invalid" >&2
            return 1
        }
        UNIFIED_AUTH_RELEASE=$(cat .deployment/unified-auth-enabled)
        case "$UNIFIED_AUTH_RELEASE" in
            ""|*[!A-Za-z0-9_.-]*|[.-]*)
                echo "[deploy] unified login release marker is invalid" >&2
                return 1
                ;;
        esac
        if test "${#UNIFIED_AUTH_RELEASE}" -gt 128 || test "$FORUM_ENABLED" != true; then
            echo "[deploy] unified login requires the existing enabled circle site" >&2
            return 1
        fi
        export VITE_UNIFIED_AUTH_ENABLED=true
        COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.unified.yml"
    fi

    # 独立后台和旧站跳转分开启用。没有标记时，原四组件发布不依赖后台文件或镜像。
    ADMIN_ENABLED=false
    ADMIN_REDIRECTS_ENABLED=false
    if test -e .deployment/admin-enabled || test -L .deployment/admin-enabled; then
        if test ! -f .deployment/unified-auth-enabled || test ! -f .deployment/gateway-sites-enabled; then
            echo "[deploy] admin requires unified login and persistent gateway sites" >&2
            return 1
        fi
        for recipe in docker-compose.admin.yml deploy/nginx/admin-frame.map deploy/nginx/admin.conf; do
            if test -L "$recipe" || ! test -s "$recipe"; then
                echo "[deploy] enabled admin is missing recipe: $recipe" >&2
                return 1
            fi
        done
        admin_pin=$(python3 -B .github/scripts/deploy_artifacts.py admin-tag) || return 1
        ADMIN_IMAGE_TAG=${admin_pin%% *}
        for certificate in fullchain.pem privkey.pem; do
            sudo test -s "/opt/parallellines/var/letsencrypt/live/admin.pingxingxian.space/$certificate" || {
                echo "[deploy] admin certificate missing" >&2
                return 1
            }
        done
        export ADMIN_IMAGE_TAG
        ADMIN_ENABLED=true
    fi
    if test -e .deployment/admin-redirects-enabled || test -L .deployment/admin-redirects-enabled; then
        if test "$ADMIN_ENABLED" != true || ! test -s docker-compose.admin-redirects.yml ||
           ! test -s deploy/nginx/admin-redirects.conf; then
            echo "[deploy] admin redirects require the accepted admin site and recipes" >&2
            return 1
        fi
        ADMIN_REDIRECTS_ENABLED=true
    fi

    # 共享网关持久站点扩展（优先持久化原依赖容器层的 Tavern / Matrix 路由，不搬动已持久化站点）。
    if test -e .deployment/gateway-sites-enabled; then
        test ! -L .deployment/gateway-sites-enabled && test -f .deployment/gateway-sites-enabled || {
            echo "[deploy] gateway-sites-enabled must be a regular marker file" >&2
            return 1
        }
        for recipe in docker-compose.gateway-sites.yml deploy/nginx/sites.d/00-include-sites.conf deploy/nginx/sites.d/verify-gateway-sites.mjs deploy/nginx/sites.d/verify_gateway_sites.py; do
            test -s "$recipe" || {
                echo "[deploy] enabled gateway sites overlay is missing recipe: $recipe" >&2
                return 1
            }
        done
        GATEWAY_SITES_TARGET="${GATEWAY_SITES_DIR:-/opt/parallellines/nginx/sites.d}"
        test ! -L "$GATEWAY_SITES_TARGET" && test -d "$GATEWAY_SITES_TARGET" || {
            echo "[deploy] enabled gateway sites directory is missing: $GATEWAY_SITES_TARGET" >&2
            return 1
        }
        set --
        if test "$ADMIN_ENABLED" = true; then
            # 持久站点由运维入口单独安装；普通主站发布不能默默覆盖或丢掉它。
            if ! cmp -s deploy/nginx/admin.conf "$GATEWAY_SITES_TARGET/admin.conf"; then
                echo "[deploy] persistent admin route differs from approved recipe" >&2
                return 1
            fi
            if ! grep -Fqx 'admin.conf=admin.pingxingxian.space' .deployment/gateway-sites-enabled; then
                echo "[deploy] missing persistent admin route contract" >&2
                return 1
            fi
        fi
        if test -s .deployment/gateway-sites-enabled; then
            while IFS= read -r GATEWAY_REQUIRED_ROUTE || test -n "$GATEWAY_REQUIRED_ROUTE"; do
                case "$GATEWAY_REQUIRED_ROUTE" in
                    ""|\#*)
                        continue
                        ;;
                    *[!A-Za-z0-9._,=-]*)
                        echo "[deploy] gateway-sites-enabled contains an invalid route contract" >&2
                        return 1
                        ;;
                esac
                set -- "$@" --require-route "$GATEWAY_REQUIRED_ROUTE"
            done < .deployment/gateway-sites-enabled
        fi
        if command -v node >/dev/null 2>&1; then
            node deploy/nginx/sites.d/verify-gateway-sites.mjs "$GATEWAY_SITES_TARGET" \
                deploy/nginx/sites.d/00-include-sites.conf --require-active-routes "$@" >/dev/null || {
                echo "[deploy] gateway sites preflight verification failed" >&2
                return 1
            }
        elif command -v python3 >/dev/null 2>&1; then
            python3 -B deploy/nginx/sites.d/verify_gateway_sites.py "$GATEWAY_SITES_TARGET" \
                deploy/nginx/sites.d/00-include-sites.conf --require-active-routes "$@" >/dev/null || {
                echo "[deploy] gateway sites preflight verification failed" >&2
                return 1
            }
        else
            echo "[deploy] node or python3 is required to verify enabled gateway sites before loading" >&2
            return 1
        fi
        COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.gateway-sites.yml"
    fi

    # 可选工作台灰度入口（/desk/）：仅当 .deployment/desk-enabled 存在且镜像已加载时合入。
    DESK_ENABLED=false
    if test -e .deployment/desk-enabled; then
        test ! -L .deployment/desk-enabled && test -f .deployment/desk-enabled || {
            echo "[deploy] desk-enabled must be a regular image-tag file" >&2
            return 1
        }
        DESK_IMAGE_TAG=$(cat .deployment/desk-enabled)
        case "$DESK_IMAGE_TAG" in
            ""|*[!A-Za-z0-9_.-]*|[.-]*)
                echo "[deploy] desk-enabled contains an invalid image tag" >&2
                return 1
                ;;
        esac
        if test "${#DESK_IMAGE_TAG}" -gt 128; then
            echo "[deploy] desk image tag exceeds 128 characters" >&2
            return 1
        fi
        for recipe in docker-compose.desk.yml deploy/nginx/desk-main.conf; do
            test -s "$recipe" || {
                echo "[deploy] enabled desk is missing recipe: $recipe" >&2
                return 1
            }
        done
        # 平台只挂载工作台入口；独立站点容器不再参与平台全栈 up。
        test -s deploy/docker-compose.desk-route.yml || return 1
        COMPOSE_FILES="$COMPOSE_FILES -f deploy/docker-compose.desk-route.yml"
        DESK_ENABLED=true
    fi

    # 可选 Phase 4 根首页切换：必须先启用 desk-enabled，撤掉标记即恢复原首页。
    if test -e .deployment/desk-root-enabled; then
        test ! -L .deployment/desk-root-enabled && test -f .deployment/desk-root-enabled || {
            echo "[deploy] desk-root-enabled must be a regular marker file" >&2
            return 1
        }
        if test "$DESK_ENABLED" != true; then
            echo "[deploy] desk-root-enabled requires an active desk-enabled deployment" >&2
            return 1
        fi
        for recipe in docker-compose.desk-root.yml deploy/nginx/desk-root-switch.conf; do
            test -s "$recipe" || {
                echo "[deploy] enabled desk root switch is missing recipe: $recipe" >&2
                return 1
            }
        done
        COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.desk-root.yml"
    fi

    # 可选独立游戏站（games.pingxingxian.space）：需已备证书与镜像，缺任一前置即停止。
    GAMES_ENABLED=false
    if test -e .deployment/games-enabled || test -L .deployment/games-enabled; then
        test ! -L .deployment/games-enabled && test -f .deployment/games-enabled || {
            echo "[deploy] games-enabled must be a regular image-tag file" >&2
            return 1
        }
        GAMES_IMAGE_TAG=$(cat .deployment/games-enabled)
        case "$GAMES_IMAGE_TAG" in
            ""|*[!A-Za-z0-9_.-]*|[.-]*)
                echo "[deploy] games-enabled contains an invalid image tag" >&2
                return 1
                ;;
        esac
        if test "${#GAMES_IMAGE_TAG}" -gt 128; then
            echo "[deploy] games image tag exceeds 128 characters" >&2
            return 1
        fi
        for recipe in docker-compose.games.yml deploy/nginx/games.conf; do
            test -s "$recipe" || {
                echo "[deploy] enabled games site is missing recipe: $recipe" >&2
                return 1
            }
        done
        for certificate in fullchain.pem privkey.pem; do
            sudo test -s "/opt/parallellines/var/letsencrypt/live/games.pingxingxian.space/$certificate" || {
                echo "[deploy] enabled games certificate is missing: $certificate" >&2
                return 1
            }
        done
        games_pinned_id=$(sudo docker image inspect --format '{{.Id}}' "parallellines-games-web:$GAMES_IMAGE_TAG") || {
            echo "[deploy] enabled games image is not loaded" >&2
            return 1
        }
        # sudo can strip exported variables; its :local fallback must name the same image.
        games_local_id=$(sudo docker image inspect --format '{{.Id}}' parallellines-games-web:local) || {
            echo "[deploy] enabled games requires a local alias for the pinned image" >&2
            return 1
        }
        if test -z "$games_pinned_id" || test "$games_pinned_id" != "$games_local_id"; then
            echo "[deploy] games local alias does not match the pinned image" >&2
            return 1
        fi
        export GAMES_IMAGE_TAG
        COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.games.yml"
        GAMES_ENABLED=true
    fi

    # 目录和单款游戏由 Deploy 在加载镜像前分别核实版本，重建 Web 时核对只读挂载。
    case "${DEPLOY_JOB:-}" in
        deploy-frontend|deploy-full-stack)
            for site_name in standalone-games catalog-site local-tools dongjing parallel-life wish-star afei forum; do
                static_root="/opt/parallellines/var/$site_name"
                if ! sudo -n test -d "$static_root" || sudo -n test -L "$static_root"; then
                    echo "[deploy] missing or invalid static site directory: $static_root" >&2
                    return 1
                fi
            done
            # 已部署容器的 Compose 标签记录了原文件名，保留这些路径供后续发布和恢复。
            # 未开游戏子站时不能通过覆盖文件凭空声明 games-web 服务。
            web_mounts=apps/web/docker-compose.minesweeper.yml
            if test "$GAMES_ENABLED" = true; then
                web_mounts="$web_mounts apps/web/docker-compose.games-minesweeper.yml"
            fi
            if test "$FORUM_ENABLED" = true; then
                web_mounts="$web_mounts apps/web/docker-compose.forum-assets.yml"
            fi
            for recipe in $web_mounts; do
                if test -L "$recipe" || ! test -f "$recipe" || ! test -s "$recipe"; then
                    echo "[deploy] missing Web static mount: $recipe" >&2
                    return 1
                fi
                COMPOSE_FILES="$COMPOSE_FILES -f $recipe"
            done
            ;;
    esac

    GAMES_REDIRECT_ENABLED=false
    if test -e .deployment/games-redirect-enabled || test -L .deployment/games-redirect-enabled; then
        test ! -L .deployment/games-redirect-enabled && test -f .deployment/games-redirect-enabled || {
            echo "[deploy] games-redirect-enabled must be a regular marker file" >&2
            return 1
        }
        if test "$GAMES_ENABLED" != true; then
            echo "[deploy] games-redirect-enabled requires an active games-enabled deployment" >&2
            return 1
        fi
        for recipe in docker-compose.games-redirect.yml deploy/nginx/games-main-redirects.conf; do
            test -s "$recipe" || {
                echo "[deploy] enabled games redirect is missing recipe: $recipe" >&2
                return 1
            }
        done
        COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.games-redirect.yml"
        GAMES_REDIRECT_ENABLED=true
    fi

    # 仅已配置 Umami 报表的主站加载私有凭据；不依赖工作台或圈子开关。
    if test -e .deployment/umami-report.env || test -L .deployment/umami-report.env; then
        if test -L .deployment/umami-report.env || ! test -f .deployment/umami-report.env ||
           ! test -s .deployment/umami-report.env || ! test -s deploy/umami/api.overlay.yaml; then
            echo "[deploy] invalid Umami report configuration" >&2
            return 1
        fi
        COMPOSE_FILES="$COMPOSE_FILES -f deploy/umami/api.overlay.yaml"
    fi

    # 仅在已登记的生产主机把 Beszel 只读账号交给 API。凭据失效不能静默丢掉覆盖层。
    if test -e .deployment/beszel-enabled || test -L .deployment/beszel-enabled; then
        if test -L .deployment/beszel-enabled || ! test -f .deployment/beszel-enabled ||
           test "$(cat .deployment/beszel-enabled)" != '0.21.2' ||
           test -L deploy/beszel/api.yml || ! test -s deploy/beszel/api.yml ||
           sudo test -L /etc/pingx-monitor/reader.env || ! sudo test -f /etc/pingx-monitor/reader.env ||
           ! sudo test -s /etc/pingx-monitor/reader.env; then
            echo "[deploy] invalid Beszel reader configuration" >&2
            return 1
        fi
        COMPOSE_FILES="$COMPOSE_FILES -f deploy/beszel/api.yml"
    fi

    if test "$ADMIN_ENABLED" = true; then
        # sudo 不保证继承变量；显式读取经过严格校验的版本文件，不丢失已有 .env。
        if test -f .env; then
            COMPOSE_FILES="$COMPOSE_FILES --env-file .env"
        fi
        COMPOSE_FILES="$COMPOSE_FILES --env-file .deployment/admin-enabled -f docker-compose.admin.yml -f deploy/docker-compose.admin-owner.yml"
        # 只有明确登记的站点才启用原任务控制；不把主机权限传给容器。
        if test -e .deployment/admin-operations-enabled || test -L .deployment/admin-operations-enabled; then
            if test -L .deployment/admin-operations-enabled || ! test -f .deployment/admin-operations-enabled ||
               test "$(cat .deployment/admin-operations-enabled)" != "0131_operation_center" ||
               test -L deploy/admin/operations.yml || ! test -s deploy/admin/operations.yml; then
                echo "[deploy] invalid admin operations registration" >&2
                return 1
            fi
            COMPOSE_FILES="$COMPOSE_FILES -f deploy/admin/operations.yml"
        fi
        if test "$ADMIN_REDIRECTS_ENABLED" = true; then
            COMPOSE_FILES="$COMPOSE_FILES -f docker-compose.admin-redirects.yml"
        fi
    fi

    # 只在已验收私网存在时保留 AI 覆盖；配置或网络失效时不退回到未挂载的基础栈。
    if test -e .deployment/workspace-ai-enabled || test -L .deployment/workspace-ai-enabled; then
        if test -L .deployment/workspace-ai-enabled || ! test -f .deployment/workspace-ai-enabled ||
           test -L .deployment/workspace-ai-private.conf || ! test -s .deployment/workspace-ai-private.conf ||
           ! test -f .deployment/workspace-ai-private.conf || ! test -s deploy/docker-compose.workspace-ai.yml; then
            echo "[deploy] workspace-ai marker, listener or Compose recipe is invalid" >&2
            return 1
        fi
        if test "$(timeout 10 sudo docker network inspect --format '{{.Internal}}' parallellines-workspace-ai 2>/dev/null)" != true; then
            echo "[deploy] workspace-ai requires the approved internal Docker network" >&2
            return 1
        fi
        # Compose is invoked through sudo; do not depend on a caller's exported variables.
        workspace_ai_profile=.deployment/workspace-ai-compose.env
        workspace_ai_secret=.deployment/workspace-ai-service.env
        if test -L "$workspace_ai_profile" || ! test -s "$workspace_ai_profile" ||
           ! test -f "$workspace_ai_profile" || sudo test -L "$workspace_ai_secret" ||
           ! sudo test -f "$workspace_ai_secret" || ! sudo test -s "$workspace_ai_secret"; then
            echo "[deploy] workspace-ai requires the persisted Compose profile and private service env file" >&2
            return 1
        fi
        if test "$ADMIN_ENABLED" != true && test -f .env; then
            COMPOSE_FILES="$COMPOSE_FILES --env-file .env"
        fi
        COMPOSE_FILES="$COMPOSE_FILES --env-file $workspace_ai_profile -f deploy/docker-compose.workspace-ai.yml"
        if ! timeout 25 $COMPOSE $COMPOSE_FILES config --quiet; then
            echo "[deploy] workspace-ai Compose preflight failed" >&2
            return 1
        fi
    fi

    # 仅已登记的自建翻译实例需要本机密钥文件和专网，缺失时禁止回退到官方地址。
    lt_profile=.deployment/libretranslate.env
    if test -e "$lt_profile" || test -L "$lt_profile"; then
        lt_env=/opt/libretranslate-selfhost/.env.local
        lt_recipe=deploy/docker-compose.libretranslate.yml
        if test -L "$lt_profile" || ! test -f "$lt_profile" || ! test -s "$lt_profile" ||
           test -L "$lt_recipe" || ! test -s "$lt_recipe" || ! test -f "$lt_recipe" ||
           sudo test -L "$lt_env" || ! sudo test -f "$lt_env" || ! sudo test -s "$lt_env" ||
           ! timeout 10 sudo docker network inspect libretranslate-selfhost_default >/dev/null; then
            echo "[deploy] LibreTranslate requires the registered profile, private env and network" >&2
            return 1
        fi
        COMPOSE_FILES="$COMPOSE_FILES -f $lt_recipe"
    fi

    # 项目 Key 只进入 API；在自建实例之后加载完整的多引擎日限额。
    cloud_profile=.deployment/cloud-translate.env
    if test -e "$cloud_profile" || test -L "$cloud_profile"; then
        cloud_recipe=deploy/docker-compose.cloud-translate.yml
        if test -L "$cloud_profile" || ! test -f "$cloud_profile" || ! test -s "$cloud_profile" ||
           test "$(stat -c '%u:%a' "$cloud_profile")" != "0:600" ||
           test -L "$cloud_recipe" || ! test -f "$cloud_recipe" || ! test -s "$cloud_recipe"; then
            echo "[deploy] cloud translation requires a private API profile and Compose recipe" >&2
            return 1
        fi
        COMPOSE_FILES="$COMPOSE_FILES -f $cloud_recipe"
    fi

    # 目录配置由 root 独占，不能因部署用户看不到 active 退回本地写入；追加顺序与首切一致。
    if test -L .deployment || { test -d .deployment && ! test -x .deployment; }; then
        echo "[deploy] invalid or inaccessible release registrations" >&2
        return 1
    fi
    if test -e .deployment/catalog-api || test -L .deployment/catalog-api ||
       test -e .deployment/catalog-handoff.json || test -L .deployment/catalog-handoff.json ||
       test -e .deployment/catalog-handoff-enabled || test -L .deployment/catalog-handoff-enabled ||
       test -e .deployment/catalog-api-upgrade-pending.json || test -L .deployment/catalog-api-upgrade-pending.json ||
       test -e .deployment/catalog-handoff-pending.json || test -L .deployment/catalog-handoff-pending.json; then
        if test "$(id -u)" = 0; then
            # 只有主机恢复操作器可以在未决窗口重建原始选择链。
            catalog_check=catalog-mode
            if test "${DEPLOY_JOB:-}" = catalog-handoff-base; then catalog_check=catalog-base; fi
            catalog_mode=$(python3 -I -B .github/scripts/release_preflight.py "$catalog_check") || return 1
        else
            catalog_mode=$(sudo -n python3 -I -B .github/scripts/release_preflight.py catalog-mode) || return 1
        fi
        case "$catalog_mode" in
            socket)
                test -s deploy/catalog-api/platform.yml && test ! -L deploy/catalog-api/platform.yml || return 1
                COMPOSE_FILES="$COMPOSE_FILES -f deploy/catalog-api/platform.yml"
                ;;
            embedded) ;;
            *) return 1 ;;
        esac
    fi
    # 工作台在目录之后叠加，恢复工作台不能移除原有目录挂载。
    if test -e .deployment/desk-api || test -L .deployment/desk-api ||
       test -e .deployment/desk-handoff.json || test -L .deployment/desk-handoff.json ||
       test -e .deployment/desk-handoff-pending.json || test -L .deployment/desk-handoff-pending.json; then
        if test "$(id -u)" = 0; then
            desk_check=desk-mode
            if test "${DEPLOY_JOB:-}" = desk-handoff-base; then desk_check=desk-base; fi
            desk_mode=$(python3 -I -B .github/scripts/release_preflight.py "$desk_check") || return 1
        else
            desk_mode=$(sudo -n python3 -I -B .github/scripts/release_preflight.py desk-mode) || return 1
        fi
        case "$desk_mode" in
            socket)
                test -s deploy/desk-api/platform.yml && test ! -L deploy/desk-api/platform.yml || return 1
                COMPOSE_FILES="$COMPOSE_FILES -f deploy/desk-api/platform.yml" ;;
            embedded) ;;
            *) return 1 ;;
        esac
    fi
    # 预置的空规则目录不会改变任何流量。独立入口换版只更新套接字，不重建网关。
    if test -e .deployment/project-entry-mounted || test -L .deployment/project-entry-mounted; then
        test ! -L .deployment/project-entry-mounted && test -s .deployment/project-entry-mounted || return 1
        test ! -L .deployment/project-entry && test -d .deployment/project-entry || return 1
        test -s deploy/project-entry/nginx.yml && test ! -L deploy/project-entry/nginx.yml || return 1
        COMPOSE_FILES="$COMPOSE_FILES -f deploy/project-entry/nginx.yml"
    fi
    # 只有预置后才安装稳定的私有转发入口；业务换版不需要重建主站。
    if test -e .deployment/project-routes || test -L .deployment/project-routes; then
        test ! -L .deployment/project-routes && test -d .deployment/project-routes || return 1
        sudo -n test -s .deployment/project-routes/enabled || return 1
        test -s deploy/docker-compose.project-routes.yml || return 1
        COMPOSE_FILES="$COMPOSE_FILES -f deploy/docker-compose.project-routes.yml"
    fi
    # 交接后主站重建必须保留原任务归属，不能因挂载丢失重新消费已独立的任务。
    if test -e .deployment/job-mount-pending.json || test -L .deployment/job-mount-pending.json; then
        test "${DEPLOY_JOB:-}" = project-jobs-attach || return 1
    fi
    if test -e .deployment/project-jobs || test -L .deployment/project-jobs; then
        test ! -L .deployment/project-jobs && test -d .deployment/project-jobs || return 1
        sudo -n test -s .deployment/project-jobs/capacity.json || return 1
        test -s deploy/project-jobs/platform.yml && test ! -L deploy/project-jobs/platform.yml || return 1
        COMPOSE_FILES="$COMPOSE_FILES -f deploy/project-jobs/platform.yml"
    fi
    # 提醒首切后每次重建 worker 都必须继承调度权控制；丢失标记时禁止双重领取。
    if test -e .deployment/desk-reminders || test -L .deployment/desk-reminders ||
       test -e .deployment/reminders-handoff.json || test -L .deployment/reminders-handoff.json ||
       test -e .deployment/reminders-handoff-pending.json || test -L .deployment/reminders-handoff-pending.json; then
        if test "$(id -u)" = 0; then
            reminders_check=reminders-mode
            if test "${DEPLOY_JOB:-}" = reminders-handoff-base; then reminders_check=reminders-base; fi
            reminders_mode=$(python3 -I -B .github/scripts/release_preflight.py "$reminders_check") || return 1
        else
            reminders_mode=$(sudo -n python3 -I -B .github/scripts/release_preflight.py reminders-mode) || return 1
        fi
        case "$reminders_mode" in
            managed)
                test -s deploy/desk-reminders/platform.yml && test ! -L deploy/desk-reminders/platform.yml || return 1
                COMPOSE_FILES="$COMPOSE_FILES -f deploy/desk-reminders/platform.yml" ;;
            embedded) ;;
            *) return 1 ;;
        esac
    fi

    # 签名一旦轮换，普通发布和恢复都必须加载平台私有配置，不再回到共享默认值。
    if test -e .deployment/platform-auth-required || test -L .deployment/platform-auth-required; then
        if test "$(id -u)" = 0; then
            python3 -I -B deploy/platform-auth/rotate.py guard || return 1
        else
            sudo -n python3 -I -B deploy/platform-auth/rotate.py guard || return 1
        fi
        COMPOSE_FILES="$COMPOSE_FILES -f deploy/docker-compose.platform-auth.yml"
    fi
}

select_parallellines_compose_files
