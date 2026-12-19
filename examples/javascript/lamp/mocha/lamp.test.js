const { expect } = require("chai");
const { Lamp } = require("./lamp");

describe("Lamp", () => {
  let lamp;

  // Each setup and teardown prints its name: run the tests and read the
  // Output to see the order they run in
  before(() => {
    console.log("before");
  });

  after(() => {
    console.log("after");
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
    expect(lamp.on).to.equal(true);
  });

  it("turns on twice", () => {
    console.log("turns on twice");
    lamp.turnOn();
    lamp.turnOn();
    expect(lamp.on).to.equal(true);
  });
});
