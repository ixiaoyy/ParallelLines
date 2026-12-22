"""主机和桌面只读采样器与 API 共享的固定来源，无业务依赖。"""

# 日历均为北京时间；这里只预测下一次，不执行 cron。
HOST_SLOTS = {
    "tls_forum": (0, 17, 6),
    "tls_tools": (0, 17, 12),
    "tls_tavern": (0, 37, 6),
    "reload_nginx": (11, 17, 24),
    "release_cleanup": (4, 0, 24),
    "docker_cache": (4, 20, 24),
    "build_cleanup": (4, 40, 24),
}
HOST_ENTRIES = {
    "tls_forum": ("圈子证书续期", "parallellines-community-renew"),
    "tls_tools": ("工具箱证书续期", "parallellines-tools"),
    "tls_tavern": ("酒馆与 Matrix 续期", "parallellines-entertainment-renew"),
    "reload_nginx": ("网关校验与重载", "parallellines-nginx-reload"),
    "build_cleanup": ("构建产物清理", "pingx-build-cleanup"),
    "release_cleanup": ("酒馆历史版本清理", "tavern-release-cleanup.timer"),
    "docker_cache": ("Docker 构建缓存清理", "pingx-docker-build-cache.timer"),
    "tls_main": ("主站证书续期", "certbot"),
}
# 只读 Actions 交接证据和部署中的容器分别报告；构建成功不代表实际发布。
WORKFLOWS = {
    "ci_main": ("主站构建", "ParallelLines", "ci.yml"),
    "deploy_main": ("主站发布", "ParallelLines", "deploy.yml"),
    "deploy_desk": ("工作台发布", "ParallelLines", "desk-ops.yml"),
    "deploy_forum": ("圈子运维", "ParallelLines", "community-ops.yml"),
    "deploy_gateway": ("网关维护", "ParallelLines", "gateway-web.yml"),
    "deploy_identity": ("统一登录维护", "ParallelLines", "unified-login-ops.yml"),
    "ci_components": ("组件镜像构建", "ParallelLines", "component-images.yml"),
    "ci_rollback": ("评分回退镜像", "ParallelLines", "build-ai-rollback.yml"),
    "ci_media": ("媒体核心构建", "parallel-lines-tools", "build-media-core.yml"),
    "ci_resume": ("简历候选构建", "parallel-lines-tools", "resume-candidate.yml"),
    "ci_life": ("人生模拟镜像", "parallellines-new-api", "life-image.yml"),
    "ci_models": ("聊天模型发布", "parallellines-new-api", "chat-astra63-release.yml"),
    "ci_flux": ("角色机器人镜像", "parallellines-entertainment", "flux-image.yml"),
    "ci_tools": ("工具箱发布", "parallel-lines-tools", "release-site.yml"),
    "ci_chat": ("聊天构建", "parallellines-chat", "build-release-bundle.yml"),
    "deploy_chat": ("聊天发布", "ParallelLines", "chat-ops.yml"),
    "ci_newapi": ("模型网关构建", "parallellines-new-api", "gateway.yml"),
    "ci_tavern": ("酒馆前端构建", "parallellines-entertainment", "element-overlay.yml"),
    "deploy_tavern": ("酒馆发布", "ParallelLines", "tavern-deploy.yml"),
    "deploy_entertainment": ("娱乐模块维护", "ParallelLines", "entertainment-ops.yml"),
}
SERVICES = {
    "api": ("主站接口", "parallellines-api-1"),
    "worker": ("后台作业", "parallellines-worker-1"),
    "community": ("圈子内容", "parallellines-community-content"),
    "web": ("主站前端", "parallellines-web-1"),
    "forum": ("圈子前端", "parallellines-forum-web-1"),
    "games": ("游戏站", "parallellines-games-web-1"),
    "desk": ("工作台", "parallellines-desk-web-1"),
    "admin": ("管理中心", "parallellines-admin-web-1"),
    "nginx": ("共享网关", "parallellines-nginx-1"),
    "tools": ("工具箱", "parallellines-tools-static"),
    "chat": ("聊天", "openwebui"),
    "newapi": ("模型网关", "newapi"),
    "tavern": ("酒馆", "parallellines-entertainment-element-1"),
    "bridge": ("统一身份桥", "parallellines-chat-chat-oidc-1"),
    "stats": ("访问统计", "pingx-umami-umami-1"),
    "wechat": ("微信桥", "pingx-wechat-bridge"),
    "wechat_binding": ("微信绑定", "pingx-wechat-binding-live"),
    "role_flux": ("Flux 机器人", "parallellines-role-flux-the-cat-role-bot-1"),
    "role_sakana": ("Sakana 机器人", "parallellines-role-sakana-role-bot-1"),
    "resume": ("简历服务", "pingx-resume-main-resume-1"),
    "matrix": ("Matrix", "parallellines-entertainment-synapse-1"),
}
DESKTOP = {
    "desktop_cleanup": "PingX Daily Local Build Cleanup",
    "legacy_win_news": "ParallelLines-Daily-AI-Sports-News",
    "legacy_win_hot": "ParallelLines-Fun-Hot-Search",
    "legacy_codex_news": "每日AI与体坛资讯发布 - 新调度",
}
