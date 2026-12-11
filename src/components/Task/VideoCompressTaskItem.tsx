import * as React from "react";
import {Select, Tag, Text} from "@fluentui/react-components";
import {useTranslation} from "react-i18next";
import {useDispatch, useSelector} from "react-redux";
import {sendIpcMessage} from "../../bin/IPC";
import {useMainEventListener} from "../../bin/Hooks";
import {RootState} from "../../store";
import {removeCurrentVideoCompressTaskItem, updateCurrentVideoCompressTaskItem} from "../../store/VideoCompressStore";
import {compressionRateToCrf} from "../../../shared/videoCompress";
import {getAvailableResolutions, IResolutionOption, resolveResolutionValue} from "../VT/const";
import BaseTaskItem from "./BaseTaskItem";
import YExtendTemplate from "../YExtendTemplate";

export interface VideoCompressTaskItemProps {
    data: IMediaInfo;
}

const VideoCompressTaskItem: React.FC<VideoCompressTaskItemProps> = ({data}: VideoCompressTaskItemProps): React.JSX.Element => {
    const {t} = useTranslation();
    const dispatch = useDispatch();
    const latestData: IMediaInfo = useSelector((state: RootState): IMediaInfo =>
        state.videoCompress.currentVideoCompressTask.find(
            (item: IMediaInfo): boolean => item.id === data.id
        ) || data
    );
    const isProcessing: boolean = latestData.status === 'processing' || latestData.status === 'paused';
    const compressionRate: number = latestData.compressionRate ?? 50;
    const crf: number = compressionRateToCrf(compressionRate);

    const handleTaskUpdate = (changes: Partial<IMediaInfo>): void => {
        dispatch(updateCurrentVideoCompressTaskItem({id: data.id, changes}));
    };

    const originWidth: number = latestData.videoParams?.originWidth ?? 0;
    const originHeight: number = latestData.videoParams?.originHeight ?? 0;
    const availableResolutions: IResolutionOption[] = React.useMemo(
        (): IResolutionOption[] => getAvailableResolutions(originWidth, originHeight),
        [originWidth, originHeight]
    );
    const currentResolutionValue: string = React.useMemo((): string =>
        resolveResolutionValue(
            availableResolutions,
            latestData.videoParams?.width,
            latestData.videoParams?.height,
            originWidth,
            originHeight
        ), [availableResolutions, latestData.videoParams?.width, latestData.videoParams?.height, originWidth, originHeight]);

    useMainEventListener<{ id: string; progress: number }>(
        'main:on:media-transform-progress',
        (event): void => {
            if (event.id !== data.id) return;

            dispatch(updateCurrentVideoCompressTaskItem({
                id: data.id,
                changes: {progress: event.progress}
            }));
        }
    );

    useMainEventListener<{ id: string }>('main:on:task-end', (event): void => {
        if (event.id !== data.id) return;

        dispatch(removeCurrentVideoCompressTaskItem(data.id));
    });

    useMainEventListener<{ id: string; success: boolean }>('main:on:task-paused', (event): void => {
        if (event.id !== data.id || !event.success) return;

        dispatch(updateCurrentVideoCompressTaskItem({id: data.id, changes: {status: 'paused'}}));
    });

    useMainEventListener<{ id: string; success: boolean }>('main:on:task-resumed', (event): void => {
        if (event.id !== data.id || !event.success) return;

        dispatch(updateCurrentVideoCompressTaskItem({id: data.id, changes: {status: 'processing'}}));
    });

    const headerTags: React.JSX.Element = <>
        <YExtendTemplate show={latestData.isH264}>
            <Tag selected size="extra-small">h264</Tag>
        </YExtendTemplate>
        <YExtendTemplate show={latestData.isH265}>
            <Tag selected size="extra-small">h265</Tag>
        </YExtendTemplate>
    </>;

    const infoBlock: React.JSX.Element = <div>
        <Text size={400} className="task-item-media-info-text task-item-media-info-sub-item" truncate>
            {t('mediaFile.format')}：{latestData.format}
        </Text>
        <Text size={400} className="task-item-media-info-text task-item-media-info-sub-item" truncate>
            {t('mediaFile.resolution')}：{latestData.videoParams.originWidth}*{latestData.videoParams.originHeight}
        </Text>
        <Text size={400} className="task-item-media-info-text task-item-media-info-sub-item" truncate>
            {t('videoCompress.rateValue', {rate: compressionRate, crf})}
        </Text>
    </div>;

    // 压缩项只保留每任务分辨率：编码器统一在底部工具栏设置，
    // 输出格式/音轨属于“视频格式转换”的范畴，不在压缩里暴露
    const extraOptions: React.JSX.Element = <div className={'task-item-extra-options app_flex_box'}>
        <div className={'task-item-extra-options-item'}>
            <span>{t('mediaFile.resolution')}：</span>
            <Select
                aria-label={t('mediaFile.resolution')}
                value={currentResolutionValue}
                disabled={isProcessing}
                onChange={(_, data): void => {
                    const selectedResolution: IResolutionOption | undefined = availableResolutions.find(
                        (res: IResolutionOption): boolean => res.value === data.value
                    );

                    if (!selectedResolution) return;

                    handleTaskUpdate({
                        videoParams: {
                            ...latestData.videoParams,
                            width: selectedResolution.value === 'original' ? originWidth : selectedResolution.width,
                            height: selectedResolution.value === 'original' ? originHeight : selectedResolution.height
                        }
                    });
                }}
            >
                {
                    availableResolutions.map((res: IResolutionOption): React.JSX.Element =>
                        <option key={res.value} value={res.value} label={t(res.label)}/>
                    )
                }
            </Select>
        </div>
    </div>;

    return <BaseTaskItem
        data={latestData}
        isProcessing={isProcessing}
        onPlay={(): void => sendIpcMessage('main:on:player', latestData.fullPath)}
        onRemove={(): void => {
            dispatch(removeCurrentVideoCompressTaskItem(data.id));
        }}
        onStart={(): void => {
            dispatch(updateCurrentVideoCompressTaskItem({
                id: data.id,
                changes: {status: 'processing', progress: latestData.progress ?? 0}
            }));
            sendIpcMessage('main:on:task-create:video-compress', {
                ...latestData,
                status: 'processing',
                progress: latestData.progress ?? 0
            });
        }}
        onPause={(): void => sendIpcMessage('main:on:task-pause', data.id)}
        onResume={(): void => sendIpcMessage('main:on:task-resume', data.id)}
        headerTags={headerTags}
        infoBlock={infoBlock}
        extraOptions={extraOptions}
        startLabel={t('mediaFile.options.startProcessing')}
        inProgressLabel={t('mediaFile.options.inProgress')}
        pauseLabel={t('mediaFile.options.pause')}
        resumeLabel={t('mediaFile.options.resume')}
    />;
};

export default VideoCompressTaskItem;
