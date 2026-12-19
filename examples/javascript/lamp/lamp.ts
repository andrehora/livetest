export class Lamp {
  on: boolean;

  constructor() {
    this.on = false;
  }

  turnOn(): void {
    this.on = true;
  }
}
