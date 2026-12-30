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
    "Expected a JSON object.": "请求正文必须为 JSON 对象。",
    "Setup configuration is unavailable.": "安装配置不可用。",
    "Setup configuration contains invalid fields.": "安装配置包含无效字段。",
    "Could not update setup configuration.": "无法更新安装配置。",
    "Could not validate the database configuration.": "无法验证数据库配置。",
    "Idempotency-Key is required.": "必须提供 Idempotency-Key。",
    "Setup configuration is invalid.": "安装配置无效。",
    "Could not start setup.": "无法启动安装。",
    "task_id is required.": "必须提供 task_id。",
    "Could not read setup task.": "无法读取安装任务。",
    "Task is not a setup task.": "此任务不是安装任务。",
    "Setup task has not completed successfully.": "安装任务尚未成功完成。",
    "Bench setup has not finished.": "Bench 安装尚未完成。",
    "Another setup task is still active.": "另一项安装任务仍在执行。",
    "Task is not the current setup attempt.": "此任务不属于当前安装尝试。",
    "db_type must be 'mariadb' or 'postgres'": "db_type 必须为 'mariadb' 或 'postgres'",
    "mariadb_password is required": "必须提供 mariadb_password",
    "postgres_password is required": "必须提供 postgres_password",
    "engine must be 'mariadb' or 'postgres'.": "engine 必须为 'mariadb' 或 'postgres'。",
    "password must be a string.": "password 必须为字符串。",
    "admin_user must be a string.": "admin_user 必须为字符串。",
    "host must be a string.": "host 必须为字符串。",
    "existing must be a boolean.": "existing 必须为布尔值。",
    "port must be an integer between 1 and 65535.": "port 必须为 1 至 65535 之间的整数。",
    "host and admin_user are required for an existing server.": "连接现有服务器时必须提供 host 和 admin_user。",
    "Repository URL is required.": "必须填写仓库 URL。",
    "Repository URL must be a valid git URL (https://, git@host:path, or a local path).": "仓库 URL 必须是有效的 Git URL（https://、git@host:path 或本地路径）。",
    "Branch name must not contain '..'.": "分支名称不能包含 '..'。",
    "Branch name must not start with '-' or end with '.'.": "分支名称不能以 '-' 开头或以 '.' 结尾。",
    "Branch name may only contain letters, numbers, hyphens, underscores, dots, and slashes.": "分支名称只能包含字母、数字、连字符、下划线、点号及斜杠。",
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
