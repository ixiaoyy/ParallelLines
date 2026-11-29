import json
import re
import unicodedata
from pathlib import Path

from app.core.exceptions import AppError

# 审核只用归一化副本；回复仍输出原始文本及原始换行。
_SPACE = re.compile(r"\s+")
_FENCE = re.compile(r"[\x09-\x0d\x20-\x7e\u4e00-\u9fff]")
MAX_PENDING_CHARS = 2048


def _normalize(text: str) -> str:
    return _SPACE.sub(" ", "".join(
        char for char in unicodedata.normalize("NFKC", text).casefold()
        if unicodedata.category(char) != "Cf"
    ))


def blocked() -> AppError:
    """统一输入和输出的安全提示，不返回命中词或原文。"""
    return AppError("ai_content_blocked", "内容未通过审核。", status_code=422)


class WorkspaceAiPolicy:
    """复用已确认的中英词表，英文按单词边界匹配。"""

    def __init__(self, terms: dict[str, list[str]], version: str) -> None:
        if set(terms) != {"zh", "en"} or not version:
            raise ValueError("invalid_workspace_ai_lexicon")
        zh, en = ([_normalize(word).strip() for word in terms[lang]] for lang in ("zh", "en"))
        if any(not words or "" in words or len(words) != len(set(words)) for words in (zh, en)):
            raise ValueError("invalid_workspace_ai_lexicon")
        self.version = version
        self.hold = max(map(len, zh + en)) + 2
        chinese = "|".join(map(re.escape, sorted(zh, key=len, reverse=True)))
        english = "|".join(map(re.escape, sorted(en, key=len, reverse=True)))
        prefix = rf"(?:{chinese})|(?<![a-z0-9_])(?:{english})"
        self._prefix = re.compile(prefix + r"(?=[^a-z0-9_])")
        self._complete = re.compile(prefix + r"(?![a-z0-9_])")

    def check_input(self, text: str) -> None:
        """输入必须整体通过；未通过不申请模型票据。"""
        if self._complete.search(_normalize(text)):
            raise blocked()

    def stream(self) -> "ReviewedText":
        """为单次回答创建独立审核状态，禁止跨请求复用尾部。"""
        return ReviewedText(self)


class ReviewedText:
    """按可归一化边界释放安全前缀；保留跨分片词条、英文词界及 Unicode 未定尾部。"""

    def __init__(self, policy: WorkspaceAiPolicy) -> None:
        self.policy = policy
        self.pending = ""
        self.left = ""

    def feed(self, delta: str) -> str:
        self.pending += delta
        if len(self.pending) > MAX_PENDING_CHARS:
            raise AppError("ai_reply_unreviewable", "回复暂无法安全审核。", status_code=502)
        # 只在 ASCII / 常用汉字起始符之前切分，避免把组合符序列或格式符尾部提前放出。
        fences = [match.start() for match in _FENCE.finditer(self.pending)]
        if not fences:
            return ""
        stable_size = fences.pop()
        stable = _normalize(self.pending[:stable_size])
        if self.policy._prefix.search(self.left + stable):
            raise blocked()
        for index in reversed(fences):
            normalized_prefix = _normalize(self.pending[:index])
            if len(stable) - len(normalized_prefix) >= self.policy.hold:
                safe, self.pending = self.pending[:index], self.pending[index:]
                self.left = normalized_prefix[-1:] or self.left
                return safe
        return ""

    def finish(self) -> str:
        """仅在上游正常结束后审核末尾，异常/取消不补发未审核正文。"""
        if self.policy._complete.search(self.left + _normalize(self.pending)):
            raise blocked()
        safe, self.pending = self.pending, ""
        return safe


def load_policy() -> WorkspaceAiPolicy:
    """从与应用一起发布的固定文件加载，不访问外部审核服务。"""
    lexicon = Path(__file__).with_name("workspace_ai_lexicon.json")
    raw = json.loads(lexicon.read_text(encoding="utf-8"))
    return WorkspaceAiPolicy(raw["terms"], raw["version"])
