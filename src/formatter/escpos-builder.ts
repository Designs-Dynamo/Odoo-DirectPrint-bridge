export class EscPosBuilder {
  private buffer: Buffer = Buffer.alloc(0);

  private append(data: Buffer | number[] | Uint8Array) {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    this.buffer = Buffer.concat([this.buffer, buf]);
    return this;
  }

  init() {
    return this.append([0x1B, 0x40]);
  }

  feed(lines = 1) {
    for (let i = 0; i < lines; i++) {
      this.append([0x0A]);
    }
    return this;
  }

  align(alignment: 'left' | 'center' | 'right') {
    const n = alignment === 'center' ? 1 : alignment === 'right' ? 2 : 0;
    return this.append([0x1B, 0x61, n]);
  }

  bold(enable = true) {
    return this.append([0x1B, 0x45, enable ? 1 : 0]);
  }

  underline(enable = true) {
    return this.append([0x1B, 0x2D, enable ? 1 : 0]);
  }

  size(width: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8, height: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8) {
    const w = (width - 1) << 4;
    const h = height - 1;
    return this.append([0x1D, 0x21, w | h]);
  }

  text(str: string, encoding: 'utf8' | 'cp437' = 'cp437') {
    if (encoding === 'cp437') {
      return this.append(this.encodeCP437(str));
    }
    return this.append(Buffer.from(str, 'utf8'));
  }

  textln(str: string, encoding: 'utf8' | 'cp437' = 'cp437') {
    this.text(str, encoding);
    return this.feed(1);
  }

  line(width = 80) {
    const count = width === 58 ? 32 : 48;
    return this.textln('-'.repeat(count));
  }

  doubleLine(width = 80) {
    const count = width === 58 ? 32 : 48;
    return this.textln('='.repeat(count));
  }

  cut() {
    return this.append([0x1D, 0x56, 0x41, 0x03]); // GS V A 3 (partial cut)
  }

  drawer(pin: 2 | 5 = 2) {
    const p = pin === 5 ? 1 : 0;
    return this.append([0x1B, 0x70, p, 0x19, 0x96]); // ESC p m t1 t2
  }

  barcode(data: string, type: 'CODE39' | 'CODE128' = 'CODE128', height = 50) {
    this.append([0x1D, 0x68, height]);
    this.append([0x1D, 0x66, 0x01]); // Font B for HRI
    
    const buf = Buffer.from(data, 'ascii');
    if (type === 'CODE39') {
      this.append([0x1D, 0x6B, 69, buf.length]);
      this.append(buf);
    } else {
      const subsetB = Buffer.from('{B' + data, 'ascii');
      this.append([0x1D, 0x6B, 73, subsetB.length]);
      this.append(subsetB);
    }
    return this;
  }

  qr(data: string, size = 6, errorCorrection: 'L' | 'M' | 'Q' | 'H' = 'M') {
    const ecMap = { L: 48, M: 49, Q: 50, H: 51 };
    const buf = Buffer.from(data, 'utf8');
    const storeLength = buf.length + 3;
    const pL = storeLength & 0xFF;
    const pH = (storeLength >> 8) & 0xFF;

    this.append([0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]);
    this.append([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, size]);
    this.append([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, ecMap[errorCorrection]]);
    this.append([0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30]);
    this.append(buf);
    this.append([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30]);
    return this;
  }

  rasterImage(width: number, height: number, data: Buffer) {
    const xL = (Math.ceil(width / 8)) & 0xFF;
    const xH = ((Math.ceil(width / 8)) >> 8) & 0xFF;
    const yL = height & 0xFF;
    const yH = (height >> 8) & 0xFF;

    this.append([0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH]);
    this.append(data);
    return this;
  }

  build(): Buffer {
    return this.buffer;
  }

  private encodeCP437(str: string): Buffer {
    const cp437Map: { [key: string]: number } = {
      'ü': 0x81, 'é': 0x82, 'â': 0x83, 'ä': 0x84, 'à': 0x85, 'å': 0x86, 'ç': 0x87, 'ê': 0x88, 'ë': 0x89, 'è': 0x8A, 'ï': 0x8B, 'î': 0x8C, 'ì': 0x8D, 'Ä': 0x8E, 'Å': 0x8F,
      'É': 0x90, 'æ': 0x91, 'Æ': 0x92, 'ô': 0x93, 'ö': 0x94, 'ò': 0x95, 'û': 0x96, 'ù': 0x97, 'ÿ': 0x98, 'Ö': 0x99, 'Ü': 0x9A, '¢': 0x9B, '£': 0x9C, '¥': 0x9D, '₧': 0x9E, 'ƒ': 0x9F,
      'á': 0xA0, 'í': 0xA1, 'ó': 0xA2, 'ú': 0xA3, 'ñ': 0xA4, 'Ñ': 0xA5, 'ª': 0xA6, 'º': 0xA7, '¿': 0xA8, '⌐': 0xA9, '¬': 0xAA, '½': 0xAB, '¼': 0xAC, '¡': 0xAD, '«': 0xAE, '»': 0xAF,
      '€': 0xD5,
    };

    const bytes: number[] = [];
    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      const code = char.charCodeAt(0);
      if (code < 128) {
        bytes.push(code);
      } else if (cp437Map[char] !== undefined) {
        bytes.push(cp437Map[char]);
      } else {
        bytes.push(0x3F); // '?'
      }
    }
    return Buffer.from(bytes);
  }
}
