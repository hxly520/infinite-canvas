import i18n from "@/i18n";
import { modelOptionName, resolveModelRequestConfig, type AiConfig } from "@/stores/use-config-store";
import type { ReferenceImage } from "@/types/image";
import type { ReferenceAudio, ReferenceVideo } from "@/types/media";

export const SEEDANCE_REFERENCE_LIMITS = {
    images: 9,
    videos: 3,
    audios: 3,
    imageMaxBytes: 30 * 1024 * 1024,
    videoMaxBytes: 200 * 1024 * 1024,
    audioMaxBytes: 15 * 1024 * 1024,
};
export const SEEDANCE_VIDEO_MIME_TYPES = ["video/mp4", "video/quicktime"];

export const seedanceResolutionOptions = [
    { value: "480p", label: "480p" },
    { value: "720p", label: "720p" },
    { value: "1080p", label: "1080p" },
] as const;

export const seedanceRatioOptions = [{ value: "16:9" }, { value: "9:16" }, { value: "1:1" }, { value: "4:3" }, { value: "3:4" }, { value: "21:9" }, { value: "adaptive" }] as const;

export const seedanceDurationOptions = [-1, 4, 5, 6, 8, 10, 12, 15] as const;
export const minimaxH3ResolutionOptions = [{ value: "2k", label: "2K" }] as const;
export const minimaxH3RatioOptions = ["16:9", "9:16", "1:1", "21:9", "3:4", "4:3"] as const;
export const minimaxH3DurationOptions = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
export const MINIMAX_H3_REFERENCE_LIMITS = {
    images: 5,
    videos: 0,
    audios: 3,
    imageMaxBytes: 25 * 1024 * 1024,
    videoMaxBytes: 0,
    audioMaxBytes: 15 * 1024 * 1024,
    totalAudioDurationMs: 15000,
} as const;
export type VideoReferenceMode = "auto" | "frames";

const seedancePixels = {
    "480p": {
        "16:9": "864x496",
        "4:3": "752x560",
        "1:1": "640x640",
        "3:4": "560x752",
        "9:16": "496x864",
        "21:9": "992x432",
    },
    "720p": {
        "16:9": "1280x720",
        "4:3": "1112x834",
        "1:1": "960x960",
        "3:4": "834x1112",
        "9:16": "720x1280",
        "21:9": "1470x630",
    },
    "1080p": {
        "16:9": "1920x1080",
        "4:3": "1664x1248",
        "1:1": "1440x1440",
        "3:4": "1248x1664",
        "9:16": "1080x1920",
        "21:9": "2206x946",
    },
} as const;

export function isSeedanceVideoConfig(config: AiConfig | Pick<AiConfig, "model" | "videoModel" | "apiFormat" | "baseUrl">) {
    const requestConfig = "channels" in config ? resolveModelRequestConfig(config, config.model || config.videoModel) : config;
    return requestConfig.apiFormat === "ark" || isSeedanceVideoModel(modelOptionName(requestConfig.model || requestConfig.videoModel)) || isArkPlanBaseUrl(requestConfig.baseUrl);
}

export function isSeedanceVideoModel(model: string) {
    const value = model.toLowerCase();
    return value.includes("seedance") || value.includes("doubao-seedance");
}

export function isOfficialSeedanceVideoConfig(config: AiConfig, value: string) {
    const requestConfig = resolveModelRequestConfig(config, value);
    return requestConfig.apiFormat === "openai" && isSeedanceVideoModel(modelOptionName(value));
}

export function isOfficialGrokVideoModel(model: string) {
    const value = modelOptionName(model).toLowerCase();
    return value.includes("grok") && (value.includes("video") || value.includes("vedio"));
}

export function isOfficialVideoModelConfig(config: AiConfig, value: string) {
    const requestConfig = resolveModelRequestConfig(config, value);
    return requestConfig.apiFormat === "openai" && (isSeedanceVideoModel(modelOptionName(value)) || isOfficialGrokVideoModel(value));
}

export function isMinimaxH3VideoModel(model: string) {
    const value = modelOptionName(model).toLowerCase();
    return value.includes("minimax-h3") || value.includes("minimax_h3") || value === "h3-2k";
}

export function normalizeMinimaxH3Resolution(_value: string) {
    return "2k";
}

export function normalizeMinimaxH3Duration(value: string) {
    const seconds = Math.floor(Number(value) || 8);
    return Math.max(5, Math.min(15, seconds));
}

export function normalizeMinimaxH3Ratio(value: string) {
    return minimaxH3RatioOptions.includes(value as (typeof minimaxH3RatioOptions)[number]) ? value : "16:9";
}

export function minimaxH3VideoReferenceError(images: ReferenceImage[], videos: ReferenceVideo[], audios: ReferenceAudio[], referenceMode: VideoReferenceMode, _generateAudio = true) {
    if (videos.length) return "MiniMax H3 不支持参考视频";
    if (images.length > MINIMAX_H3_REFERENCE_LIMITS.images) return "MiniMax H3 最多支持 5 张参考图";
    if (audios.length > MINIMAX_H3_REFERENCE_LIMITS.audios) return "MiniMax H3 最多支持 3 段参考音频";
    const totalAudioDurationMs = audios.reduce((total, audio) => total + (audio.durationMs || 0), 0);
    if (totalAudioDurationMs > MINIMAX_H3_REFERENCE_LIMITS.totalAudioDurationMs) return "MiniMax H3 参考音频总时长不能超过 15 秒";
    if (referenceMode === "frames") {
        if (images.length !== 2) return "MiniMax H3 首尾帧模式需要正好 2 张参考图";
        if (audios.length) return "MiniMax H3 首尾帧模式不支持参考音频";
        return "";
    }
    if (audios.length && !images.length) return "MiniMax H3 参考音频需要至少 1 张参考图";
    return "";
}

export function isArkPlanBaseUrl(baseUrl: string) {
    return baseUrl.toLowerCase().includes("/api/plan/v3");
}

export function normalizeVideoReferenceMode(value: string | undefined): VideoReferenceMode {
    return value === "frames" ? "frames" : "auto";
}

export function supportsVideoFrameMode(model: string) {
    const value = modelOptionName(model).toLowerCase();
    return isSeedanceVideoModel(value) || value.includes("omni-fast");
}

export function isSeedanceFastModel(model: string) {
    return isSeedanceVideoModel(model) && model.toLowerCase().includes("fast");
}

export function seedanceFixedResolution(model: string) {
    const match = model.toLowerCase().match(/(?:^|[-_])(480p|720p|1080p|2160p|4k)(?:$|[-_])/);
    if (!match) return "";
    return match[1] === "2160p" ? "4k" : match[1];
}

export function isSeedancePerSecondModel(model: string) {
    return isSeedanceVideoModel(model) && Boolean(seedanceFixedResolution(model));
}

export function normalizeSeedanceResolution(value: string, model = "") {
    const normalized = normalizeResolutionToken(value);
    if (isSeedanceFastModel(model) && normalized === "1080p") return "720p";
    return seedanceResolutionOptions.some((item) => item.value === normalized) ? normalized : "720p";
}

export function normalizeResolutionToken(value: string) {
    if (value === "low") return "480p";
    if (value === "auto" || value === "high" || value === "medium") return "720p";
    const resolution = String(value || "").replace(/p$/i, "") || "720";
    return `${resolution}p`;
}

export function normalizeSeedanceDuration(value: string) {
    if (String(value).trim() === "-1") return -1;
    const seconds = Math.floor(Number(value) || 5);
    return Math.max(4, Math.min(15, seconds));
}

export function normalizeSeedanceRatio(value: string) {
    if (!value || value === "auto" || value === "adaptive") return "adaptive";
    if (seedanceRatioOptions.some((item) => item.value === value)) return value;
    const match = value.match(/^(\d+)x(\d+)$/);
    if (!match) return "adaptive";
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (!width || !height) return "adaptive";
    const ratio = width / height;
    const options = [
        ["16:9", 16 / 9],
        ["4:3", 4 / 3],
        ["1:1", 1],
        ["3:4", 3 / 4],
        ["9:16", 9 / 16],
        ["21:9", 21 / 9],
    ] as const;
    return options.reduce((best, item) => (Math.abs(item[1] - ratio) < Math.abs(best[1] - ratio) ? item : best), options[0])[0];
}

export function seedancePixelLabel(resolution: string, ratio: string) {
    const normalizedResolution = normalizeSeedanceResolution(resolution) as keyof typeof seedancePixels;
    const normalizedRatio = normalizeSeedanceRatio(ratio) as keyof (typeof seedancePixels)[typeof normalizedResolution] | "adaptive";
    if (normalizedRatio === "adaptive") return i18n.t("seedance.autoMatch");
    return seedancePixels[normalizedResolution][normalizedRatio] || "";
}

export function boolConfig(value: string | undefined, fallback: boolean) {
    if (value === "true") return true;
    if (value === "false") return false;
    return fallback;
}

export function seedanceReferenceLabel(kind: "image" | "video" | "audio", index: number) {
    return i18n.t(`seedance.references.${kind}`, { index: index + 1 });
}

export function buildSeedancePromptText(prompt: string, images: ReferenceImage[], videos: ReferenceVideo[], audios: ReferenceAudio[]) {
    const labels = [...images.map((_, index) => seedanceReferenceLabel("image", index)), ...videos.map((_, index) => seedanceReferenceLabel("video", index)), ...audios.map((_, index) => seedanceReferenceLabel("audio", index))];
    const text = prompt.trim();
    if (!labels.length) return text;
    return i18n.t("seedance.promptPrefix", { labels: labels.join(i18n.t("seedance.separator")), prompt: text });
}

export function seedanceVideoReferenceError(videos: ReferenceVideo[], model = "") {
    const standardModel = isSeedanceVideoModel(model) && !isSeedancePerSecondModel(model);
    let totalDurationMs = 0;
    for (let index = 0; index < videos.length; index += 1) {
        const video = videos[index];
        const label = seedanceReferenceLabel("video", index);
        if (!SEEDANCE_VIDEO_MIME_TYPES.includes(video.type)) return i18n.t("seedance.errors.format", { label });
        if (video.bytes && video.bytes > SEEDANCE_REFERENCE_LIMITS.videoMaxBytes) return i18n.t("seedance.errors.size", { label });
        if (video.durationMs) {
            const minimum = standardModel ? 4000 : 2000;
            if (video.durationMs < minimum || video.durationMs > 15000) return i18n.t("seedance.errors.duration", { label });
            totalDurationMs += video.durationMs;
        }
        if (video.width && video.height) {
            if (video.width < 300 || video.width > 6000 || video.height < 300 || video.height > 6000) return i18n.t("seedance.errors.dimensions", { label });
            const ratio = video.width / video.height;
            if (ratio < 0.4 || ratio > 2.5) return i18n.t("seedance.errors.ratio", { label });
            const pixels = video.width * video.height;
            if (pixels < 640 * 640 || pixels > 3326 * 2494) return i18n.t("seedance.errors.pixels", { label });
        }
    }
    if (totalDurationMs > 15000) return i18n.t("seedance.errors.totalDuration");
    return "";
}

export function seedanceVideoReferenceHint() {
    return i18n.t("seedance.referenceHint");
}
