import { workspace } from 'vscode';
import { isMode, Mode } from '../protocol';

interface ImgDiffUserConfig {
  defaultMode: string;
  threshold: number;
  antialiasing: boolean;
  diffColor: string;
}

type ImgDiffDefaultConfig = ImgDiffUserConfig & {
  defaultMode: Mode;
};

const CONFIG_ID = 'imgdiff';
const CONFIG_DEFAULTS: ImgDiffDefaultConfig = {
  defaultMode: Mode.SideBySide,
  threshold: 0,
  antialiasing: false,
  diffColor: '#ff3366'
};

const COLOR_HEX_REGEX = /^#[0-9a-f]{6}$/i;

export class ImgDiffConfig {
  get defaultMode(): Mode {
    const value = this.getConfigValue('defaultMode');

    return isMode(value) ? value : CONFIG_DEFAULTS.defaultMode;
  }

  get threshold() {
    const value = this.getConfigValue('threshold');

    return isFinite(value) ? Math.min(1, Math.max(0, value)) : CONFIG_DEFAULTS.threshold;
  }

  get antialiasing() {
    return this.getConfigValue('antialiasing') === true;
  }

  get diffColor() {
    const value = this.getConfigValue('diffColor');

    return COLOR_HEX_REGEX.test(value) ? value : CONFIG_DEFAULTS.diffColor;
  }

  private getConfigValue<T extends keyof ImgDiffUserConfig>(key: T): ImgDiffUserConfig[T] {
    return workspace.getConfiguration(CONFIG_ID).get<ImgDiffUserConfig[T]>(key, CONFIG_DEFAULTS[key]);
  }
}
