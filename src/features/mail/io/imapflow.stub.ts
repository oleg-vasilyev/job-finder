import { vi } from "vitest";


interface MailboxLock {
  release: () => void;
}

// A stand-in for the IMAP client, which we did not write. One set of spies
// behind every client the subject constructs, so a spec can see what a retry
// did without tracking two objects: `clients` counts how many were made.
export class ImapFlowStub {
  public optionsGiven: unknown[] = [];
  public clients = 0;

  public connectSpy = vi.fn<() => Promise<void>>();
  public getMailboxLockSpy = vi.fn<(name: string) => Promise<MailboxLock>>();
  public releaseSpy = vi.fn<() => void>();
  public searchSpy = vi.fn<(query: unknown) => Promise<number[] | false>>();
  public fetchOneSpy = vi.fn<(uid: number, query: unknown) => Promise<unknown>>();
  public logoutSpy = vi.fn<() => Promise<void>>();
  public closeSpy = vi.fn<() => void>();
  public onSpy = vi.fn<(event: string, handler: (error: Error) => void) => void>();

  public usable = true;

  public readonly module: { ImapFlow: new (options: unknown) => unknown };

  public constructor() {
    this.reset();

    const stub = this;
    this.module = {
      ImapFlow: class {
        public constructor(options: unknown) {
          stub.optionsGiven.push(options);
          stub.clients++;
        }

        public get usable(): boolean {
          return stub.usable;
        }

        public on(event: string, handler: (error: Error) => void): void {
          stub.onSpy(event, handler);
        }

        public connect(): Promise<void> {
          return stub.connectSpy();
        }

        public getMailboxLock(name: string): Promise<MailboxLock> {
          return stub.getMailboxLockSpy(name);
        }

        public search(query: unknown): Promise<number[] | false> {
          return stub.searchSpy(query);
        }

        public fetchOne(uid: number, query: unknown): Promise<unknown> {
          return stub.fetchOneSpy(uid, query);
        }

        public logout(): Promise<void> {
          return stub.logoutSpy();
        }

        public close(): void {
          stub.closeSpy();
        }
      },
    };
  }

  public reset(): void {
    this.optionsGiven = [];
    this.clients = 0;
    this.usable = true;
    this.connectSpy.mockResolvedValue(undefined);
    this.getMailboxLockSpy.mockResolvedValue({ release: () => this.releaseSpy() });
    this.searchSpy.mockResolvedValue([]);
    this.fetchOneSpy.mockResolvedValue(null);
    this.logoutSpy.mockResolvedValue(undefined);
  }

  public errorHandler(): ((error: Error) => void) | undefined {
    return this.onSpy.mock.calls.find(([event]) => event === "error")?.[1];
  }
}
