"""按原执行者登记，键同时限定策略、观测、申请和原生认领，不从浏览器接收脚本路径。"""

from app.core.config import Settings
from app.operation_registry import DESKTOP, HOST_ENTRIES, HOST_SLOTS, SERVICES, WORKFLOWS
from app.schemas.operations import Entry
from app.services.afei_life import STEP
from app.services.automation_sources import UPSTREAM
from app.services.community_schedule import CONTENT_CHANNELS, CONTENT_TASK, CONTENT_TIMES
from app.services.workspace_hot_lists import HOT_SOURCES

DONGJING_DAILY = "dongjing_auto_publish"
DONGJING_TIME = "10:00"

CHANNELS = {
    "weibo_snapshot": ("微博热搜快照", "采集前 20 条非广告热搜。热搜栏目复用同一时段的快照。"),
    "news": ("科技资讯", "OpenAI 和 Google 官方订阅源；按来源与事件去重。"),
    "sports": ("体坛快讯", "BBC Sport 订阅源；只用有日期的新内容。"),
    "hot_search": ("热搜话题", "使用当期微博快照，不把榜单当作已核实的事实。"),
    "reading": ("每日读书", "原读书服务按日期和时段生成，保留发布模式与防重。"),
    "overseas": ("海外动态", "白名单原创动态去重后合为一篇，最多五条。"),
}
INTERVALS = {
    "afei_life_tick": ("阿废世界推进", None),
    "cleanup_expired_uploads": ("清理临时上传", "background_upload_cleanup_interval_seconds"),
    "cleanup_expired_sessions": ("清理过期会话", "background_session_cleanup_interval_seconds"),
}
EVENTS = {
    "create_notification": "站内通知",
    "send_email": "账号邮件",
    "send_notification_email": "通知邮件",
    "deliver_webhook": "Webhook 投递",
    "create_site_backup": "站点备份",
    "rebuild_search_index": "搜索索引重建",
}
# 人工材料准备与原站发布分开；不接受任意版本库或路径。
SCRIPTS = {
    "dongjing_collect": (
        "什么动静 · 素材征集",
        "素材渠道复核与编辑检索表",
        "selection",
        "仅整理公开线索，保留原帖、脱敏与许可复核。",
    ),
    "dongjing_screen": (
        "什么动静 · 初筛",
        "screen_dongjing.py",
        "selection",
        "对照历史链接和来源，生成筛选索引、盲看及待补证材料。",
    ),
    "game_catalog": (
        "游戏批次导入",
        "目录数据迁移与目录管理",
        "games",
        "先核对分类、原站、可见性与资源版本。不得根据巡检结果自动下架。",
    ),
    "game_covers": (
        "游戏封面维护",
        "正式封面清单与 coverAspectManifest.ts",
        "covers",
        "核对游戏画面、尺寸、比例和版本路径；旧文字封面生成器不作为发布入口。",
    ),
    "image_optimize": (
        "静态图片压缩",
        "optimize_static_images.py",
        "covers",
        "先看原图与候选差异，写入和发布须另行确认。",
    ),
    "asset_upload": (
        "静态资源与 CDN 同步",
        "upload_static_web_assets.py",
        "covers",
        "按版本上传、回读、再验证页面；不自动清理旧版本。",
    ),
    "upload_migrate": (
        "上传文件迁移",
        "app.migrate_uploads_to_s3",
        None,
        "先核对源端、批次及目标对象，保留原文件。",
    ),
    "ratings_prepare": (
        "游戏 AI 评分转换",
        "prepare_external_ai_ratings.py",
        "games",
        "从已验收的外部报告转换，不调用模型。",
    ),
    "ratings_validate": (
        "游戏 AI 评分校验",
        "validate_catalog_ai_ratings.py",
        "games",
        "核对报告批次、规则、分值与权重。",
    ),
    "ratings_import": (
        "游戏 AI 评分导入",
        "catalog_ai_ratings.py",
        "games",
        "仅导入已复核的评分包，走原授权路径。",
    ),
    "tool_index": (
        "工具索引更新",
        "scripts/search-index.ts",
        "toolbox",
        "对照已登记工具与公开索引，校验搜索页。",
    ),
    "extension_bundle": (
        "扩展版本和交付材料",
        "scripts/extension-downloads.ts",
        "toolbox",
        "核对原包、源码、许可与声明，缺项不发布。",
    ),
    "media_core": (
        "媒体核心与源码包",
        "build-media-core.yml · package-library-sources.py",
        "toolbox",
        "核对锁定来源、媒体运行包与对应源码。",
    ),
    "weather": ("天气城市资源", "build_weather_cities.py", None, "从本地城市资料生成只读资源。"),
    "guides": (
        "官方指南同步",
        "app.sync_quality_posts",
        None,
        "比对公告内容，由原命令同步，不在管理页发帖。",
    ),
}
# 旧本机脚本只提示迁移去向，不在新站重新启用。
ARCHIVED = {
    "old_news": (
        "旧资讯与体育脚本",
        "publish_xiaoxiao_news.py · publish_xiaoxiao_sports.py · publish_frontier_news_api.py",
    ),
    "old_hot": ("旧热搜脚本", "publish_xiaogua_hot_search.py"),
    "old_living": (
        "旧日更与读书脚本",
        "plan_living_forum_day.py · publish_living_forum_api.py · publish_daily_reading.py",
    ),
    "old_seed": (
        "旧人设和互动种子",
        "seed_persona_discussions.py · seed_persona_engagement.py · "
        "seed_review_topic.py · auto_seed_topics.py",
    ),
    "old_cover": ("旧文字封面生成器", "generate_catalog_title_covers.py"),
}
RETIRED = {
    "collect_frontier_news": "旧资讯采集",
    "publish_living_forum_day": "旧圈子日更",
    "publish_daily_reading": "旧读书任务",
    "send_digest_emails": "旧邮件摘要",
    "recompute_hot_scores": "旧热度重算",
    "living": "生活小问",
}
SOURCES = {
    "game_origins": "游戏原站巡检",
    "sites": "站点可用性",
    "project_versions": "上游项目版本",
    "project_licenses": "上游许可证",
    "toolbox": "工具与扩展索引",
    "covers": "封面与资源",
    "games": "游戏目录对照",
    "community": "圈子发布回执",
    "selection": "什么动静选片",
    "hot_lists": "工作台热榜快照",
}


def intervals(settings: Settings) -> dict[str, int]:
    """与原维护任务共用实际设置和时间桶长度，不替原 worker 修改周期。"""
    return {
        key: getattr(settings, attr) if attr else int(STEP.total_seconds())
        for key, (_, attr) in INTERVALS.items()
    }


def catalog(settings: Settings) -> dict[str, Entry]:
    """为本次请求构造独立条目，避免不同管理员间共享回执。"""
    rows: dict[str, Entry] = {}

    def add(key, label, group, owner, entry, mode, schedule, note, **kw):
        """固定登记实体；冲突时停止，不覆盖另一执行者。"""
        if key in rows:
            raise ValueError("duplicate_task")
        rows[key] = Entry(
            key=key,
            label=label,
            group=group,
            owner=owner,
            entry=entry,
            mode=mode,
            schedule=schedule,
            note=note,
            **kw,
        )

    for channel in CONTENT_CHANNELS:
        label, note = CHANNELS[channel]
        add(
            "circle_" + channel,
            label,
            "内容采集",
            "圈子执行器",
            {
                "weibo_snapshot": "collect_weibo_hot_search.py",
                "reading": "daily_reading.py",
                "overseas": "overseas_content.py",
            }.get(channel, "scheduled_content.py")
            + " · "
            + channel,
            "channel",
            " / ".join(CONTENT_TIMES),
            note,
            task=CONTENT_TASK,
            source="community",
            slots=list(CONTENT_TIMES),
        )
    for code, spec in HOT_SOURCES.items():
        add(
            "hot_" + code,
            spec.label,
            "内容采集",
            "工作台",
            "workspace_hot_lists." + code,
            "cache",
            "按访问刷新",
            "沿用五分钟缓存与原站刷新逻辑。读取快照不会访问上游。",
            source="hot_lists",
            actions=["refresh"],
        )
    # 本机定时执行，后台只控制开关和回执，不接受任意脚本或手工交接申请。
    add(
        DONGJING_DAILY,
        "什么动静 · 自动发布",
        "内容采集",
        "本机 Codex",
        "scripts.dongjing_daily",
        "offline",
        "已暂停",
        "每天北京时间 10:00 选取公开原截图。排除隐私风险和重复来源，合格内容直接发布。",
        slots=[],
    )
    for key, (label, entry, source, note) in SCRIPTS.items():
        owner = "工具箱仓库" if source == "toolbox" else "主站仓库"
        add(
            key,
            label,
            "内容采集" if source == "selection" else "资源更新",
            owner,
            entry,
            "offline",
            "指定批次",
            note,
            source=source,
            actions=[
                "prepare"
                if key
                not in (
                    "asset_upload",
                    "ratings_import",
                    "guides",
                    "game_catalog",
                    "upload_migrate",
                )
                else "publish"
            ],
        )
    for key, seconds in intervals(settings).items():
        cycle = (
            (f"每 {seconds // 60} 分钟" if seconds % 60 == 0 else f"每 {seconds} 秒")
            if seconds > 0
            else "已关闭"
        )
        add(
            key,
            INTERVALS[key][0],
            "系统维护",
            "维护执行器",
            key,
            "interval",
            cycle,
            "由原维护队列按时间桶去重，后台不补跑。",
            task=key,
        )
    for key, label in EVENTS.items():
        actions = ["prepare"] if key in ("create_site_backup", "rebuild_search_index") else []
        add(
            key,
            label,
            "系统维护",
            "主站队列",
            key,
            "event",
            "按需触发",
            {
                "create_site_backup": "运维确认后完整备份，包含上传文件。请先核实存储和容量。",
                "rebuild_search_index": "运维确认后全量重建并移除失效索引。请先核实维护窗口。",
            }.get(key, "沿用原业务入口和重试规则，不重发历史事件。"),
            task=key,
            actions=actions,
        )
    add(
        "account",
        "跨站账号开户",
        "系统维护",
        "系统定时器",
        "parallellines-account-projection.timer",
        "host",
        "上轮结束后 1 分钟",
        "定时检查与实际开户分开。禁止再次创建账号或补发额度。",
        task="project_verified_account",
        origin="host",
        actions=["review"],
    )
    for key, (label, entry) in HOST_ENTRIES.items():
        hour, minute, step = HOST_SLOTS.get(key, (0, 0, 12))
        cadence = (
            f"每日 {hour:02d}:{minute:02d}" if step == 24 else f"每 {step} 小时 · {minute:02d} 分"
        )
        if key == "tls_main":
            cadence = "每 12 小时"
        owner = (
            "系统定时器"
            if entry.endswith(".timer")
            else ("Certbot" if key == "tls_main" else "系统 cron")
        )
        add(
            key,
            label,
            "系统维护",
            owner,
            entry,
            "host",
            cadence,
            "只检查原调度。续期、删除和重载需原运维入口确认。",
            origin="host",
            actions=["review"],
        )
    for key, name in DESKTOP.items():
        old = key.startswith("legacy")
        add(
            key,
            name,
            "历史任务" if old else "系统维护",
            "本机",
            name,
            "retired" if old else "host",
            "不接管" if old else "每日",
            "由本机计划管理，不另建任务。",
            origin="desktop",
        )
    for key, (label, scripts) in ARCHIVED.items():
        add(
            key,
            label,
            "历史任务",
            "旧脚本",
            scripts,
            "retired",
            "不接管",
            "仅作历史索引，不恢复旧脚本。",
        )
    for key, label in RETIRED.items():
        add(
            "legacy_" + key,
            label,
            "历史任务",
            "原队列",
            key,
            "retired",
            "已退休",
            "只保留历史记录，不恢复旧的发布或互动任务。",
            task=key if key != "living" else None,
        )
    for key, (label, repo, file) in WORKFLOWS.items():
        add(
            key,
            label,
            "项目运维",
            "GitHub Actions",
            repo + "/.github/workflows/" + file,
            "project",
            "由原工作流触发",
            "仅跟踪原工作流和版本，构建成功不代表已经上线。",
            origin="actions",
            actions=["review"],
        )
    for key, (label, name) in SERVICES.items():
        add(
            "service_" + key,
            label,
            "项目运维",
            "生产服务",
            name,
            "project",
            "常驻服务",
            "健康状态仅代表容器探针，版本取自运行镜像；不接管服务进程。",
            origin="host",
            actions=["publish", "rollback", "repair"],
        )
    for name, repo in UPSTREAM.items():
        add(
            "upgrade_" + repo.split("/")[-1].replace("-", "_"),
            name + " 更新",
            "项目运维",
            "原项目维护者",
            repo,
            "project",
            "按版本复核",
            "核对发行说明、许可材料、定制补丁和恢复版本，再向原项目申请升级。",
            source="project_versions",
            actions=["prepare"],
        )
    for code, label in SOURCES.items():
        add(
            "source_" + code,
            label,
            "复核流程",
            "自动化中心",
            code,
            "source",
            "手动导入" if code == "selection" else "按已保存计划",
            "打开流程查看配置，创建时不自动执行。",
            source=code,
        )
    return rows
