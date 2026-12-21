"""阿废角色卡与确定性模拟模型。只做文字表达，既不查库也不调用网络。"""

from app.schemas.afei_chat import AfeiChatReply, AfeiChatRequest, AfeiChatSource, AfeiChatTopic
from app.services.afei_memory import LONG_AWAY_DAYS, UserImpression

# 人格：省电、嘴硬、心软；一到三句，笑点落在阿废自己身上，不拿用户开刀。
PERSONA_VERSION = "afei-v1"
CAT_REPLIES = (
    "窗台还没动静。我先给它留个位置，反正这点地方不另收租。",
    "看见橘色耳朵了。我没有一直偷看，只是正好面朝窗户。",
    "我给它留了半根火腿肠。是我吃不下，可不是什么见面礼。",
    "纸箱已经铺好了。暂时叫招待所，别跟房东说。",
    "猫粮买好了，比我给自己买菜还认真。它什么时候肯进门，得问它。",
    "小橘已经住进来了。房租我交，它负责把纸箱睡塌。",
)
PARTICIPATION_REPLIES = {
    "feed_noodles": "你给我送过泡面。谢了，差点让你看出我挺感动的。",
    "feed_fruit": "你给我送过水果。看来我偶尔也有人提醒别只吃碳水。",
    "feast": "你请过我吃大餐。我记得这顿，账先别往下翻。",
    "encourage": "你给我打过气。那句话挺管用的，不过别因此提高对我的预期。",
    "play": "你喊过我一起玩。能把玩也当回事的人，不多。",
    "study": "你建议过我学习。这条是建议，别把它算成我的学习成绩。",
    "exercise": "你提过让我运动。建议我收了，俯卧撑还得我自己做。",
    "work": "你给过我工作上的建议。建议我收到了，履历还得我自己写。",
    "sleep": "你劝过我休息。难得有人给我的长处提建议。",
    "book": "你送过我书，我收到了。翻没翻是另一笔账，别混在一起算。",
    "startup": "你鼓励过我开摊。听见了，开不开还得看锅钱够不够。",
}
JOB_REPLIES = {
    "unemployed": "现在待业。把起床也算工时的话，我倒是很有经验。",
    "flyer": "我靠发传单挣钱。人家愿意接过去看一眼，就已经比我的简历强了。",
    "milk_tea": "我在奶茶店上班。给自己调作息的时候，也能选少冰吗？",
    "store": "我做便利店夜班。白天别催我早起，那是我的下班时间。",
    "developer": "我现在是程序员。程序能跑的时候，我比谁都安静。",
    "stall": "我开了个面摊。主要工作是煮面，副业是盯着账本叹气。",
}


def choose_topic(body: AfeiChatRequest) -> tuple[AfeiChatTopic, bool]:
    """返回试聊话题和是否在追问；上一话题不提供任何游戏事实。"""
    line = body.message
    if any(
        word in line for word in ("别人的", "其他用户", "另一个账号", "别人聊", "谁给你", "谁送")
    ):
        return "privacy", False
    if line.rstrip("？?。!！… ") in ("然后呢", "后来呢", "还有呢", "那后来呢", "真的吗", "再讲讲"):
        return body.previous_topic or "casual", body.previous_topic is not None
    if (("送" in line or "给" in line) and "书" in line) and any(
        word in line for word in ("我", "记得")
    ):
        return "book", False
    if any(
        word in line
        for word in (
            "记得我",
            "记不记得我",
            "认识我",
            "我给你",
            "我喂过",
            "我做过",
            "我上次",
            "我昨天",
        )
    ):
        return "personal", False
    if any(word in line for word in ("小橘", "猫", "窗台")):
        return "cat", False
    if any(word in line for word in ("存款", "余额", "多少钱", "攒", "房租", "欠租", "账本")):
        return "wallet", False
    if any(
        word in line for word in ("职业", "工作", "上班", "面试", "失业", "下班", "面摊", "工资")
    ):
        return "job", False
    if "昨天" in line or "昨晚" in line:
        return "yesterday", False
    if "今天" in line:
        return "today", False
    if any(word in line for word in ("日记", "最近", "过得", "干嘛", "发生")):
        return "diary", False
    return "casual", False


def _impression_line(impression: UserImpression | None) -> str | None:
    """只基于真实记录生成关系语气，无真实依据时返回 None。"""
    if impression is None:
        return None
    prefix = f"{impression.nickname}，" if impression.nickname else ""
    if impression.total_interactions <= 0:
        if impression.nickname:
            return f"{prefix}我记住怎么叫你了。坐一会儿也算熟人。"
        return None
    if impression.away_days >= LONG_AWAY_DAYS:
        return f"{prefix}哟，还活着呢。隔了 {impression.away_days} 天才来，我还以为你也找到工作了。"
    if impression.dominant_role == "nagger":
        return f"{prefix}你来了？我刚打开招聘软件和书，真的。"
    if impression.dominant_role == "feeder":
        return f"{prefix}今天空手来的？之前没少受你投喂，我都记着呢。"
    if impression.dominant_role == "entrepreneur" or impression.startup_supporter:
        return f"{prefix}还记得以前劝我开摊的事吗？锅钱和账本我可一直盯着呢。"
    if impression.night_owl:
        return f"{prefix}又是半夜来串门。咱俩作息差不多，都属于节能待机型。"
    return None


def simulate_reply(
    topic: AfeiChatTopic,
    source: AfeiChatSource | None,
    *,
    cat_stage: int,
    occupation: str,
    action: str,
    participation: str | None,
    followup: bool,
    impression: UserImpression | None = None,
) -> AfeiChatReply:
    """只按已查到的事实和角色卡填充文字；没有依据时承认没查到。"""
    if topic == "privacy":
        line = "别人的悄悄话不归我转述。要不聊聊你和我的？"
    elif topic in ("personal", "book"):
        if not source:
            line = (
                "我还没翻到你送书的记录。要是你打算送，薄一点的就行。"
                if topic == "book"
                else "我还没翻到咱俩的参与记录。没关系，坐一会儿也算认识了。"
            )
        elif followup:
            line = "日记和流水就记到这里。要我往下编，那算我在吹牛。"
        elif topic == "personal" and (imp_line := _impression_line(impression)):
            line = imp_line
        else:
            line = PARTICIPATION_REPLIES.get(
                participation or "", "查到了，记录就在下面。原来你以前也来看过我。"
            )
    elif topic == "cat":
        line = (
            CAT_REPLIES[cat_stage]
            if 0 <= cat_stage < len(CAT_REPLIES)
            else "小橘这页我还没翻明白。"
        )
        if followup and cat_stage == len(CAT_REPLIES) - 1:
            line = "目前只记到它住进来的事。以后它肯不肯分我半张地毯，就不好说了。"
    elif topic == "wallet":
        line = "兜里还有多少，账本比我诚实。你看，我连叹气都没记成支出。"
    elif topic == "job":
        line = JOB_REPLIES.get(occupation, "职业那一栏还没看明白。让我再翻翻。")
    elif topic in ("diary", "today", "yesterday"):
        if not source:
            diary_period = {"diary": "能聊的", "today": "今天", "yesterday": "昨天"}[topic]
            line = f"手边这几页还没翻到{diary_period}的生活记录。没记下来的事，我不编。"
        elif followup:
            line = "就翻到这一笔。剩下的得等我真的经历过再说。"
        else:
            line = "日记里记了这一笔。你先看，我就不添油加醋了。"
    elif action == "sleep":
        line = "算你赶上我在梦里值班。要不坐会儿，声音小一点。"
    elif topic == "casual" and impression and impression.away_days >= LONG_AWAY_DAYS:
        line = f"哟，还活着呢。隔了 {impression.away_days} 天才来，我还以为你也找到工作了。"
    else:
        line = "问题不大，让我先躺会儿。你要是没急事，也可以在这儿坐一会儿。"

    return AfeiChatReply(
        mode="simulation", persona_version=PERSONA_VERSION, topic=topic, text=line, source=source
    )
