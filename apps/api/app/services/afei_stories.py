"""阿废的日常插曲。代码作为冷却和纪念事件的稳定标识，金额均为虚拟分。"""

from typing import NamedTuple


class Incident(NamedTuple):
    code: str
    line: str
    stat: str
    delta: int
    cash: int = 0
    once: bool = False


# 日常生活：只在相应的活动中抽取，避免阿废睡着时还在刷手机。
DAILY = {
    "play": (
        Incident("phone", "手机砸脸。面容解锁成功。", "mood", -3),
        Incident("loop", "刷到自己昨天点过赞的视频。互联网逛完了。", "stress", 2),
        Incident("record", "刷新了小游戏纪录。终于有一行东西能写进简历。", "mood", 5, once=True),
        Incident("playlist", "歌单随机到十年前的老歌，原地发了三分钟呆。", "mood", 3),
        Incident("battery", "手机只剩 1% 电量，顽强坚持了二十分钟。", "stress", -2),
    ),
    "study": (
        Incident("english", "今天学会了一个单词：明天。", "mood", 2),
        Incident("book", "看完第一本书。桌子从此又开始晃了。", "stress", -4, once=True),
        Incident("notes", "笔记做了三页，其中两页是午饭计划。", "mood", 3),
        Incident("bookmark", "书签掉出来，原来上次只读到前言第三行。", "mood", 2),
        Incident("eureka", "突然看懂了昨天跳过的那一页。脑子发热了。", "stress", -3),
    ),
    "exercise": (
        Incident("mat", "瑜伽垫上印出了完整的肚皮。", "health", 2),
        Incident("step", "绕着床走了十圈，手环判定我在坐车。", "energy", -3),
        Incident("stretch", "终于摸到了脚趾。我一直以为那是两个小面包。", "mood", 4, once=True),
        Incident("plank", "平板支撑撑了四十秒，体感像是过了三个季度。", "health", 3),
    ),
    "idle": (
        Incident("drawer", "打扫完房间了。请不要打开抽屉。", "health", 2),
        Incident("sock", "床底那只袜子自己找到了另一半。", "mood", 3),
        Incident("fridge", "冰箱开了三次，里面还是那半根葱。", "stress", 2),
        Incident("mirror", "对着镜子练习说不。镜子同意了。", "mood", 2),
        Incident("plants", "给绿萝浇水。它比我长得有规划。", "stress", -3),
        Incident("dream", "写下第一个梦想：有一扇不用交租的窗。", "mood", 5, once=True),
        Incident("cloud", "盯着窗外那朵云，它从像一碗面变成了像两碗面。", "mood", 2),
    ),
    "eat": (
        Incident("egg", "今天荷包蛋的蛋黄居然没破，好兆头。", "mood", 4),
        Incident("soup_hot", "喝太急烫到了舌头，决定和热汤冷战五分钟。", "mood", -2),
        Incident("chopsticks", "两根筷子长度差了一毫米，还是凑合吃完了。", "stress", -1),
    ),
    "rest": (
        Incident("sunbeam", "阳光正好晒到被角，决定再躺十分钟。", "mood", 4),
        Incident("rain_nap", "听着窗外的雨声放空，感觉电充满了一格。", "stress", -4),
        Incident("pillow", "把枕头翻到凉的那一面，世界瞬间和平。", "energy", 3),
    ),
    "work": (
        Incident("resume_typo", "检查简历发现把熟练写成了熟睡，幸好还没发。", "stress", -2),
        Incident("jd_read", "招聘要求写着抗压能力强，我连被子都压不住。", "mood", 2),
        Incident("career_plan", "认真列了求职清单，第一条是准时起床。", "mood", 3),
    ),
    "startup": (
        Incident("broth", "试熬了一锅清汤，楼道里飘了半小时香味。", "mood", 4),
        Incident("signboard", "在草稿纸上画了十版招牌，最后选了字最胖的那个。", "stress", -2),
        Incident("cost_sheet", "拿计算器算了半天面粉成本，顺便把明天晚饭算进去了。", "mood", 2),
    ),
}

# 职业事件不直接发放工资，也不会在失业时抽中。
ON_SHIFT = {
    "flyer": (
        Incident("repeat", "同一个人接了我七张传单。他说家里正好缺杯垫。", "mood", 4),
        Incident("wind", "大风提前完成了我的派发任务。我又捡了一遍。", "energy", -4),
        Incident("shade", "找到了地铁口唯一一块树荫，站姿堪比保安。", "energy", 3),
        Incident("praise", "路过的大姐夸我递传单像发请柬，收了两张。", "mood", 5),
    ),
    "milk_tea": (
        Incident("pearl", "试喝到第八杯，开始害怕珍珠。", "satiety", 8),
        Incident("sugar", "顾客点了零糖全糖。我给了两根吸管。", "stress", 4),
        Incident("seal", "封口机今天格外听话，一杯都没漏。", "mood", 4),
        Incident("regular", "熟客记住我名字了，还祝我早点下班。", "stress", -4),
    ),
    "store": (
        Incident("barcode", "把自己的创可贴扫了一遍，查无此货。", "mood", -2),
        Incident("midnight", "夜班来了个买早饭的人。我俩都说早。", "mood", 4),
        Incident("oden", "关东煮咕嘟咕嘟响了一整晚，比我还敬业。", "stress", -3),
        Incident("shelf", "把饮料按颜色排了一整排，强迫症得到治愈。", "mood", 5),
    ),
    "developer": (
        Incident("bug", "修好一个问题，多了三个。工作稳定了。", "stress", 6),
        Incident("compile", "程序第一次跑通。没敢再碰键盘。", "mood", 7, once=True),
        Incident("rubber_duck", "对着水杯讲了一遍逻辑，水杯帮我找到了漏写的分号。", "stress", -4),
        Incident("pr_merge", "代码一次通过审核，感觉自己离退休又近了一天。", "mood", 5),
    ),
    "stall": (
        Incident("soup", "第一位顾客想续汤。小摊终于有了回头客。", "mood", 6, once=True),
        Incident("queue", "摊前排起长队，原来隔壁在发免费鸡蛋。", "stress", 4),
        Incident("extra_scallion", "给加班路过的客人多加了把葱花，他笑得很开心。", "mood", 5),
        Incident("sold_out", "收摊前最后一份面刚卖完，锅底干净得像洗过。", "mood", 6),
    ),
}

# 小橘正式入住后才会进入日常插曲池。
CAT_DAILY = (
    Incident("cat_keyboard", "小橘踩着键盘帮我发了一串问号。语气很像我。", "mood", 5),
    Incident("cat_box_nap", "小橘把自己折进纸箱里，完美贴合四个角。", "stress", -4),
    Incident("cat_wait_door", "推门就看见小橘蹲在鞋柜旁，尾巴竖成天线。", "mood", 6),
    Incident("cat_sun", "和小橘并排晒了十分钟太阳，谁也没提房租的事。", "stress", -5),
    Incident("cat_purr", "小橘趴在肚子上打呼噜，心跳同步降速了。", "health", 3),
    Incident("cat_stare", "小橘盯着墙角看了半小时，我也跟着看了二十分钟。", "mood", 3),
)

FINANCE = (
    Incident("coins", "沙发缝里掉出五块钱。先记作被动收入。", "mood", 2, 500, True),
    Incident("drink", "买了杯奶茶庆祝自己今天没乱花钱。", "mood", 6, -1200),
    Incident("refund", "过期优惠券居然能退。", "mood", 2, 200),
    Incident("umbrella", "买了把小伞。走到门口就放晴了。", "mood", -1, -600),
    Incident("bottle", "卖掉空瓶子。循环经济从床头开始。", "energy", -2, 300),
    Incident("chair", "买了把二手椅子。老板送了一颗多余的螺丝。", "mood", 5, -5000, True),
    Incident("postcard", "买了张明信片，寄给以后有钱的自己。", "stress", -3, -200, True),
    Incident("snack", "发现限时半价饼干，买回来发现只剩半块。", "satiety", 4, -300),
)
HEALTH = (
    Incident("sneeze", "打了个喷嚏，呆毛弯到了另一边。", "health", -4),
    Incident("blanket", "把自己裹成春卷。保温成功。", "health", 3),
    Incident("water", "今天喝够了水。跑厕所也算运动。", "health", 3),
    Incident("eyes", "盯屏幕太久，窗外的楼都像像素块。", "health", -3),
    Incident("nap", "趴桌眯了会儿。脸上多了一排键帽印。", "energy", 5),
    Incident("clinic", "去诊所量了体温。医生建议少跟闹钟吵架。", "health", 8, -800),
    Incident("cold", "吹风扇吹到鼻塞，鼻音反而很好听。", "health", -5),
    Incident("walk", "下楼绕着小区走了两圈，腿比脑子先清醒。", "health", 4),
)
SOCIAL = (
    Incident("neighbor", "替邻居收了快递。他分了我两个橘子。", "satiety", 6),
    Incident("hello", "跟楼下大爷点了下头。今日社交达标。", "mood", 3),
    Incident("call", "终于接通一个陌生电话。对方也在找工作。", "stress", -3),
    Incident("friend", "老朋友发来一句在吗。聊了半天，两个人都没借钱。", "mood", 5),
    Incident("letter", "第一次收到写着阿废收的信。舍不得拆。", "mood", 7, once=True),
    Incident("vendor", "楼下摊主多塞了我一根葱，说是老顾客福利。", "mood", 4),
)
ODD = (
    Incident("parcel", "收到一个写着请勿倒置的空纸箱。", "stress", 2, once=True),
    Incident("knock", "门响了三次。打开门，只有一阵风。", "mood", -2),
    Incident("pixel", "屁股上的方块亮了一秒。难道我充满了？", "energy", 7),
    Incident("clock", "挂钟停了。第一次觉得自己走在时间前面。", "stress", -5),
    Incident("parallel", "窗玻璃上另一个我，比我早眨了一次眼。", "mood", 5, once=True),
)
