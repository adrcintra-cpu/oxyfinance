declare module 'pluggy-connect-sdk' {
  export class PluggyConnect {
    constructor(opts: { connectToken: string; includeSandbox?: boolean; onSuccess?: (d: any) => void; onError?: (e: any) => void; onClose?: () => void });
    init(): Promise<void> | void;
  }
}
