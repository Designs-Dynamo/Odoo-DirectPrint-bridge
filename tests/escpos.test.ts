import { EscPosBuilder } from '../src/formatter/escpos-builder';

describe('EscPosBuilder', () => {
  it('should initialize correctly with ESC @ (1B 40)', () => {
    const builder = new EscPosBuilder();
    const result = builder.init().build();
    expect(result).toEqual(Buffer.from([0x1b, 0x40]));
  });

  it('should align center with ESC a 1 (1B 61 01)', () => {
    const builder = new EscPosBuilder();
    const result = builder.align('center').build();
    expect(result).toEqual(Buffer.from([0x1b, 0x61, 0x01]));
  });

  it('should bold with ESC E 1 (1B 45 01)', () => {
    const builder = new EscPosBuilder();
    const result = builder.bold(true).build();
    expect(result).toEqual(Buffer.from([0x1b, 0x45, 0x01]));
  });

  it('should cut with GS V A 3 (1D 56 41 03)', () => {
    const builder = new EscPosBuilder();
    const result = builder.cut().build();
    expect(result).toEqual(Buffer.from([0x1d, 0x56, 0x41, 0x03]));
  });

  it('should compile basic ASCII text correctly', () => {
    const builder = new EscPosBuilder();
    const result = builder.text('Hello').build();
    expect(result).toEqual(Buffer.from('Hello', 'ascii'));
  });
});
