import unittest

from admin.backend.i18n import select_locale, translate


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


if __name__ == "__main__":
    unittest.main()
