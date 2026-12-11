import * as React from "react";
import {Checkbox, Tag, Text} from "@fluentui/react-components";
import {useTranslation} from "react-i18next";
import {useDispatch, useSelector} from "react-redux";
import {sendIpcMessage} from "../../bin/IPC";
import {useMainEventListener} from "../../bin/Hooks";
import {RootState} from "../../store";
import {
    removeCurrentAudioExtractionTaskItem,
    setAudioExtractionLossless,
    updateCurrentAudioExtractionTaskItem
} from "../../store/AudioExtractionStore";
import {extractSourceMediaParams, getFormatChangePatch, ISourceMediaParams} from "../../const/mediaOptions";
import {AUDIO_CODEC_ALIAS, getEffectiveAudioCodec, resolveCodecFormat} from "../../../bin/MediaTypes";
import {formatBitRate, formatSampleRate} from "./MediaDetails/format";
import BaseTaskItem from "./BaseTaskItem";
import TaskFormats from "./TaskFormats";
import YExtendTemplate from "../YExtendTemplate";

export interface AudioExtractionTaskItemProps {
    data: IMediaInfo;
}

const sourceAudioCodec = (media: IMediaInfo): string =>
    media.mediaInfo?.streams?.find((stream): boolean => stream.codec_type === 'audio')?.codec_name ?? '';

const normalizeCodecName = (codec?: string): string => (codec ? AUDIO_CODEC_ALIAS[codec] ?? codec : '').toLowerCase();

const AudioExtractionTaskItem: React.FC<AudioExtractionTaskItemProps> = ({data}: AudioExtractionTaskItemProps): React.JSX.Element => {
    const {t} = useTranslation();
    const dispatch = useDispatch();
    const latestData: IMediaInfo = useSelector((state: RootState): IMediaInfo =>
        state.audioExtraction.currentAudioExtractionTask.find(
            (item: IMediaInfo): boolean => item.id === data.id
        ) || data
    );
    const isProcessing: boolean = latestData.status === 'processing' || latestData.status === 'paused';
    const sourceParams: ISourceMediaParams = React.useMemo(
        (): ISourceMediaParams => extractSourceMediaParams(latestData),
        [latestData]
    );
    const sourceCodec: string = sourceAudioCodec(latestData);
    const losslessAvailable: boolean = !!resolveCodecFormat('audio', sourceCodec);

    // 实际会流拷贝（无损勾选，或目标编码与源编码一致被后端自动无损）
    const willCopy: boolean = latestData.lossless === true ||
        normalizeCodecName(getEffectiveAudioCodec(latestData.optFormat, 'audio', latestData.audioParams?.codec)) ===
        normalizeCodecName(sourceCodec);

    const handleTaskUpdate = (changes: Partial<IMediaInfo>): void => {
        dispatch(updateCurrentAudioExtractionTaskItem({id: data.id, changes}));
    };

    useMainEventListener<{ id: string; progress: number }>(
        'main:on:media-transform-progress',
        (event): void => {
            if (event.id !== data.id) return;

            dispatch(updateCurrentAudioExtractionTaskItem({
                id: data.id,
                changes: {progress: event.progress}
            }));
        }
    );

    useMainEventListener<{ id: string }>('main:on:task-end', (event): void => {
        if (event.id !== data.id) return;

        dispatch(removeCurrentAudioExtractionTaskItem(data.id));
    });

    useMainEventListener<{ id: string; success: boolean }>('main:on:task-paused', (event): void => {
        if (event.id !== data.id || !event.success) return;

        dispatch(updateCurrentAudioExtractionTaskItem({id: data.id, changes: {status: 'paused'}}));
    });

    useMainEventListener<{ id: string; success: boolean }>('main:on:task-resumed', (event): void => {
        if (event.id !== data.id || !event.success) return;

        dispatch(updateCurrentAudioExtractionTaskItem({id: data.id, changes: {status: 'processing'}}));
    });

    const headerTags: React.JSX.Element = <YExtendTemplate show={willCopy}>
        <Tag selected size="extra-small">{t('audioExtraction.lossless')}</Tag>
    </YExtendTemplate>;

    const infoBlock: React.JSX.Element = <div>
        <Text size={400} className="task-item-media-info-text task-item-media-info-sub-item" truncate>
            {t('mediaFile.format')}：{latestData.format}
        </Text>
        <Text size={400} className="task-item-media-info-text task-item-media-info-sub-item" truncate>
            {t('mediaFile.bitRate')}：{formatBitRate(sourceParams.audioBitrate) ?? '-'}
        </Text>
        <Text size={400} className="task-item-media-info-text task-item-media-info-sub-item" truncate>
            {t('mediaFile.samplingRate')}：{formatSampleRate(sourceParams.sampleRate) ?? '-'}
        </Text>
    </div>;

    const extraOptions: React.JSX.Element = <div className={'task-item-extra-options app_flex_box'}>
        <div className={'task-item-extra-options-item'}>
            <span>{t('mediaFile.outPutFormat')}：</span>
            <TaskFormats
                type={'audio'}
                value={latestData.optFormat}
                disabled={isProcessing || latestData.lossless === true}
                onChange={(format): void => {
                    // 编码器一并归一化写回，容器变了旧 codec 可能不被接受
                    handleTaskUpdate(getFormatChangePatch(format.name, 'audio', latestData));
                }}
            />
        </div>
        <div className={'task-item-extra-options-item'}>
            <Checkbox
                label={t('audioExtraction.lossless')}
                checked={latestData.lossless === true}
                disabled={isProcessing || !losslessAvailable}
                title={losslessAvailable ? t('audioExtraction.losslessHint') : undefined}
                onChange={(_, {checked}): void => {
                    dispatch(setAudioExtractionLossless({id: data.id, lossless: !!checked}));
                }}
            />
        </div>
    </div>;

    return <BaseTaskItem
        data={latestData}
        isProcessing={isProcessing}
        onPlay={(): void => sendIpcMessage('main:on:player', latestData.fullPath)}
        onRemove={(): void => {
            dispatch(removeCurrentAudioExtractionTaskItem(data.id));
        }}
        onStart={(): void => {
            dispatch(updateCurrentAudioExtractionTaskItem({
                id: data.id,
                changes: {status: 'processing', progress: latestData.progress ?? 0}
            }));
            sendIpcMessage('main:on:task-create:audio-extract', {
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

export default AudioExtractionTaskItem;
