import type {ICodecOption, IFormatType, IMediaTypeCatalog} from "../../shared/mediaTypes";
import ipcRenderer from "../bin/IPC";

export type {IFormatType} from "../../shared/mediaTypes";

export let videoFormatType: IFormatType[] = [];
export let audioFormatType: IFormatType[] = [];
export let videoCodecOptions: ICodecOption[] = [];
export let audioCodecOptions: ICodecOption[] = [];

/** 格式元数据由主进程注册表提供，渲染进程不在代码里维护第二份声明。 */
export const initializeMediaFormats = async (): Promise<void> => {
    const catalog: IMediaTypeCatalog = await ipcRenderer.invoke('window:get-media-types') as IMediaTypeCatalog;

    videoFormatType = catalog.videoFormats;
    audioFormatType = catalog.audioFormats;
    videoCodecOptions = catalog.videoCodecs;
    audioCodecOptions = catalog.audioCodecs;
};
