import type { OutputChannel } from 'vscode';

export class ImgDiffOutput {
  constructor(
    private readonly output: OutputChannel,
    private readonly module?: string
  ) {}

  createOutputModule(module: string) {
    return new ImgDiffOutput(this.output, `${this.module ? `${this.module}:` : ''}${module}`);
  }

  appendLine(line: string) {
    this.output.appendLine(`${this.module ? `${this.module}: ` : ''}${line}`);
  }

  dispose() {
    this.output.dispose();
  }
}
