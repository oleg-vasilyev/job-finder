import { vi } from "vitest";


type ProfileFileModule = typeof import("#shared/config/profile-file.ts");


export class ProfileFileStub {
  public requireProfileTextSpy = vi.fn<ProfileFileModule["requireProfileText"]>();
  public readProfileDataSpy = vi.fn<ProfileFileModule["readProfileData"]>();

  public readonly module: ProfileFileModule;

  public constructor() {
    this.requireProfileTextSpy.mockReturnValue("");
    this.readProfileDataSpy.mockReturnValue({});

    this.module = {
      requireProfileText: () => this.requireProfileTextSpy(),
      readProfileData: () => this.readProfileDataSpy(),
    };
  }
}
