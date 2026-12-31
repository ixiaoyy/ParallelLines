"""常规机器翻译适配器：固定厂商端点，凭据仅从服务端设置取得。"""

import asyncio
import re
from datetime import UTC, datetime
from hashlib import md5, sha256
from html import unescape
from secrets import randbits
from typing import Literal
from urllib.parse import urlencode
from uuid import uuid4

import httpx
from alibabacloud_tea_openapi.utils import Utils as AliOpenApiUtils
from darabonba.request import DaraRequest
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from app.core.config import CloudTranslateEngine, Settings

Engine = CloudTranslateEngine
Language = Literal["zh-CN", "zh-TW", "en", "ja", "ko", "fr", "de", "es"]
SourceLanguage = Literal["auto", "zh-CN", "zh-TW", "en", "ja", "ko", "fr", "de", "es"]

TEXT_LIMIT_BYTES = 8 * 1024
GOOGLE_URL = "https://translation.googleapis.com/language/translate/v2"
MICROSOFT_URL = "https://api.cognitive.microsofttranslator.com/translate"
_RAPIDAPI_HOST = "text-translator2.p.rapidapi.com"
_BAIDU_URL = "https://fanyi-api.baidu.com/api/trans/vip/translate"
_ALIYUN_HOST = "mt.cn-hangzhou.aliyuncs.com"
_YOUDAO_URL = "https://openapi.youdao.com/api"
LIBRETRANSLATE_DOCKER_URL = "http://libretranslate:5000"
_INDEX_URL = "https://index-translate.bilibili.com/v1/chat/completions"
_INDEX_MODEL = "Index-Translate-35B-A3B"
_INDEX_LANGS = {
    "zh-CN": "简体中文", "zh-TW": "繁体中文", "en": "英语", "ja": "日语",
    "ko": "韩语", "fr": "法语", "de": "德语", "es": "西班牙语",
}
_INDEX_THINK_PREFIX = re.compile(r"^\s*<think\b[^>]*>.*?</think\s*>", re.IGNORECASE | re.DOTALL)
_INDEX_THINK_MARKER = re.compile(r"</?think\b", re.IGNORECASE)
_LIBRETRANSLATE_LANGS = {"zh-CN": "zh", "zh-TW": "zt"}
_MS_LANGS = {"zh-CN": "zh-Hans", "zh-TW": "zh-Hant"}
_BAIDU_LANGS = {"zh-CN": "zh", "zh-TW": "cht", "ja": "jp", "ko": "kor", "fr": "fra", "es": "spa"}
_ALIYUN_LANGS = {"zh-CN": "zh", "zh-TW": "zh-tw"}
_YOUDAO_LANGS = {"zh-CN": "zh-CHS", "zh-TW": "zh-CHT"}

# 只暴露完整配置的引擎，不把其它业务（如阿里云短信）的凭据用于翻译。
_ENGINE_CREDENTIAL_FIELDS: dict[Engine, tuple[str, ...]] = {
    "libretranslate": ("cloud_translate_libretranslate_key",),
    "google": ("cloud_translate_google_key",),
    "microsoft": ("cloud_translate_microsoft_key",),
    "rapidapi": ("cloud_translate_rapidapi_key",),
    "baidu": ("cloud_translate_baidu_app_id", "cloud_translate_baidu_secret"),
    "aliyun": ("cloud_translate_aliyun_access_key_id", "cloud_translate_aliyun_access_key_secret"),
    "youdao": ("cloud_translate_youdao_app_key", "cloud_translate_youdao_app_secret"),
}


class CloudTranslateInput(BaseModel):
    """仅一次划词所需的纯文本和语言，不接受外部地址、模型或身份字段。"""

    model_config = ConfigDict(extra="forbid")
    engine: Engine
    text: str = Field(min_length=1, max_length=TEXT_LIMIT_BYTES)
    source_lang: SourceLanguage = "auto"
    target_lang: Language


class CloudTranslateOutput(BaseModel):
    translation: str
    source_lang: str


def uses_project_translation_key(engine: Engine) -> bool:
    """使用项目密钥的引擎共用扩展授权；云端仅 B 站公开接口免登录。"""
    return engine in _ENGINE_CREDENTIAL_FIELDS


def configured_engines(settings: Settings) -> list[Engine]:
    """只返回已配置的引擎标识，不返回密钥、地区或厂商响应。"""
    engines: list[Engine] = []
    if settings.cloud_translate_index_enabled:
        engines.append("indextranslate")
    engines.extend(
        engine for engine, fields in _ENGINE_CREDENTIAL_FIELDS.items()
        if all(_credential(getattr(settings, field)) for field in fields)
    )
    return engines


def _credential(value: SecretStr | str | None) -> str:
    return (value.get_secret_value() if isinstance(value, SecretStr) else value or "").strip()


def _source_language(code: str, vendor_codes: dict[str, str]) -> str:
    if not isinstance(code, str):
        raise ValueError("invalid_source_language")
    return next(
        (lang for lang, vendor in vendor_codes.items() if vendor.lower() == code.lower()),
        code,
    )


def _result(translation: str, source: str) -> CloudTranslateOutput:
    # 有些厂商省略原文语言；不把空译文或异常长结果当成成功。
    if (
        not isinstance(translation, str)
        or not translation.strip()
        or len(translation.encode("utf-8")) > 32 * 1024
    ):
        raise ValueError("invalid_cloud_translation")
    return CloudTranslateOutput(translation=translation.strip(), source_lang=source or "auto")


async def _translate_libretranslate(
    client: httpx.AsyncClient, settings: Settings, data: CloudTranslateInput
) -> CloudTranslateOutput:
    """仅向部署选定的实例发送项目 Key；不透传登录令牌，失败不切换实例。"""
    key = _credential(settings.cloud_translate_libretranslate_key)
    if not key:
        raise ValueError("libretranslate_unconfigured")
    response = await client.post(
        f"{settings.cloud_translate_libretranslate_url}/translate",
        json={
            "api_key": key,
            "q": data.text,
            "source": _LIBRETRANSLATE_LANGS.get(data.source_lang, data.source_lang),
            "target": _LIBRETRANSLATE_LANGS.get(data.target_lang, data.target_lang),
            "format": "text",
        },
    )
    response.raise_for_status()
    result = response.json()
    if result.get("error"):
        raise ValueError("libretranslate_unsuccessful")
    detected = result.get("detectedLanguage")
    source = data.source_lang
    if source == "auto" and isinstance(detected, dict):
        source = detected.get("language") or source
    # 自建实例的自动检测可能返回简体中文的 ISO 别名。
    if source == "zh-Hans":
        source = "zh-CN"
    return _result(result["translatedText"], _source_language(source, _LIBRETRANSLATE_LANGS))


async def _translate_index(
    client: httpx.AsyncClient, data: CloudTranslateInput,
) -> CloudTranslateOutput:
    """请求官方免费文本端点；只接受完整译文，不携带或回退到厂商凭据。"""
    target = _INDEX_LANGS[data.target_lang]
    source = _INDEX_LANGS.get(data.source_lang)
    material = f"{source}文本" if source else "文本"
    instruction = f"把下面的{material}翻译成{target}，只输出译文，保留原文分段。"
    response = await client.post(
        _INDEX_URL,
        json={
            "model": _INDEX_MODEL,
            "messages": [{"role": "user", "content": f"{instruction}\n\n{data.text}"}],
            "stream": False,
            "chat_template_kwargs": {"enable_thinking": False},
        },
    )
    response.raise_for_status()
    choice = response.json()["choices"][0]
    text = choice["message"]["content"]
    if choice.get("finish_reason") != "stop" or not isinstance(text, str):
        raise ValueError("invalid_index_translation")
    # 即使上游返回思考字段或带前置标记的正文，也不把这部分混入译文。
    text = _INDEX_THINK_PREFIX.sub("", text, count=1)
    if _INDEX_THINK_MARKER.search(text):
        raise ValueError("invalid_index_translation")
    return _result(text, data.source_lang)


async def _translate_rapidapi(
    client: httpx.AsyncClient, settings: Settings, data: CloudTranslateInput
) -> CloudTranslateOutput:
    """仅调用已订阅的 Text Translator；源语言在扩展本机确定，不额外调用语种识别。"""
    key = settings.cloud_translate_rapidapi_key
    if not key or data.source_lang == "auto":
        raise ValueError("rapidapi_source_or_key_missing")
    response = await client.post(
        f"https://{_RAPIDAPI_HOST}/translate",
        headers={"X-RapidAPI-Host": _RAPIDAPI_HOST, "X-RapidAPI-Key": key.get_secret_value()},
        data={
            "source_language": data.source_lang, "target_language": data.target_lang,
            "text": data.text,
        },
    )
    response.raise_for_status()
    body = response.json()
    if body.get("status") != "success":
        raise ValueError("rapidapi_translation_unsuccessful")
    translation = body["data"]["translatedText"]
    if not isinstance(translation, str):
        raise ValueError("invalid_cloud_response")
    return _result(translation, data.source_lang)


async def _translate_baidu(
    client: httpx.AsyncClient, settings: Settings, data: CloudTranslateInput
) -> CloudTranslateOutput:
    """使用百度通用文本翻译的开发者密钥签名，不调用大模型接口。"""
    appid = _credential(settings.cloud_translate_baidu_app_id)
    secret = _credential(settings.cloud_translate_baidu_secret)
    if not appid or not secret:
        raise ValueError("cloud_engine_unconfigured")
    salt = str(randbits(63))
    # 百度协议对未转义的原文签名，表单编码交给 HTTP 客户端；密钥本身不外发。
    sign = md5((appid + data.text + salt + secret).encode("utf-8"), usedforsecurity=False)
    response = await client.post(
        _BAIDU_URL,
        data={
            "q": data.text,
            "from": _BAIDU_LANGS.get(data.source_lang, data.source_lang),
            "to": _BAIDU_LANGS.get(data.target_lang, data.target_lang),
            "appid": appid,
            "salt": salt,
            "sign": sign.hexdigest(),
        },
    )
    response.raise_for_status()
    body = response.json()
    if str(body.get("error_code", "0")) != "0":
        raise ValueError("baidu_translation_unsuccessful")
    # 百度按行返回多个段落；输出保留它们的顺序和换行。
    text = "\n".join(segment["dst"] for segment in body["trans_result"])
    return _result(text, _source_language(body["from"], _BAIDU_LANGS))


async def _translate_aliyun(
    client: httpx.AsyncClient, settings: Settings, data: CloudTranslateInput
) -> CloudTranslateOutput:
    """复用已锁定的阿里云 SDK 签名工具，HTTP 仍走现有无重试客户端。"""
    body = urlencode({
        "FormatType": "text", "Scene": "general",
        "SourceLanguage": _ALIYUN_LANGS.get(data.source_lang, data.source_lang),
        "TargetLanguage": _ALIYUN_LANGS.get(data.target_lang, data.target_lang),
        "SourceText": data.text,
    }).encode("ascii")
    payload_hash = sha256(body).hexdigest()
    request = DaraRequest()
    request.method = "POST"
    request.pathname = "/"
    request.headers = {
        "host": _ALIYUN_HOST,
        "content-type": "application/x-www-form-urlencoded",
        "x-acs-action": "TranslateGeneral",
        "x-acs-version": "2018-10-12",
        "x-acs-date": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "x-acs-signature-nonce": uuid4().hex,
        "x-acs-content-sha256": payload_hash,
    }
    request.headers["authorization"] = AliOpenApiUtils.get_authorization(
        request, "ACS3-HMAC-SHA256", payload_hash,
        _credential(settings.cloud_translate_aliyun_access_key_id),
        _credential(settings.cloud_translate_aliyun_access_key_secret),
    )
    response = await client.post(f"https://{_ALIYUN_HOST}/", headers=request.headers, content=body)
    response.raise_for_status()
    payload = response.json()
    # TranslateGeneral 实际响应也会用字符串返回成功码，不能仅凭 HTTP 200 认定成功。
    if payload.get("Code") not in (200, "200"):
        raise ValueError("aliyun_translation_unsuccessful")
    result = payload["Data"]
    source = result.get("DetectedLanguage") or data.source_lang
    return _result(result["Translated"], _source_language(source, _ALIYUN_LANGS))


async def _translate_youdao(
    client: httpx.AsyncClient, settings: Settings, data: CloudTranslateInput
) -> CloudTranslateOutput:
    """按有道 v3 文本签名规则取摘要，仍发送完整原文而非签名截取片段。"""
    app_key = _credential(settings.cloud_translate_youdao_app_key)
    salt = uuid4().hex
    now = str(int(datetime.now(UTC).timestamp()))
    text = data.text
    signed_text = text if len(text) <= 20 else f"{text[:10]}{len(text)}{text[-10:]}"
    secret = _credential(settings.cloud_translate_youdao_app_secret)
    sign_input = app_key + signed_text + salt + now + secret
    response = await client.post(
        _YOUDAO_URL,
        data={
            "q": text,
            "from": _YOUDAO_LANGS.get(data.source_lang, data.source_lang),
            "to": _YOUDAO_LANGS.get(data.target_lang, data.target_lang),
            "appKey": app_key,
            "salt": salt,
            "curtime": now,
            "signType": "v3",
            "sign": sha256(sign_input.encode("utf-8")).hexdigest(),
        },
    )
    response.raise_for_status()
    body = response.json()
    if body.get("errorCode") != "0":
        raise ValueError("youdao_translation_unsuccessful")
    source = (body.get("l") or "").partition("2")[0] or data.source_lang
    translated = body["translation"]
    if not isinstance(translated, list):
        raise ValueError("invalid_cloud_response")
    return _result("\n".join(translated), _source_language(source, _YOUDAO_LANGS))


async def translate_cloud(
    client: httpx.AsyncClient, settings: Settings, data: CloudTranslateInput
) -> CloudTranslateOutput:
    """调用选定服务一次；总体超时，不自动重试或切换厂商。"""
    async with asyncio.timeout(10):
        if data.engine == "libretranslate":
            return await _translate_libretranslate(client, settings, data)
        if data.engine == "indextranslate":
            return await _translate_index(client, data)
        if data.engine == "rapidapi":
            return await _translate_rapidapi(client, settings, data)
        if data.engine == "baidu":
            return await _translate_baidu(client, settings, data)
        if data.engine == "aliyun":
            return await _translate_aliyun(client, settings, data)
        if data.engine == "youdao":
            return await _translate_youdao(client, settings, data)
        if data.engine == "google":
            key = settings.cloud_translate_google_key
            if not key:
                raise ValueError("cloud_engine_unconfigured")
            payload = {"q": data.text, "target": data.target_lang, "format": "text"}
            if data.source_lang != "auto":
                payload["source"] = data.source_lang
            response = await client.post(
                GOOGLE_URL, headers={"X-Goog-Api-Key": key.get_secret_value()}, json=payload
            )
            response.raise_for_status()
            row = response.json()["data"]["translations"][0]
            translation = unescape(row["translatedText"])
            source = row.get("detectedSourceLanguage") or data.source_lang
        else:
            key = settings.cloud_translate_microsoft_key
            if not key:
                raise ValueError("cloud_engine_unconfigured")
            params = {
                "api-version": "3.0",
                "to": _MS_LANGS.get(data.target_lang, data.target_lang),
                "textType": "plain",
            }
            if data.source_lang != "auto":
                params["from"] = _MS_LANGS.get(data.source_lang, data.source_lang)
            headers = {"Ocp-Apim-Subscription-Key": key.get_secret_value()}
            if settings.cloud_translate_microsoft_region:
                headers["Ocp-Apim-Subscription-Region"] = settings.cloud_translate_microsoft_region
            response = await client.post(
                MICROSOFT_URL, params=params, headers=headers, json=[{"Text": data.text}]
            )
            response.raise_for_status()
            row = response.json()[0]
            item = row["translations"][0]
            if item["to"].lower() != params["to"].lower():
                raise ValueError("wrong_cloud_target")
            translation = item["text"]
            source = row.get("detectedLanguage", {}).get("language") or data.source_lang
        if not isinstance(translation, str) or not isinstance(source, str):
            raise ValueError("invalid_cloud_response")
        return _result(translation, {"zh-Hans": "zh-CN", "zh-Hant": "zh-TW"}.get(source, source))
