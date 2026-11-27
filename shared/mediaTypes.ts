export type MediaKind = 'video' | 'audio';

export interface ICodecOption {
    value: string;
    label: string;
}

export interface IFormatType {
    name: string;
    type: string;
    label: string;
    libs?: string;
    supportedCodecs?: string[];
    supportedAudioCodecs?: string[];
}

export interface IMediaTypeCatalog {
    videoFormats: IFormatType[];
    audioFormats: IFormatType[];
    videoCodecs: ICodecOption[];
    audioCodecs: ICodecOption[];
}
