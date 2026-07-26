/**
 * Minimal object pool. Every obstacle, coin and particle in the game comes
 * from one of these — nothing is allocated during a run, so there are no GC
 * pauses to stutter the scroll.
 */
export class Pool<T> {
  private free: T[] = [];
  private readonly factory: () => T;

  constructor(factory: () => T, prewarm = 0) {
    this.factory = factory;
    for (let i = 0; i < prewarm; i++) this.free.push(factory());
  }

  acquire(): T {
    return this.free.pop() ?? this.factory();
  }

  release(item: T) {
    this.free.push(item);
  }

  get size() {
    return this.free.length;
  }
}
