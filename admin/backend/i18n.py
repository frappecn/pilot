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
    "That code is not valid.": "该验证码无效。",
    "Enter a code from one of your devices, or a recovery code.": "请输入设备验证码或恢复码。",
    "Site not found.": "未找到站点。",
    "The server storage is full, so the sign-in link could not be checked. Free up space or upgrade the storage.": "服务器存储空间已满，无法验证登录链接。请释放空间或扩容存储。",
    "Invalid or expired sign-in link.": "登录链接无效或已过期。",
    "This server is still starting. Try again in a minute.": "服务器仍在启动，请一分钟后重试。",
    "No admin password configured in bench.toml": "bench.toml 中未配置管理员密码",
    "Incorrect password.": "密码错误。",
    "New password must differ from the current password.": "新密码必须与当前密码不同。",
    "Password must not be a stored password hash.": "密码不能是已存储的密码哈希。",
    "Password must be at least 8 characters.": "密码至少需要 8 个字符。",
    "Password must contain upper and lower case letters.": "密码必须同时包含大小写字母。",
    "Password must contain at least one number.": "密码必须包含至少一个数字。",
    "Password must contain at least one symbol.": "密码必须包含至少一个符号。",
    "A device name is required.": "必须填写设备名称。",
    "Device names cannot contain a slash.": "设备名称不能含有斜杠。",
    "Device names cannot contain control characters.": "设备名称不能含有控制字符。",
    "No such device.": "没有此设备。",
    "Could not read settings.": "无法读取设置。",
    "No such active session.": "没有此活动会话。",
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
