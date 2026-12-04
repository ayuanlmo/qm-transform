export interface IMsixManifestRenderOptions {
    outputPath?: string;
    templatePath?: string;
    version?: string;
    targetArch?: string;
}

export declare function toWindowsPackageVersion(version: string): string;

export declare function renderMsixManifest(options?: IMsixManifestRenderOptions): string;
