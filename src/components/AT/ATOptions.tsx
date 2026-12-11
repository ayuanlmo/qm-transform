import Dialog from "../FluentTemplates/Dialog";
import React, {
    ForwardedRef,
    forwardRef,
    ForwardRefExoticComponent,
    Fragment,
    useImperativeHandle,
    useState
} from "react";
import {Button, Divider, Label, Select, Text} from "@fluentui/react-components";
import {useTranslation} from "react-i18next";
import TaskFormats from "../Task/TaskFormats";
import {
    extractSourceMediaParams,
    getAvailableAudioBitrateOptions,
    getAvailableChannelOptions,
    getAvailableSampleRateOptions,
    IAudioEncoderLimits,
    IMediaOption,
    ORIGINAL_OPTION_VALUE,
    resolveEffectiveCodec,
    resolveOptionValue
} from "../../const/mediaOptions";
import {audioCodecOptions, audioFormatType, IFormatType} from "../../const/formatType";

export interface IATOptionsProps {
    mediaInfo: IMediaInfo;
    onUpdate?: (changes: Partial<IMediaInfo>) => void;
}

export interface IATOptionsRef {
    open: () => void;
}

const ATOptions: ForwardRefExoticComponent<IATOptionsProps & React.RefAttributes<IATOptionsRef>> = forwardRef<IATOptionsRef, IATOptionsProps>((props: IATOptionsProps, ref: ForwardedRef<IATOptionsRef>) => {
    const {mediaInfo, onUpdate} = props;
    const {t} = useTranslation();
    const [visible, setVisible] = useState(false);
    const [monoDialogOpen, setMonoDialogOpen] = useState(false);

    // 当前封装格式信息，用于限制可用的音频编码器
    const currentFormat = React.useMemo(
        (): IFormatType | undefined => audioFormatType.find((item): boolean => item.name === mediaInfo.optFormat),
        [mediaInfo.optFormat]
    );

    // 根据格式过滤可用的编码器
    const filteredCodecOptions = React.useMemo(() => {
        if (!currentFormat || !currentFormat.supportedCodecs)
            return audioCodecOptions;

        return audioCodecOptions.filter((opt): boolean => currentFormat.supportedCodecs?.includes(opt.value) ?? false);
    }, [currentFormat]);

    // 当前编码器值，与后端 resolveAudioEncoding 同步：容器不接受存储值时显示容器实际会用的默认编码器
    const currentCodecValue: string | undefined = React.useMemo((): string | undefined => {
        const allowedValues: string[] = filteredCodecOptions.map((opt): string => opt.value);

        return resolveEffectiveCodec(mediaInfo.optFormat, 'audio', mediaInfo.audioParams.codec, allowedValues);
    }, [filteredCodecOptions, mediaInfo.optFormat, mediaInfo.audioParams.codec]);

    const open = (): void => {
        setVisible(!visible);
    };

    const changeEvent = (data: Partial<IMediaInfo>): void => {
        onUpdate?.(data);
    };

    useImperativeHandle(ref, (): IATOptionsRef => ({
        open
    }));

    // 当前声道数
    const currentChannels: number = mediaInfo.audioParams?.channels ?? 2;

    // 源文件参数限制可选档位，并作为“原始”档回填的值
    const sourceParams = React.useMemo(
        (): ReturnType<typeof extractSourceMediaParams> => extractSourceMediaParams(mediaInfo),
        [mediaInfo]
    );

    // 编码器能力约束随当前编码器/采样率/声道联动（vorbis 的码率天花板依赖采样率）
    const audioEncoderLimits = React.useMemo(
        (): IAudioEncoderLimits => ({
            codec: currentCodecValue,
            sampleRate: mediaInfo.audioParams.sampleRate,
            channels: mediaInfo.audioParams.channels
        }),
        [currentCodecValue, mediaInfo.audioParams.sampleRate, mediaInfo.audioParams.channels]
    );

    const audioBitrateOptions: IMediaOption[] = React.useMemo(
        (): IMediaOption[] => getAvailableAudioBitrateOptions(sourceParams.audioBitrate, audioEncoderLimits),
        [sourceParams.audioBitrate, audioEncoderLimits]
    );
    const sampleRateOptions: IMediaOption[] = React.useMemo(
        (): IMediaOption[] => getAvailableSampleRateOptions(sourceParams.sampleRate, currentCodecValue),
        [sourceParams.sampleRate, currentCodecValue]
    );
    const channelOptions: IMediaOption[] = React.useMemo(
        (): IMediaOption[] => getAvailableChannelOptions(sourceParams.channels),
        [sourceParams.channels]
    );

    const currentBitrateValue: string = React.useMemo(
        (): string => resolveOptionValue(audioBitrateOptions, mediaInfo.audioParams.bitrate, sourceParams.audioBitrate),
        [audioBitrateOptions, mediaInfo.audioParams.bitrate, sourceParams.audioBitrate]
    );
    const currentSampleRateValue: string = React.useMemo(
        (): string => resolveOptionValue(sampleRateOptions, mediaInfo.audioParams.sampleRate, sourceParams.sampleRate),
        [sampleRateOptions, mediaInfo.audioParams.sampleRate, sourceParams.sampleRate]
    );
    const currentChannelValue: string = React.useMemo(
        (): string => resolveOptionValue(channelOptions, currentChannels, sourceParams.channels),
        [channelOptions, currentChannels, sourceParams.channels]
    );

    const handleChannelsChange = (channels: number): void => {
        // 只在从立体声切换到单声道时弹出确认框
        if (channels === 1 && currentChannels !== 1) {
            setMonoDialogOpen(true);
            return;
        }

        changeEvent({
            audioParams: {
                ...mediaInfo.audioParams,
                channels
            }
        });
    };

    return (
        <>
            <Dialog
                title={t('mediaFile.optionsLabel')}
                open={visible}
                onClose={open}
                surface={
                    <Fragment>
                        <Divider appearance="brand" alignContent="start">{t('audio')}</Divider>
                        <div className={'task-options'}>
                            <div className={'task-options-item'}>
                                <Label>{t('mediaFile.format')}</Label>
                                <TaskFormats
                                    type={'audio'}
                                    value={mediaInfo.optFormat}
                                    onChange={(format: IFormatType): void => {
                                        const newFormat: IFormatType | undefined = audioFormatType.find(
                                            (item: IFormatType): boolean => item.name === format.name
                                        );
                                        const supportedCodecs: string[] | undefined = newFormat?.supportedCodecs;
                                        const currentCodec: string | undefined = mediaInfo.audioParams?.codec;

                                        // 如果当前编码器不支持新格式，切换到第一个支持的编码器
                                        let nextCodec: string | undefined = currentCodec;

                                        if (supportedCodecs && supportedCodecs.length > 0) {
                                            if (!currentCodec || !supportedCodecs.includes(currentCodec)) {
                                                nextCodec = supportedCodecs[0];
                                            }
                                        }

                                        changeEvent({
                                            optFormat: format.name,
                                            audioParams: {
                                                ...mediaInfo.audioParams,
                                                codec: nextCodec
                                            }
                                        });
                                    }}
                                />
                            </div>
                            <div className={'task-options-item'}>
                                <Label>{t('mediaFile.audioCode')}</Label>
                                <Select
                                    value={currentCodecValue}
                                    onChange={(_, data): void => {
                                        changeEvent({
                                            audioParams: {
                                                ...mediaInfo.audioParams,
                                                codec: data.value
                                            }
                                        });
                                    }}
                                >
                                    {
                                        filteredCodecOptions.map((opt): React.JSX.Element =>
                                            <option key={opt.value} label={opt.label} value={opt.value}/>
                                        )
                                    }
                                </Select>
                            </div>
                            <div className={'task-options-item'}>
                                <Label>{t('mediaFile.bitRate')}</Label>
                                <Select
                                    value={currentBitrateValue}
                                    onChange={(_, data): void => {
                                        changeEvent({
                                            audioParams: {
                                                ...mediaInfo.audioParams,
                                                bitrate: data.value === ORIGINAL_OPTION_VALUE
                                                    ? sourceParams.audioBitrate
                                                    : data.value
                                            }
                                        });
                                    }}
                                >
                                    {
                                        audioBitrateOptions.map((i): React.JSX.Element =>
                                            <option label={t(i.label)} value={i.value} key={i.value}/>
                                        )
                                    }
                                </Select>
                            </div>
                            <div className={'task-options-item'}>
                                <Label>{t('mediaFile.samplingRate')}</Label>
                                <Select
                                    value={currentSampleRateValue}
                                    onChange={(_, data): void => {
                                        changeEvent({
                                            audioParams: {
                                                ...mediaInfo.audioParams,
                                                sampleRate: data.value === ORIGINAL_OPTION_VALUE
                                                    ? sourceParams.sampleRate
                                                    : Number(data.value)
                                            }
                                        });
                                    }}
                                >
                                    {
                                        sampleRateOptions.map((i): React.JSX.Element =>
                                            <option label={t(i.label)} value={i.value} key={i.value}/>
                                        )
                                    }
                                </Select>
                            </div>
                            <div className={'task-options-item'}>
                                <Label>{t('mediaFile.channels')}</Label>
                                <Select
                                    value={currentChannelValue}
                                    onChange={(_, data): void => {
                                        handleChannelsChange(data.value === ORIGINAL_OPTION_VALUE
                                            ? sourceParams.channels ?? currentChannels
                                            : Number(data.value));
                                    }}
                                >
                                    {
                                        channelOptions.map((i): React.JSX.Element =>
                                            <option label={t(i.label)} value={i.value} key={i.value}/>
                                        )
                                    }
                                </Select>
                            </div>
                        </div>
                        <Dialog
                            open={monoDialogOpen}
                            title={t('mediaFile.channelsMonoConfirmTitle')}
                            surface={
                                <Text>
                                    {t('mediaFile.channelsMonoConfirmMessage')}
                                </Text>
                            }
                            footer={
                                <Button
                                    appearance="primary"
                                    onClick={(): void => {
                                        changeEvent({
                                            audioParams: {
                                                ...mediaInfo.audioParams,
                                                channels: 1
                                            }
                                        });
                                        setMonoDialogOpen(false);
                                    }}
                                >
                                    {t('confirm')}
                                </Button>
                            }
                            footerCloseTriggerLabel={t('cancel')}
                            onClose={(): void => setMonoDialogOpen(false)}
                        />
                    </Fragment>
                }
            />
        </>
    );
});

ATOptions.displayName = 'ATOptions';

export default ATOptions;

