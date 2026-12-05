import unittest
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

BASE = "http://127.0.0.1:8000"

class DonfedrepSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        options = webdriver.ChromeOptions()
        options.add_argument("--headless=new")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        options.add_argument("--window-size=1440,1000")
        cls.driver = webdriver.Chrome(options=options)
        cls.wait = WebDriverWait(cls.driver, 10)

    @classmethod
    def tearDownClass(cls):
        cls.driver.quit()

    def test_public_profile_and_project_register(self):
        self.driver.get(BASE + "/")
        self.assertIn("DONFEDREP", self.driver.title)
        self.assertIn("Hon. Folajimi Oyekunle (DON)", self.driver.page_source)
        self.assertIn("Ibadan North Federal Constituency", self.driver.page_source)
        self.assertIsNotNone(self.driver.find_element(By.ID, "publicProjectRegister"))
        self.assertIsNotNone(self.driver.find_element(By.ID, "publicRequestForm"))

    def test_mobile_navigation_opens_and_closes(self):
        self.driver.set_window_size(390, 844)
        self.driver.get(BASE + "/")
        menu = self.driver.find_element(By.ID, "menuToggle")
        menu.click()
        self.assertEqual(menu.get_attribute("aria-expanded"), "true")
        self.driver.find_element(By.CSS_SELECTOR, '#mainNav a[href="#projects"]').click()
        self.assertEqual(menu.get_attribute("aria-expanded"), "false")

    def test_admin_workspace_renders(self):
        self.driver.set_window_size(1440, 1000)
        self.driver.get(BASE + "/admin.html")
        self.assertIn("DONFEDREP", self.driver.title)
        self.assertIn("Administration", self.driver.page_source)
        self.assertIsNotNone(self.driver.find_element(By.ID, "loginForm"))
        self.assertIsNotNone(self.driver.find_element(By.ID, "projectForm"))

if __name__ == "__main__":
    unittest.main(verbosity=2)
