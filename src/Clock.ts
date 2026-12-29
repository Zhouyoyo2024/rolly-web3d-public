export class Clock {
  remainder = 0;
  dropped = 0;
  slow = 0;
  consume(delta: number) {
    if (delta > 0.1) {
      this.dropped += delta - 0.1;
      this.slow++;
    }
    this.remainder += Math.min(0.1, Math.max(0, delta)) * 60;
    const n = Math.floor(this.remainder + 1e-9);
    this.remainder -= n;
    return n;
  }
}
