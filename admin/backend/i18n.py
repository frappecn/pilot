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
    "Request body must be a JSON object.": "请求正文必须是 JSON 对象。",
    "One or more request fields are invalid.": "一个或多个请求字段无效。",
    "Cannot connect to the site database.": "无法连接站点数据库。",
    "A conflicting task is already active.": "已有冲突任务正在执行。",
    "Could not check your plan. Try again in a minute.": "无法检查套餐，请一分钟后重试。",
    "Not in the free trial. Upgrade to use it.": "不在免费试用期内，请升级后使用。",
    "The site name is already in use.": "站点名称已被使用。",
    "Site login configuration is unavailable.": "站点登录配置不可用。",
    "Could not create a site login session.": "无法创建站点登录会话。",
    "Backup not found.": "未找到备份。",
    "Backup filename is invalid.": "备份文件名无效。",
    "Backup file not found.": "未找到备份文件。",
    "Offsite backup not found.": "未找到异地备份。",
    "A Let's Encrypt account email is required to issue certificates.": "签发证书需要 Let's Encrypt 账户邮箱。",
    "TLS is already enabled.": "TLS 已启用。",
    "Domain not found.": "未找到域名。",
    "Only setting {\"primary\": true} is supported.": "仅支持设置 {\"primary\": true}。",
    "Restoring from another site needs a bench session.": "从其他站点恢复需要 Bench 会话。",
    "Restoring from Frappe Cloud needs a bench session.": "从 Frappe Cloud 恢复需要 Bench 会话。",
    "Restoring from a remote site needs a bench session.": "从远程站点恢复需要 Bench 会话。",
    "Installing an app from a repository needs a bench session.": "从仓库安装应用需要 Bench 会话。",
    "App name or repository is required.": "必须提供应用名称或仓库。",
    "Task does not belong to this site.": "任务不属于此站点。",
    "Send `code` as text and `commit` as true or false.": "请将 `code` 作为文本发送，`commit` 必须为 true 或 false。",
    "Could not load suggestions from the site.": "无法从站点加载补全建议。",
    "Enter a path that starts with /.": "请输入以 / 开头的路径。",
    "Could not read tasks.": "无法读取任务列表。",
    "Could not read task.": "无法读取任务。",
    "Could not cancel task.": "无法取消任务。",
    "This task requires fresh credentials and cannot be retried.": "此任务需要新的凭据，无法重试。",
    "An active task cannot be retried.": "正在执行的任务无法重试。",
    "Could not retry task.": "无法重试任务。",
    "Task output is not available.": "任务输出不可用。",
    "Only failed tasks can be debugged.": "只能调试失败的任务。",
    "Connect an AI assistant in Settings first.": "请先在设置中连接 AI 助手。",
    "Could not read installed apps.": "无法读取已安装的应用。",
    "Could not read marketplace apps.": "无法读取应用市场。",
    "Could not start app installation.": "无法启动应用安装。",
    "App fields must be strings.": "应用字段必须为字符串。",
    "sites must be a list of strings.": "sites 必须为字符串列表。",
    "Could not read the app.": "无法读取应用。",
    "Repository URL must be a string.": "仓库 URL 必须为字符串。",
    "Could not update the app upstream.": "无法更新应用的上游仓库。",
    "Could not start app removal.": "无法启动应用移除。",
    "Choose a branch.": "请选择分支。",
    "Could not start the branch switch.": "无法启动分支切换。",
    "follow_branch must be true or false.": "follow_branch 必须为 true 或 false。",
    "Could not change where the app gets updates from.": "无法更改应用的更新来源。",
    "Could not start fetching app updates.": "无法启动应用更新获取。",
    "Invalid bench name.": "Bench 名称无效。",
    "Could not read the bench.": "无法读取 Bench。",
    "Could not read the bench configuration.": "无法读取 Bench 配置。",
    "Start, stop, and restart are only supported for production benches.": "仅生产环境的 Bench 支持启动、停止及重启。",
    "Could not complete the bench action.": "无法完成 Bench 操作。",
    "The active bench cannot be dropped.": "无法删除当前活动的 Bench。",
    "Dropping a production bench requires non-interactive system privileges.": "删除生产环境的 Bench 需要非交互式系统权限。",
    "Could not drop the bench.": "无法删除 Bench。",
    "Could not read wildcard domains.": "无法读取泛域名。",
    "Bench fields must be strings.": "Bench 字段必须为字符串。",
    "admin_tls must be a boolean.": "admin_tls 必须为布尔值。",
    "Bench name must contain only letters, numbers, '-' and '_'.": "Bench 名称只能包含字母、数字、'-' 和 '_'。",
    "Database must be 'mariadb', 'postgres', or 'sqlite'.": "数据库必须为 'mariadb'、'postgres' 或 'sqlite'。",
    "Admin domain is required so the bench is reachable in production.": "必须提供管理域名，以便在生产环境访问 Bench。",
    "Admin domain must differ from the bench/site name.": "管理域名必须与 Bench/站点名称不同。",
    "Production bench creation requires non-interactive system privileges.": "创建生产环境的 Bench 需要非交互式系统权限。",
    "The bench was created but its setup server could not be started.": "Bench 已创建，但无法启动其安装服务器。",
    "domain must be a string.": "domain 必须为字符串。",
    "scheme must be a string.": "scheme 必须为字符串。",
    "scheme is valid only with domain.": "scheme 仅在提供 domain 时有效。",
    "Provide either domain or port, not both.": "请提供 domain 或 port，不能同时提供。",
    "domain must be a valid hostname.": "domain 必须为有效的主机名。",
    "scheme must be 'http' or 'https'.": "scheme 必须为 'http' 或 'https'。",
    "port must be an integer.": "port 必须为整数。",
    "port must be between 1 and 65535.": "port 必须在 1 至 65535 之间。",
    "Bench management is disabled on this server.": "此服务器已禁用 Bench 管理。",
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
