import { vi } from "vitest";


type PackageModule = typeof import("#application/package.ts");

const NOTHING = 0;

export class PackageStub {
  public makePackageSpy = vi.fn<PackageModule["makePackage"]>();
  public makePackagesSpy = vi.fn<PackageModule["makePackages"]>();
  public presentForApprovalSpy = vi.fn<PackageModule["presentForApproval"]>();

  public readonly module: PackageModule;

  public constructor() {
    this.makePackageSpy.mockResolvedValue("out/packages/7-acme");
    this.makePackagesSpy.mockResolvedValue({ made: NOTHING, failed: NOTHING });
    this.presentForApprovalSpy.mockResolvedValue(undefined);

    this.module = {
      makePackage: (job) => this.makePackageSpy(job),
      makePackages: () => this.makePackagesSpy(),
      presentForApproval: (job) => this.presentForApprovalSpy(job),
    };
  }
}
