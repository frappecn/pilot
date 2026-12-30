import ast
from pathlib import Path
import unittest

from admin.backend.i18n import _ZH_CN, select_locale, translate


class TranslationTests(unittest.TestCase):
    def test_language_preferences(self):
        self.assertEqual(select_locale([("fr", 1), ("zh-Hans", 0.8)]), "zh-CN")
        self.assertEqual(select_locale([("en-US", 1), ("zh", 0.8)]), "en")
        self.assertEqual(select_locale([("zh-CN", 0)]), "en")
        self.assertEqual(select_locale([]), "en")

    def test_fallback_and_independent_locales(self):
        message = "Authentication is required."
        self.assertEqual(translate(message, "zh-CN"), "需要登录。")
        self.assertEqual(translate(message, "en"), message)
        self.assertEqual(translate(message, "fr"), message)
        self.assertEqual(translate("site.example raw log", "zh-CN"), "site.example raw log")


    def test_sign_in_and_password_messages(self):
        self.assertEqual(translate("Incorrect password.", "zh-CN"), "密码错误。")
        self.assertEqual(translate("That code is not valid.", "zh-CN"), "该验证码无效。")
        self.assertIn("bench.toml", translate("No admin password configured in bench.toml", "zh-CN"))
        self.assertIn("8", translate("Password must be at least 8 characters.", "zh-CN"))
        self.assertEqual(translate("A device named 'Admin' is already enrolled.", "zh-CN"),
                         "A device named 'Admin' is already enrolled.")


    def test_setup_messages_preserve_identifiers_and_limits(self):
        self.assertEqual(translate("db_type must be 'mariadb' or 'postgres'", "zh-CN"),
                         "db_type 必须为 'mariadb' 或 'postgres'")
        self.assertIn("Idempotency-Key", translate("Idempotency-Key is required.", "zh-CN"))
        self.assertIn("65535", translate("port must be an integer between 1 and 65535.", "zh-CN"))
        self.assertIn("git@host:path", translate("Repository URL must be a valid git URL (https://, git@host:path, or a local path).", "zh-CN"))
        self.assertEqual(translate("Task not found: wizard-123", "zh-CN"), "Task not found: wizard-123")


    def test_site_errors_keep_scope_and_payload_fields(self):
        self.assertIn("Bench", translate("Restoring from another site needs a bench session.", "zh-CN"))
        self.assertIn('{"primary": true}', translate('Only setting {"primary": true} is supported.', "zh-CN"))
        self.assertIn("`commit`", translate("Send `code` as text and `commit` as true or false.", "zh-CN"))
        self.assertEqual(translate("Backup file not found.", "zh-CN"), "未找到备份文件。")
        self.assertEqual(translate("raw remote log", "zh-CN"), "raw remote log")


    def test_task_and_bench_constraints_keep_identifiers_and_privileges(self):
        self.assertIn("无法重试", translate("An active task cannot be retried.", "zh-CN"))
        self.assertIn("非交互式系统权限", translate("Dropping a production bench requires non-interactive system privileges.", "zh-CN"))
        self.assertIn("'sqlite'", translate("Database must be 'mariadb', 'postgres', or 'sqlite'.", "zh-CN"))
        self.assertIn("follow_branch", translate("follow_branch must be true or false.", "zh-CN"))
        self.assertEqual(translate("git fetch origin: permission denied", "zh-CN"), "git fetch origin: permission denied")


    def test_database_log_errors_preserve_fields_and_actions(self):
        self.assertIn("process_id", translate("process_id must be a positive integer.", "zh-CN"))
        self.assertIn("read_only", translate("read_only must be a boolean.", "zh-CN"))
        self.assertIn("InnoDB", translate("Could not queue the InnoDB Buffer Pool size change.", "zh-CN"))
        self.assertEqual(translate("Could not purge binary logs.", "zh-CN"), "无法清理二进制日志。")
        self.assertEqual(translate("SELECT * FROM tabSite", "zh-CN"), "SELECT * FROM tabSite")


    def test_security_errors_preserve_risk_and_saved_state(self):
        self.assertIn("最后一个", translate("Refusing to remove the last authorized key.", "zh-CN"))
        self.assertIn("失去", translate("Connect to the VPN first. If not, you would lose access to Pilot now.", "zh-CN"))
        self.assertIn("设置已保存", translate("Settings were saved, but nginx could not apply them.", "zh-CN"))
        self.assertIn("s3.secret_key", translate("s3.access_key, s3.secret_key, s3.bucket, s3.provider, and s3.region are all required.", "zh-CN"))
        self.assertEqual(translate("Could not reach the mail server: raw traceback", "zh-CN"), "Could not reach the mail server: raw traceback")


    def test_git_editor_errors_preserve_scope_path_and_tokens(self):
        self.assertIn("权限范围", translate("That token was rejected. Check its scopes and expiration.", "zh-CN"))
        self.assertIn("应用目录范围", translate("Path escapes the app directory.", "zh-CN"))
        self.assertIn("无法打开或修改", translate("Dot files and folders cannot be opened or changed in the editor.", "zh-CN"))
        self.assertIn("SHA", translate("Invalid commit sha.", "zh-CN"))
        self.assertEqual(translate("non-fast-forward: origin/main", "zh-CN"), "non-fast-forward: origin/main")


    def test_startup_and_cloning_preserve_commands_and_refresh(self):
        self.assertEqual(translate("Preparing Pilot", "zh-CN"), "正在准备 Pilot")
        self.assertIn("每五秒", translate("The page is being prepared. This page checks again every five seconds.", "zh-CN"))
        self.assertIn("cd admin/frontend/editor && npm install && npm run build",
                      translate("Editor not built. Run: cd admin/frontend/editor && npm install && npm run build", "zh-CN"))
        self.assertEqual(translate("Destination bench already exists.", "zh-CN"), "目标 Bench 已存在。")
        # The SDK matches this text verbatim as a feature-availability signal.
        self.assertEqual(translate("This server is not connected to Frappe Cloud.", "zh-CN"),
                         "This server is not connected to Frappe Cloud.")


    def test_explicit_static_api_messages_have_catalog_entries(self):
        backend = Path(__file__).resolve().parents[3] / "admin" / "backend"
        for path in backend.rglob("*.py"):
            for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
                if (isinstance(node, ast.Call) and isinstance(node.func, ast.Name)
                        and node.func.id == "localized_error_response" and len(node.args) >= 2
                        and isinstance(node.args[1], ast.Constant)
                        and isinstance(node.args[1].value, str)):
                    self.assertIn(node.args[1].value, _ZH_CN, f"{path}:{node.lineno}")


if __name__ == "__main__":
    unittest.main()
