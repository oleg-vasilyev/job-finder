import { vi } from "vitest";


type ProfileFileModule = typeof import("#shared/config/profile-file.ts");


export class ProfileFileStub {
  public requireProfileTextSpy = vi.fn<ProfileFileModule["requireProfileText"]>();
  public requireProfileDataSpy = vi.fn<ProfileFileModule["requireProfileData"]>();
  public readProfileDataSpy = vi.fn<ProfileFileModule["readProfileData"]>();

  public readonly module: ProfileFileModule;

  public constructor() {
    this.requireProfileTextSpy.mockReturnValue("");
    this.requireProfileDataSpy.mockReturnValue({});
    this.readProfileDataSpy.mockReturnValue({});

    this.module = {
      requireProfileText: () => this.requireProfileTextSpy(),
      requireProfileData: () => this.requireProfileDataSpy(),
      readProfileData: () => this.readProfileDataSpy(),
    };
  }
}
