# 独立项目公共入口

入口处理六个项目已明确接管的请求。它只验证主站签发的登录状态、按项目投影身份并流式转发，不创建数据库池。业务进程各自复核账号与会话。匿名请求不补身份；请求一经转发，不因超时、服务错误或切换在途重试。只有**没有接管标记**的项目才走组合版。认证、目录管理、全站导出、上传和工作台仍按原地址归平台，不经过本入口。

## 安装顺序

以下操作需要分别取得生产授权。源码的集成差异不得整体推送，尤其是 `admin.conf` 的两行差异不能合并发布。

1. 先用 [Independent entry routing](../../.github/workflows/project-entry-route.yml) 的 `prepare` 预留空入口，填写主机当前检出的完整版本。只建立目录和挂载登记，不启用规则、不重启服务，也不读取或生成签名密钥。授权管理员随后通过现有安全通道预置 `.deployment/project-entry/runtime.env`，root 独占 0600，仅含 `ENVIRONMENT=production`、`JWT_SECRET_KEY`、`JWT_ALGORITHM=HS256`、`CORS_ORIGINS`（JSON 列表）。必须与主站使用的身份和跨域配置一致，不复用主站环境文件。
2. 再发布不含新 `admin.conf` 的平台与受信操作器，在本次正常网关换版时加载空挂载。主 API 必须带 `io.parallellines.entry-cache=v1`，新网关默认仍指向原 API。入口使用本机 Unix 套接字，不开 TCP 端口。圈子需单独发布含 `io.parallellines.entry-space=v1` 的版本，保留原空间通道；新通道在圈子复核登录、限频和审核。
3. 通过 [Project entry](../../.github/workflows/project-entry.yml) 单独构建、安装和核验，首装 `expected=none`。入口进程使用只读文件系统及只读私有路由目录，移除全部 Linux 能力后只保留 `DAC_OVERRIDE`，以访问业务用户独占的 0700 套接字目录。此权限只适用于受信平台入口，需单独审批；不得传给业务、Web 或网关。可写挂载仅入口自己的套接字目录和缓存代次目录。
4. 确认网关两个只读挂载已生效后，单独推送管理中心上游选择的 `set $admin_api` 一行。游戏候选白名单是[另一项独立变更](../../apps/games/DISCOVERY.md)；此时请求仍走原入口。
5. 收到配置就绪回执后，使用 `Independent entry routing / connect`，填入口当前完整版本。核对入口与平台身份参数、缓存协议、空间回执、限频和只读挂载，才装载规则。入口返回 `x-platform-entry`，业务返回 `x-project-revision`。无身份的路由探针只验证选路，不等于登录、权限或付费验收。跨进程缓存只同步非敏感代次。

## 平时换版和故障恢复

- 入口单发 `publish` 填 B/A（目标/在用），`verify` 填 B/B；`rollback` 填 A/B。只切入口镜像，不查其他项目健康、不改路由或业务数据。操作中断后先确认 Docker 已结束原操作，再以 `recover` 填中断目标及原在用版本。
- 使用 `Independent entry routing / disconnect` 交还当前版本，原平台须可接回，不要求故障入口恢复。规则切换中断时先核对现场，再以相同版本执行 `recover`；不手动删未决记录。
- 在独立入口生效期间，圈子只能在支持新空间通道的版本间单退。若必须退到仅认识旧主站身份头的版本，先交还入口并确认在途请求结束。新代次首次安装没有可供独立退版的同代前像，不能把交还当作单退完成。
