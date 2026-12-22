declare module 'jsbarcode/bin/barcodes/CODE128/CODE128_AUTO.js' {
  export default class CODE128Auto {
    constructor(data: string, options?: Record<string, unknown>);
    encode(): { text: string; data: string };
  }
}
