import type {FfprobeStream} from 'fluent-ffmpeg';

export type TMediaStreamKind = 'video' | 'audio' | 'subtitle' | 'data' | 'attachment' | 'unknown';

const languageAliases: Record<string, string> = {
    ara: 'ar',
    chi: 'zh',
    zho: 'zh',
    cmn: 'zh',
    dan: 'da',
    deu: 'de',
    ger: 'de',
    dut: 'nl',
    nld: 'nl',
    eng: 'en',
    fin: 'fi',
    fra: 'fr',
    fre: 'fr',
    heb: 'he',
    hin: 'hi',
    ita: 'it',
    jpn: 'ja',
    kor: 'ko',
    nor: 'no',
    pol: 'pl',
    por: 'pt',
    rus: 'ru',
    spa: 'es',
    swe: 'sv',
    tha: 'th',
    tur: 'tr',
    ukr: 'uk',
    vie: 'vi'
};

export const isPresent = (value: unknown): boolean =>
    value !== undefined && value !== null && String(value).trim() !== '';

export const toText = (value: unknown): string | null =>
    isPresent(value) ? String(value).trim() : null;

export const getStreamKind = (stream: FfprobeStream): TMediaStreamKind => {
    switch (stream.codec_type) {
        case 'video':
        case 'audio':
        case 'subtitle':
        case 'data':
        case 'attachment':
            return stream.codec_type;
        default:
            return 'unknown';
    }
};

export const getStreamOrdinals = (streams: readonly FfprobeStream[]): number[] => {
    const counters: Record<TMediaStreamKind, number> = {
        video: 0,
        audio: 0,
        subtitle: 0,
        data: 0,
        attachment: 0,
        unknown: 0
    };

    return streams.map((stream): number => {
        const kind: TMediaStreamKind = getStreamKind(stream);

        counters[kind] += 1;
        return counters[kind];
    });
};

export const getStreamTag = (stream: FfprobeStream, key: string): string | null => {
    const tags = stream.tags as Record<string, unknown> | undefined;

    return tags ? toText(tags[key]) : null;
};

export const formatNumber = (value: unknown, fractionDigits: number = 0): string | null => {
    if (!isPresent(value)) return null;

    const parsed: number = Number(value);

    return Number.isFinite(parsed) ? parsed.toFixed(fractionDigits).replace(/\.0+$/, '') : toText(value);
};

export const formatBitRate = (value: unknown): string | null => {
    if (!isPresent(value)) return null;

    const bits: number = Number(value);

    if (!Number.isFinite(bits) || bits <= 0) return toText(value);

    if (bits >= 1_000_000)
        return `${(bits / 1_000_000).toFixed(bits >= 10_000_000 ? 0 : 1)} Mbps`;

    if (bits >= 1_000)
        return `${Math.round(bits / 1_000)} kbps`;

    return `${Math.round(bits)} bps`;
};

export const formatFrameRate = (value: unknown): string | null => {
    if (!isPresent(value)) return null;

    const text: string = String(value).trim();
    const [numeratorText, denominatorText]: string[] = text.split('/');
    const numerator: number = Number(numeratorText);
    const denominator: number = denominatorText === undefined ? 1 : Number(denominatorText);
    const rate: number = denominator ? numerator / denominator : Number.NaN;

    if (!Number.isFinite(rate) || rate <= 0) return text;
    if (rate >= 100) return String(Math.round(rate));

    return rate.toFixed(2).replace(/\.?0+$/, '');
};

export const formatSampleRate = (value: unknown): string | null => {
    if (!isPresent(value)) return null;

    const hz: number = Number(value);

    return Number.isFinite(hz) && hz > 0 ? `${Math.round(hz).toLocaleString()} Hz` : toText(value);
};

export const formatDurationValue = (value: unknown): string | null => {
    if (!isPresent(value)) return null;

    const seconds: number = Number(value);

    if (!Number.isFinite(seconds) || seconds < 0) return toText(value);

    const totalSeconds: number = Math.floor(seconds);
    const hours: number = Math.floor(totalSeconds / 3600);
    const minutes: number = Math.floor(totalSeconds % 3600 / 60);
    const secs: number = totalSeconds % 60;
    const pad = (num: number): string => num.toString().padStart(2, '0');

    return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
};

export const formatRotation = (value: unknown): string | null => {
    if (!isPresent(value)) return null;

    const degrees: number = Number(value);

    return Number.isFinite(degrees) ? `${degrees}°` : toText(value);
};

export const formatLanguage = (value: unknown, locale: string): string | null => {
    const raw: string | null = toText(value);

    if (!raw || raw.toLowerCase() === 'und') return null;

    const normalized: string = languageAliases[raw.toLowerCase()] ?? raw.replace('_', '-');
    const intlLocale: string = locale === 'jp' ? 'ja' : locale;

    try {
        return new Intl.DisplayNames([intlLocale], {type: 'language'}).of(normalized) ?? normalized;
    } catch {
        return normalized;
    }
};

export const getStreamSummary = (stream: FfprobeStream): string | null => {
    const kind: TMediaStreamKind = getStreamKind(stream);
    const codec: string | null = toText(stream.codec_name);

    if (kind === 'video') {
        const size: string | null = isPresent(stream.width) && isPresent(stream.height)
            ? `${stream.width}x${stream.height}`
            : null;

        return [codec, size].filter(isPresent).join(' · ') || null;
    }

    if (kind === 'audio') {
        return [
            codec,
            formatSampleRate(stream.sample_rate),
            toText(stream.channel_layout) ?? formatNumber(stream.channels)
        ].filter(isPresent).join(' · ') || null;
    }

    return codec;
};
