export interface Autostart {
  mechanism: string;
  isInstalled(): boolean;

  install(): Promise<void>;

  removeLegacySearchTask(): boolean;
}
