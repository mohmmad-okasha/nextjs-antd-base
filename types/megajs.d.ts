declare module 'megajs' {
  export class Storage {
    constructor(options: { email: string; password: string });
    ready: Promise<Storage>;
    root: any;
  }
  export class File {
    static fromURL(url: string): File;
    loadAttributes(): Promise<void>;
    downloadBuffer(): Promise<Buffer | Uint8Array>;
    link(): Promise<string>;
  }
}
