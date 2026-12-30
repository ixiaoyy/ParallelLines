# 生产主机开机恢复

主机重启后由 Docker 恢复已配置 `unless-stopped` 的现役容器。若还未恢复，通过已登记的生产 SSH 登录后执行：

```sh
sudo pingx-recover --status          # 只读检查，不启动 Docker 或容器
sudo pingx-recover --all             # 启动平行线现役且已停止的原容器
sudo pingx-recover --project chat    # 只恢复个人聊天；模型网关填 model
sudo pingx-recover --project desk    # 补齐缺失的工作台 Redis 专户，再核对云同步后端就绪
```

命令支持独立项目和基础设施，按实际容器、回执和调度归属检查，只对明确停止的既有容器执行 `docker start`。不会拉取镜像、重建容器、改数据库、切流、启动未接管的入口或唤醒已退役的候选。静态站由原网关和在用网页服务恢复，不重新发布；FableSpace 是外部项目，不由本命令接管。

`healthy`/`ready` 表示已有探针通过；`running_no_probe` 只确认容器运行。`handoff_pending`、`wrong_instance`、`missing` 要由对应项目按原回执恢复，不删回执或猜版本。任一项目异常会非零退出并保留每项结果，不阻断其他独立项目继续恢复。明确需要保持停用的现役服务，由主机管理员在 root 独占 `0600` 的 `.deployment/host-recovery/disabled` 每行登记一个确切容器名。

主机启用 `parallellines-desk-recovery.service` 后，每次开机在 Docker 和数据挂载可用后只执行 `--project desk`。手动 `--all` 和单项走同一前置：按工作台原回执确认 Redis 已存在的专户权限，或仅在缺失时恢复它；不清缓存、不改 Redis 配置。再等原工作台 API 的 `/readyz` 返回已登记版本。账号权限漂移、回执不符或服务仍未就绪时报告失败，不覆盖或换版本。`--status` 核对私有就绪，但不补账号。

个人聊天、模型网关的持久自启策略来自当前主机 `/opt/pl-official-candidate-20261030/compose.yaml`。`startup_policy.py` 只把两项改成 `unless-stopped`，保存原配方的私有前像，同时更新原容器策略，不重启它们。后续发布须继承该配置；不要把 `restart: no` 带回生产。
