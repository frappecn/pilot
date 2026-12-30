"""Request-local gettext translations for explicitly selected API-facing messages."""

from gettext import NullTranslations
from collections.abc import Iterable

_ZH_CN = {
    "Authentication is required.": "需要登录。",
    "Not authorized for this site": "没有此站点的访问权限",
    "Not authorized for this bench": "没有此 Bench 的访问权限",
    "Connect to the VPN to use Pilot.": "请连接 VPN 后使用 Pilot。",
    "Site configuration is unavailable.": "站点配置不可用。",
    "Bench configuration is unavailable.": "Bench 配置不可用。",
    "Admin is disabled.": "管理界面已禁用。",
    "Requests from another site cannot use this session.": "其他站点的请求无法使用此会话。",
    "Too many attempts. Try again later.": "尝试次数过多，请稍后重试。",
    "API route not found.": "未找到 API 路由。",
    "Method not allowed.": "不允许此请求方法。",
    "An internal error occurred.": "发生内部错误。",
    "Request payload is too large.": "请求载荷过大。",
    "Request failed.": "请求失败。",
}


class ChineseTranslations(NullTranslations):
    """Source-based gettext catalog; no generated files or runtime dependencies."""

    def gettext(self, message: str) -> str:
        return _ZH_CN.get(message, message)


_TRANSLATIONS = {"en": NullTranslations(), "zh-CN": ChineseTranslations()}


def select_locale(accepted: Iterable[tuple[str, float]]) -> str:
    """Choose the first supported language from quality-ordered Accept-Language."""
    for language, quality in accepted:
        if quality <= 0:
            continue
        base = language.lower().split("-")[0]
        if base == "zh":
            return "zh-CN"
        if base in ("en", "*"):
            return "en"
    return "en"


def translate(message: str, locale: str) -> str:
    return _TRANSLATIONS.get(locale, _TRANSLATIONS["en"]).gettext(message)


def request_gettext(message: str) -> str:
    """Read Quart's context-local request, not a process-wide language setting."""
    from quart import has_request_context, request

    locale = select_locale(request.accept_languages) if has_request_context() else "en"
    return translate(message, locale)
