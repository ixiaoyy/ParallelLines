# 浏览器翻译扩展 · 主站正式接线

本说明对应 2.9.2。保持 2.9.0 的截图识别、原句收藏、字幕查词与浮窗功能，截图仍不上传。浏览器默认访问主站 HTTPS；管理员未启用或未给引擎设置上限时，浮窗不会尝试调用该引擎。

## 配一次主站 API 环境

正式站以 `/opt/parallellines` 为运行目录。翻译凭据只放在下述 API 专用环境文件，不写入共享的 `apps/api/.env`、扩展或仓库，不改现有登录密钥。

| 用途 | 配置项 | 填写规则 |
| --- | --- | --- |
| 正式入口 | `CLOUD_TRANSLATE_SERVER_ENABLED` | 默认 `false`。完成迁移、入口和配置核对后再明确启用。开发开关 `CLOUD_TRANSLATE_LOCAL_ENABLED` 不用于生产。 |
| 日限额 | `CLOUD_TRANSLATE_DAILY_LIMITS` | JSON 对象，每个启用引擎都必须配置 `requests`（次数）和 `utf8_bytes`（选区原文的 UTF-8 字节数）两项正整数。缺上限的引擎保持关闭。 |
| 短时限额 | `CLOUD_TRANSLATE_REQUESTS_PER_MINUTE_PER_SOURCE` | 默认 10 次／来源／60 秒，各云引擎合计；IPv6 按同一 /64 归并。使用已有 Redis。 |
| B 站免费入口 | `CLOUD_TRANSLATE_INDEX_ENABLED` | 需要时设为 `true`，日限额键名为 `indextranslate`。不填 Key。 |
| LibreTranslate | `CLOUD_TRANSLATE_LIBRETRANSLATE_URL`、`CLOUD_TRANSLATE_LIBRETRANSLATE_KEY` | 仅允许 `http://libretranslate:5000` 或原官方默认值 `https://libretranslate.com`。程序追加 `/translate`，不允许客户端指定地址，不自动回退。日限额键名为 `libretranslate`，没有密钥不启用。 |
| 百度 | `CLOUD_TRANSLATE_BAIDU_APP_ID`、`CLOUD_TRANSLATE_BAIDU_API_KEY` | 分别填[开发者信息](https://fanyi-api.baidu.com/manage/developer)里的 APP ID 和 [API Key 管理](https://fanyi-api.baidu.com/manage/apiKey)中创建的密钥值，不填密钥名称或 `Bearer` 前缀。日限额键名为 `baidu`。 |
| 阿里 | `CLOUD_TRANSLATE_ALIYUN_ACCESS_KEY_ID`、`CLOUD_TRANSLATE_ALIYUN_ACCESS_KEY_SECRET` | 使用有机器翻译权限的 AccessKey，不复用短信凭据；日限额键名为 `aliyun`。 |
| 有道 | `CLOUD_TRANSLATE_YOUDAO_APP_KEY`、`CLOUD_TRANSLATE_YOUDAO_APP_SECRET` | 用已开通文本翻译的应用；日限额键名为 `youdao`。 |
| RapidAPI | `CLOUD_TRANSLATE_RAPIDAPI_KEY` | 用已订阅 Text Translator 的应用 Key；日限额键名为 `rapidapi`。 |
| 统一登录回调 | `EXT_TRANSLATE_ALLOWED_REDIRECT_URIS` | JSON 数组，登记该版扩展实际生成的完整地址，例如 `https://<扩展ID>.chromiumapp.org/translate-auth`，不使用通配符。 |
| 平行线 AI | 已有 `WORKSPACE_AI_GATEWAY_URL`、`WORKSPACE_AI_SERVICE_SECRET` | 沿用主站连接 New API 钱包的原配置，不另外填厂商翻译 Key。 |

## 自建中英实例

正式站通过 `.deployment/libretranslate.env` 登记。部署选择器加载 `deploy/docker-compose.libretranslate.yml`，仅 API 加入现有 `libretranslate-selfhost_default` 网络。保留实例的宿主机回环绑定，不将 5000 端口发布到公网。仅支持英语、简体中文和自动检测原文。

实例的 `/opt/libretranslate-selfhost/.env.local` 只存宿主机地址和生成的 Key。API 直接加载此文件，并由 Compose 覆盖地址为容器服务名；不要复制 Key 到主站共享环境或仓库。两个环境文件均为 root 专用、权限 600。登记文件内容如下：

```dotenv
CLOUD_TRANSLATE_SERVER_ENABLED=true
CLOUD_TRANSLATE_DAILY_LIMITS={"libretranslate":{"requests":1000,"utf8_bytes":1000000}}
```

此文件的日限额整项覆盖共享环境。以后启用其他引擎应合并到同一个 JSON，并单独登记正式扩展回调。未登记回调时仍拒绝登录。变更配置或轮换 Key 后需要按发布流程重建 API；停用时撤下登记文件并重建 API，先确认共享环境没有另行启用官方服务。保留模型、密钥库与日计数。

## 多引擎配置

在 `.deployment/cloud-translate.env`（root 所有、权限 600）配置上表的百度、阿里、有道和 RapidAPI 七项凭据及以下开关和限额。部署选择器在自建覆盖之后加载 `deploy/docker-compose.cloud-translate.yml`，只向 API 注入该文件。日限额整项替换，因此保留 LibreTranslate。准备文件不会自动生效；轮换或停用时通过正常发布流程重建 API，撤下此覆盖后恢复原自建配置。

百度需开通[大模型文本翻译 API](https://fanyi-api.baidu.com/product/133)。主站固定使用机器翻译模式 `nmt`，不用默认大模型。单条原文同时受 6000 字符和 8 KiB UTF-8 限制。旧签名密钥不能当作 API Key。

```dotenv
CLOUD_TRANSLATE_SERVER_ENABLED=true
CLOUD_TRANSLATE_REQUESTS_PER_MINUTE_PER_SOURCE=10
CLOUD_TRANSLATE_DAILY_LIMITS='{"libretranslate":{"requests":1000,"utf8_bytes":1000000},"baidu":{"requests":50,"utf8_bytes":10000},"aliyun":{"requests":50,"utf8_bytes":10000},"youdao":{"requests":50,"utf8_bytes":10000},"rapidapi":{"requests":20,"utf8_bytes":2500}}'
# 获取实际 ID 后才登记，不使用占位符或通配符：
# EXT_TRANSLATE_ALLOWED_REDIRECT_URIS='["https://<扩展ID>.chromiumapp.org/translate-auth"]'
```

其它引擎按相同格式各加一项。次数与字节数任何一项到顶都直接停止；计数采用 UTC 日，先登记再调用厂商，请求到了厂商又失败也不退回或自动重发。这是平行线入口的上限，不代表厂商月赠额、模型成本或平台账单上限。

本机翻译不用服务器。B 站免费入口不要求登录；包括 LibreTranslate 在内的项目 Key 引擎和平台 AI 复用一次平行线扩展授权。两类额度分别结算：项目 Key 使用项目厂商账户，平台 AI 使用登录用户自己的额度。登录不会改变默认引擎，不自动发送任何已选文本。

## 上线前顺序

1. 确认最终包的扩展 ID，并用扩展 Service Worker 中的 `chrome.identity.getRedirectURL('translate-auth')` 读取完整回调，只记录这个非敏感地址。解压安装位置变化可能导致 ID 变化；要向多人分发同一正式回调时，使用稳定 ID 的发行包，按 [Chrome 扩展 ID 说明](https://developer.chrome.com/docs/extensions/reference/manifest/key) 核对。不要为不固定的包放开任意回调。
2. 确认主站 HTTPS 入口会覆盖 `X-Real-IP` 和 `X-Forwarded-Proto`，应用直连端口不暴露到公网；否则每来源限频没有可信依据。Redis 不可用时，正式云翻译拒绝请求；本机翻译不受影响。
3. 用经过审核的配套版本部署主站 API 与登录授权页，按既有流程应用迁移 `0135_cloud_translate_daily`。迁移只新增 `cloud_translate_daily_usage`，按 UTC 日期和引擎记录两项用量计数，不保存原文、账号或 Key。先保持正式开关关闭。实际部署的健康和版本检查不发厂商翻译请求。
4. 核对 `ENVIRONMENT=production`、凭据和限额后启用正式入口。沿用部署流程的 Compose 文件选择器与现有镜像重建 API 容器；仅重启旧容器不会重新读取环境文件。确认 `GET /api/v1/cloud-translate/providers` 只列出已配置服务与日上限的引擎。这个读接口不验证密钥也不消耗额度。
5. 若要验证真实厂商译文，先取得该次授权，用合成文本做定向验证；不要在推送、构建或部署流程里自动运行。异常时先关 `CLOUD_TRANSLATE_SERVER_ENABLED`，保留已记的日用量；不通过降库或清空计数恢复服务。
