import { Lamp } from "./lamp";

describe("Lamp", () => {
  let lamp: Lamp;

  // Each setup and teardown prints its name: run the tests and read the
  // Output to see the order they run in
  beforeAll(() => {
    console.log("beforeAll");
  });

  afterAll(() => {
    console.log("afterAll");
  });

  beforeEach(() => {
    console.log("beforeEach");
    lamp = new Lamp();
  });

  afterEach(() => {
    console.log("afterEach");
  });

  it("turns on", () => {
    console.log("turns on");
    lamp.turnOn();
    expect(lamp.on).toBe(true);
  });

  it("turns on twice", () => {
    console.log("turns on twice");
    lamp.turnOn();
    lamp.turnOn();
    expect(lamp.on).toBe(true);
  });
});
