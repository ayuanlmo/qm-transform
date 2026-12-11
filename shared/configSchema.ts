import {z} from 'zod';

export const ThemeTypeSchema = z.enum(['auto', 'dark', 'light']);

export const NavigationAppearanceSchema = z.enum(['collapse', 'default']);

export const GPUVendorsSchema = z.enum(['AMD', 'Intel', 'NVIDIA', 'Apple', 'unknown']);

export const CodecTypeSchema = z.enum(['CPU', 'GPU']);

export const ZoomFactorSchema = z.enum(['75', '100', '125']);

export const FileNameSpaceSchema = z.enum(['custom', 'origin']);

export const LogLevelSchema = z.enum(['error', 'warn', 'info', 'verbose', 'debug', 'silly']);

export const ThemeSchema = z.object({
    lang: z.string().min(1),
    appearance: ThemeTypeSchema,
    navigationAppearance: NavigationAppearanceSchema,
    zoomFactor: ZoomFactorSchema
}).strict();

export const OutputSchema = z.object({
    outputPath: z.string(),
    parallelTasks: z.number().int().min(1).max(64),
    codecType: CodecTypeSchema,
    codecMethod: z.string(),
    fileNameSpase: FileNameSpaceSchema,
    customNameRule: z.string()
}).strict();

export const PlayerSchema = z.object({
    playerType: z.string(),
    playerPath: z.string()
}).strict();

export const OtherSchema = z.object({
    logLevel: LogLevelSchema
}).strict();

export const RendererConfigSchema = z.object({
    theme: ThemeSchema,
    output: OutputSchema,
    player: PlayerSchema,
    other: OtherSchema
}).strict();

export const DefaultSettingConfigSchema = RendererConfigSchema.extend({
    schemaVersion: z.number().int().positive()
}).strict();

export type IRendererConfig = z.infer<typeof RendererConfigSchema>;

const assertDefaultConfigType: z.ZodType<IDefaultSettingConfig> = DefaultSettingConfigSchema;

void assertDefaultConfigType;
