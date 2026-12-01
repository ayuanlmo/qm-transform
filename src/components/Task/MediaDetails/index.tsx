import * as React from "react";
import {useState} from "react";
import {
    Button,
    type DialogOpenChangeData,
    type DialogOpenChangeEvent,
    DrawerBody,
    DrawerHeader,
    DrawerHeaderTitle,
    OverlayDrawer,
    Text,
    Tooltip
} from "@fluentui/react-components";
import {Dismiss24Regular, Info16Regular} from "@fluentui/react-icons";
import {useTranslation} from "react-i18next";
import {formatDuration, formatFileSize} from "../../../utils";
import DetailRow from "./DetailRow";
import MediaStreamInfo from "./MediaStreamInfo";
import {formatBitRate, toText} from "./format";

export interface IMediaDetailsProps {
    data: IMediaInfo;
}

const knownFormatTags = ['title', 'artist', 'album', 'encoder'] as const;

const MediaDetails: React.FC<IMediaDetailsProps> = ({data}: IMediaDetailsProps): React.JSX.Element => {
    const {t} = useTranslation();
    const {
        baseName,
        fullPath,
        isVideo,
        isAudio,
        mediaInfo
    } = data;
    const [isOpen, setIsOpen] = useState(false);
    const format = mediaInfo?.format ?? {};
    const formatTags = (format?.tags ?? {}) as Record<string, unknown>;
    const otherFormatTags: string = Object.entries(formatTags)
        .filter(([key]: [string, unknown]): boolean => !knownFormatTags.includes(key as typeof knownFormatTags[number]))
        .sort(([left]: [string, unknown], [right]: [string, unknown]): number => left.localeCompare(right))
        .map(([key, value]: [string, unknown]): string => `${key}: ${String(value)}`)
        .join('\n');

    return (
        <>
            <Tooltip content={t('mediaDetails.title')} relationship={'label'}>
                <Button
                    appearance={'transparent'}
                    size={'small'}
                    icon={<Info16Regular/>}
                    aria-label={t('mediaDetails.title')}
                    onClick={(): void => setIsOpen(true)}
                />
            </Tooltip>
            <OverlayDrawer
                separator
                open={isOpen}
                position={'end'}
                onOpenChange={(_event: DialogOpenChangeEvent, data: DialogOpenChangeData): void => setIsOpen(data.open)}
            >
                <DrawerHeader>
                    <DrawerHeaderTitle
                        action={
                            <Button
                                appearance="subtle"
                                aria-label={t('close')}
                                icon={<Dismiss24Regular/>}
                                onClick={(): void => setIsOpen(false)}
                            />
                        }
                    >
                        {t('mediaDetails.title')}
                    </DrawerHeaderTitle>
                </DrawerHeader>
                <DrawerBody style={{
                    overflowY: 'auto',
                    scrollbarGutter: 'stable'
                }}>
                    <Text as={'p'} weight={'semibold'}>{t('mediaDetails.fileInfo')}</Text>
                    <DetailRow label={t('mediaDetails.fileName')} value={baseName}/>
                    <DetailRow label={t('mediaDetails.filePath')} value={
                                                                       <Text
                                                                          style={{wordBreak: 'break-all'}}>{fullPath}</Text>
                                                                  }/>
                    <DetailRow label={t('mediaDetails.fileType')} value={
                                                                      isVideo ? t('mediaFile.video') : isAudio ? t('mediaFile.audio') : t('mediaDetails.unknown')
                                                                  }/>
                    <DetailRow label={t('mediaDetails.container')} value={toText(format.format_name)}/>
                    <DetailRow label={t('mediaDetails.containerLongName')} value={toText(format.format_long_name)}/>
                    <DetailRow label={t('mediaDetails.duration')} value={
                                                                      isPresentNumber(format.duration) ? formatDuration(Number(format.duration)) : null
                                                                  }/>
                    <DetailRow label={t('mediaDetails.size')} value={
                                                                  isPresentNumber(format.size) ? formatFileSize(Number(format.size)) : null
                                                              }/>
                    <DetailRow label={t('mediaDetails.bitRate')} value={formatBitRate(format.bit_rate)}/>
                    <DetailRow label={t('mediaDetails.startTime')} value={
                                                                       isPresentNumber(format.start_time) ? formatDuration(Number(format.start_time)) : null
                                                                   }/>
                    <DetailRow label={t('mediaDetails.trackTitle')} value={toText(formatTags.title)}/>
                    <DetailRow label={t('mediaDetails.artist')} value={toText(formatTags.artist)}/>
                    <DetailRow label={t('mediaDetails.album')} value={toText(formatTags.album)}/>
                    <DetailRow label={t('mediaDetails.encoder')} value={toText(formatTags.encoder)}/>
                    <DetailRow label={t('mediaDetails.tags')} value={otherFormatTags}/>

                    <MediaStreamInfo mediaInfo={mediaInfo}/>
                </DrawerBody>
            </OverlayDrawer>
        </>
    );
};

const isPresentNumber = (value: unknown): boolean => {
    const parsed: number = Number(value);

    return value !== undefined && value !== null && Number.isFinite(parsed);
};

export default MediaDetails;
