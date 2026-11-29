# 工作台 AI 私有通道（本地候选）

工作台浏览器继续访问主站 `/api/v1/workspace/ai/stream` 和 `/models`，不直连模型网关。公网主站、圈子和游戏站拒绝票据兑换；公网 New API 拒绝 `/workspace-ai`。旧的登录、Chat、Tavern、圈子和游戏接口保留原路由。

| 内网调用方 | 固定请求 | 私网目的 |
| --- | --- | --- |
| 主站 API | `GET /workspace-ai/v1/policy`、`POST /workspace-ai/internal/v1/chat/completions` | New API |
| New API | `POST /api/v1/workspace/ai/redeem` | 主站 API |

两个方向均以 HTTPS 连接共享 Nginx 的 `www.pingxingxian.space:8443`。复用既有主站证书，`www` 仅作为专用 Docker 网络别名，不变更公网 DNS 或 443 路由。共享 Nginx 到 upstream 的最后一跳仅经该隔离 Docker 网桥，使用 HTTP；不声称是端到端 TLS。监听绑定专用地址，不把 8443 发布到宿主机；按调用方的实际套接字地址授权，不信任转发头。一次性票据与服务凭据仍由应用检查。

## 发布前置（此候选不自动启用）

1. 确认主站 API、共享 Nginx、New API 在同一 Docker 主机，仍保持各自原有网络；核对实际版本、Compose 文件链、主站证书覆盖 `www.pingxingxian.space` 且两边运行时都能验证该证书。不要关闭证书校验或接受初签前的自签回退证书。
2. 另获生产授权后，择不重叠的 RFC1918 子网，为三项单实例服务保留固定地址，桥网关用子网第一个可用地址。只创建同名内部网络 `parallellines-workspace-ai`，只加入这三个服务；复核 Docker 网络的 `Internal`、成员、IP 和宿主机发布端口。固定地址不适用于扩容后的多副本。
3. 用 `deploy/nginx/render-workspace-ai.py --network … --edge … --main … --new-api …` 生成站点配置。将渲染地址与两边 Compose 插值配置的 `WORKSPACE_AI_EDGE_IP`、`WORKSPACE_AI_MAIN_IP`、`WORKSPACE_AI_NEW_API_IP` 对照，不复制其他地址；只读挂载主站发布目录生成的普通文件 `.deployment/workspace-ai-private.conf`。两端各自沿用私有凭据管理方式，配置同一专用 `WORKSPACE_AI_SERVICE_SECRET`；不把值放入 Nginx 文件、渲染输出或日志。
4. 主站 Deploy 和 Desk operations 共用选择器，读取主站工作目录下的 `.deployment/workspace-ai-enabled` 后合入网络覆盖。New API 正式切换和后续例行发布从其现有官方栈工作目录调用仓库内的 `deploy/compose-new-api.sh`，保留现行 `COMPOSE_FILE`、项目名、环境文件及流量统计覆盖；该入口读该目录自己的同名标记。切换前须把实际运维入口接到此包装器，不能只在首次切换临时附加覆盖。覆盖文件针对使用项目 `default` 网络的官方栈，不可套用未核对的独立 Compose。
5. 上线前在隔离环境以实际 Nginx 运行 `nginx -t`，合并后对照原有端口、网络、挂载与站点段；复核当前网关主要路由与公网阻断。网关切换和恢复使用现有 TLS 锁。启用顺序：先封闭公网内部路径，再保持 New API 开关默认关闭并接好私网与两端凭据，最后显式设 `WORKSPACE_AI_ENABLED=true` 并发布 Desk 前端。对允许的两个方向做 TLS 校验和端到端请求，对错方向、缺凭据、未登记来源、错误方法、公网路径和续期后的证书做反向验收。

## 退回

启用前保留可独立访问的公网健康检查、现有配置和上一镜像，不改旧数据。退出时先停止工作台新请求并等待在途完成，再关闭 New API 功能开关并撤两端启用标记，按原文件链重建受影响的 New API、主站 API 和共享 Nginx。私有监听随主站覆盖移除；公网拒绝规则可保留。不卸载共享网关的持久站点或统计覆盖，不删除账务或票据相关业务数据。

2026-11-29 线上网关的原镜像不在镜像库，等效镜像已保全；它在隔离容器内以只读方式加载当前全部 VHost 挂载和 TLS 文件，实际 Nginx 配置检查通过。恢复时先恢复切换前的配置文件及文件链，并保持工作台标记关闭；到该文件链末尾附加 `deploy/docker-compose.workspace-ai-nginx-recovery.yml`，只重建 `nginx`，不拉镜像或重启依赖。此覆盖不是日常发布入口；切换前还需保存实际配置前像和可用的独立恢复命令。

### 持久化配置与回退检查

- 启用标记所在项目目录的 `.deployment/workspace-ai-compose.env` 保存该侧必要的 IP 与功能开关，不存服务凭据；两侧配置由同一份地址规划生成，并与 Nginx 配置逐项对照。
- `.deployment/workspace-ai-service.env` 仅供对应的 API 服务读取；由运维入口写为 root 私有文件，内容不得进源码、配置输出或日志。后续发布经同一选择器加载，避免依赖 sudo 传递导出变量。缺文件时必须停止，不能静默退回。
- 接线时保留 api、nginx、newapi 的运行网络和挂载，特别是 nginx 到原默认网络及 FableSpace 的连接。隔离演练需实际重建：接线仍关闭 → 启用 → 关闭 → 撤标记重建恢复；不要只验 `compose config`。
