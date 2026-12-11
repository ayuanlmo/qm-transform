import * as React from "react";
import {Accordion, AccordionHeader, AccordionItem, AccordionPanel, Text} from "@fluentui/react-components";
import type {FfprobeData, FfprobeStream, FfprobeStreamDisposition} from "fluent-ffmpeg";
import {useTranslation} from "react-i18next";
import DetailRow from "./DetailRow";
import {
    formatBitRate,
    formatDurationValue,
    formatFrameRate,
    formatLanguage,
    formatNumber,
    formatRotation,
    formatSampleRate,
    getStreamKind,
    getStreamOrdinals,
    getStreamSummary,
    getStreamTag,
    isPresent,
    TMediaStreamKind,
    toText
} from "./format";

export interface IMediaStreamInfoProps {
    mediaInfo: FfprobeData;
}

const streamNameKeys: Record<TMediaStreamKind, string> = {
    video: 'videoStream',
    audio: 'audioStream',
    subtitle: 'subtitleStream',
    data: 'dataStream',
    attachment: 'attachmentStream',
    unknown: 'unknownStream'
};

const MediaStreamInfo: React.FC<IMediaStreamInfoProps> = ({mediaInfo}: IMediaStreamInfoProps): React.JSX.Element => {
    const {t, i18n} = useTranslation();
    const streams: readonly FfprobeStream[] = Array.isArray(mediaInfo.streams) ? mediaInfo.streams : [];
    const ordinals = getStreamOrdinals(streams);

    const getStreamName = (stream: FfprobeStream, ordinal: number): string => {
        const kind: TMediaStreamKind = getStreamKind(stream);
        const typeLabel: string = t(`mediaDetails.${streamNameKeys[kind]}`, {ordinal});
        const title: string | null = getStreamTag(stream, 'title');
        const language: string | null = formatLanguage(getStreamTag(stream, 'language'), i18n.language);
        const parts: string[] = [];

        if (title) parts.push(title);
        parts.push(typeLabel);
        if (language) parts.push(language);

        return parts.join(' · ');
    };

    return (
        <div>
            <Text as={'p'} weight={'semibold'}>
                {t('mediaDetails.streamInfo')}
            </Text>
            <Accordion collapsible>
                {streams.map((stream: FfprobeStream, position: number): React.JSX.Element => {
                    const kind: TMediaStreamKind = getStreamKind(stream);
                    const ordinal: number = ordinals[position];
                    const summary: string | null = getStreamSummary(stream);
                    const streamTitle: string | null = getStreamTag(stream, 'title');
                    const language: string | null = formatLanguage(getStreamTag(stream, 'language'), i18n.language);
                    const disposition: FfprobeStreamDisposition | void = stream.disposition;
                    const dispositionNames: (string | null)[] = [
                        disposition?.default ? t('mediaDetails.defaultTrack') : null,
                        disposition?.forced ? t('mediaDetails.forced') : null
                    ].filter(isPresent);
                    const commonRows: [string, React.ReactNode][] = [
                        [t('mediaDetails.streamId'), `#${stream.index}`],
                        [t('mediaDetails.trackTitle'), streamTitle],
                        [t('mediaDetails.language'), language],
                        [t('mediaDetails.codec'), toText(stream.codec_name)],
                        [t('mediaDetails.codecLongName'), toText(stream.codec_long_name)],
                        [t('mediaDetails.profile'), toText(stream.profile)],
                        [t('mediaDetails.codecTag'), toText(stream.codec_tag_string) ?? toText(stream.codec_tag)],
                        [t('mediaDetails.timeBase'), toText(stream.time_base) ?? toText(stream.codec_time_base)],
                        [t('mediaDetails.duration'), formatDurationValue(stream.duration)],
                        [t('mediaDetails.bitRate'), formatBitRate(stream.bit_rate)],
                        [t('mediaDetails.maxBitRate'), formatBitRate(stream.max_bit_rate)],
                        [t('mediaDetails.startTime'), formatDurationValue(stream.start_time)],
                        [t('mediaDetails.disposition'), dispositionNames.join(', ')]
                    ];
                    const videoRows: [string, React.ReactNode][] = kind === 'video' ? [
                        [t('mediaDetails.resolution'), isPresent(stream.width) && isPresent(stream.height)
                            ? `${stream.width} x ${stream.height}`
                            : null],
                        [t('mediaDetails.aspectRatio'), toText(stream.display_aspect_ratio) ?? toText(stream.sample_aspect_ratio)],
                        [t('mediaDetails.pixelFormat'), toText(stream.pix_fmt)],
                        [t('mediaDetails.frameRate'), formatFrameRate(stream.r_frame_rate)],
                        [t('mediaDetails.averageFrameRate'), formatFrameRate(stream.avg_frame_rate)],
                        [t('mediaDetails.bFrames'), formatNumber(stream.has_b_frames)],
                        [t('mediaDetails.level'), toText(stream.level)],
                        [t('mediaDetails.bitsPerRawSample'), toText(stream.bits_per_raw_sample)],
                        [t('mediaDetails.colorRange'), toText(stream.color_range)],
                        [t('mediaDetails.colorSpace'), toText(stream.color_space)],
                        [t('mediaDetails.colorTransfer'), toText(stream.color_transfer)],
                        [t('mediaDetails.colorPrimaries'), toText(stream.color_primaries)],
                        [t('mediaDetails.chromaLocation'), toText(stream.chroma_location)],
                        [t('mediaDetails.fieldOrder'), toText(stream.field_order)],
                        [t('mediaDetails.rotation'), formatRotation(stream.rotation)],
                        [t('mediaDetails.frameCount'), toText(stream.nb_frames)]
                    ] : [];
                    const audioRows: [string, React.ReactNode][] = kind === 'audio' ? [
                        [t('mediaDetails.sampleFormat'), toText(stream.sample_fmt)],
                        [t('mediaDetails.sampleRate'), formatSampleRate(stream.sample_rate)],
                        [t('mediaDetails.channels'), formatNumber(stream.channels)],
                        [t('mediaDetails.channelLayout'), toText(stream.channel_layout)],
                        [t('mediaDetails.bitsPerSample'), formatNumber(stream.bits_per_sample)],
                        [t('mediaDetails.bitsPerRawSample'), toText(stream.bits_per_raw_sample)]
                    ] : [];
                    const subtitleRows: [string, React.ReactNode][] = kind === 'subtitle' ? [
                        [t('mediaDetails.resolution'), isPresent(stream.width) && isPresent(stream.height)
                            ? `${stream.width} x ${stream.height}`
                            : null]
                    ] : [];
                    const rows: [string, React.ReactNode][] = [...commonRows, ...videoRows, ...audioRows, ...subtitleRows];

                    return (
                        <AccordionItem
                            key={String(stream.index)}
                            value={String(stream.index)}
                            data-testid={`media-stream-${stream.index}`}
                        >
                            <AccordionHeader>
                                <div style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '.125rem',
                                    flex: 1,
                                    minWidth: 0
                                }}>
                                    <Text
                                        weight={'semibold'}
                                        style={{wordBreak: 'break-word'}}
                                    >
                                        {getStreamName(stream, ordinal)}
                                    </Text>
                                    <Text
                                        size={200}
                                        style={{wordBreak: 'break-word'}}
                                    >
                                        {
                                            [
                                                t('mediaDetails.streamIndex', {index: stream.index}), summary
                                            ].filter(isPresent).join(' · ')
                                        }
                                    </Text>
                                </div>
                            </AccordionHeader>
                            <AccordionPanel>
                                {
                                    rows.map(([label, value], index): React.JSX.Element =>
                                        <DetailRow key={`${label}-${index}`} label={label} value={value}/>
                                    )
                                }
                            </AccordionPanel>
                        </AccordionItem>
                    );
                })}
            </Accordion>
            {streams.length === 0 && <Text>{t('noData')}</Text>}
        </div>
    );
};

export default MediaStreamInfo;
