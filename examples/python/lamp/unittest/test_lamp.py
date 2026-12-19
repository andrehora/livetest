import unittest
from lamp import Lamp


class LampTest(unittest.TestCase):
    # Each setup and teardown prints its name: run the tests and read the
    # Output to see the order they run in
    @classmethod
    def setUpClass(cls):
        print("setUpClass")

    @classmethod
    def tearDownClass(cls):
        print("tearDownClass")

    def setUp(self):
        print("setUp")
        self.lamp = Lamp()

    def tearDown(self):
        print("tearDown")

    def test_turns_on(self):
        print("test_turns_on")
        self.lamp.turn_on()
        self.assertTrue(self.lamp.on)

    def test_turns_on_twice(self):
        print("test_turns_on_twice")
        self.lamp.turn_on()
        self.lamp.turn_on()
        self.assertTrue(self.lamp.on)


if __name__ == "__main__":
    unittest.main()
