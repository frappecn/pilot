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


if __name__ == "__main__":
    unittest.main()
