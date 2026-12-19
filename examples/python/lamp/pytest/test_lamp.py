import pytest
from lamp import Lamp


# Each setup and teardown prints its name: run the tests and read the
# Output to see the order they run in
@pytest.fixture(scope="module")
def module_fixture():
    print("module setup")
    yield
    print("module teardown")


@pytest.fixture
def lamp(module_fixture):
    print("function setup")
    yield Lamp()
    print("function teardown")


def test_turns_on(lamp):
    print("test_turns_on")
    lamp.turn_on()
    assert lamp.on


def test_turns_on_twice(lamp):
    print("test_turns_on_twice")
    lamp.turn_on()
    lamp.turn_on()
    assert lamp.on
