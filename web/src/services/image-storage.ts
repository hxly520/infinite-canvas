import localforage from "localforage";

import { nanoid } from "nanoid";
import i18n from "@/i18n";

export type UploadedImage = {
    url: string;
    storageKey: string;
    width: number;
    height: number;
    bytes: number;
    mimeType: string;
};

const store = localforage.createInstance({ name: "infinite-canvas", storeName: "image_files" });
const imageLogStore = localforage.createInstance({ name: "infinite-canvas", storeName: "image_generation_logs" });
const videoLogStore = localforage.createInstance({ name: "infinite-canvas", storeName: "video_generation_logs" });
const objectUrls = new Map<string, string>();

async function readImageBlob(input: string | Blob) {
    let blob: Blob;
    if (typeof input === "string") {
        let response: Response;
        try {
            response = await fetch(input, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(60000) });
        } catch {
            throw new Error(i18n.t("imageWorkbench.downloadNetworkFailed"));
        }
        if (!response.ok) throw new Error(i18n.t("imageWorkbench.downloadHttpFailed", { status: response.status }));
        blob = await response.blob();
    } else {
        blob = input;
    }
    if (!blob.size) throw new Error(i18n.t("imageWorkbench.invalidImageContent"));
    return blob;
}

async function readBlobMeta(blob: Blob) {
    const url = URL.createObjectURL(blob);
    try {
        return await new Promise<{ width: number; height: number; mimeType: string }>((resolve, reject) => {
            const image = new Image();
            const timer = setTimeout(() => finish(false), 30000);
            const finish = (success: boolean) => {
                clearTimeout(timer);
                image.onload = null;
                image.onerror = null;
                if (success && image.naturalWidth && image.naturalHeight) resolve({ width: image.naturalWidth, height: image.naturalHeight, mimeType: blob.type || "image/png" });
                else reject(new Error(i18n.t("imageWorkbench.invalidImageContent")));
            };
            image.onload = () => finish(true);
            image.onerror = () => finish(false);
            image.src = url;
        });
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** Finish downloading and decoding before claiming that a generated image is previewable. */
export async function prepareGeneratedImage(input: string) {
    const blob = await readImageBlob(input);
    const meta = await readBlobMeta(blob);
    return { dataUrl: input.startsWith("data:image/") ? input : await blobToDataUrl(blob), ...meta, bytes: blob.size };
}

export async function uploadImage(input: string | Blob): Promise<UploadedImage> {
    const blob = await readImageBlob(input);
    const meta = await readBlobMeta(blob);
    const storageKey = `image:${nanoid()}`;
    const url = URL.createObjectURL(blob);
    try {
        await store.setItem(storageKey, blob);
        objectUrls.set(storageKey, url);
        return { url, storageKey, width: meta.width, height: meta.height, bytes: blob.size, mimeType: blob.type || meta.mimeType };
    } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
    }
}

export async function resolveImageUrl(storageKey?: string, fallback = "") {
    if (!storageKey) return fallback;
    const cached = objectUrls.get(storageKey);
    if (cached) return cached;
    const blob = await store.getItem<Blob>(storageKey);
    if (!blob) return fallback;
    const url = URL.createObjectURL(blob);
    objectUrls.set(storageKey, url);
    return url;
}

export async function getImageBlob(storageKey: string) {
    return store.getItem<Blob>(storageKey);
}

export async function setImageBlob(storageKey: string, blob: Blob) {
    await store.setItem(storageKey, blob);
    const url = URL.createObjectURL(blob);
    objectUrls.set(storageKey, url);
    return url;
}

export async function imageToDataUrl(image: { url?: string; dataUrl?: string; storageKey?: string }) {
    const url = image.dataUrl || (await resolveImageUrl(image.storageKey, image.url || ""));
    if (!url || url.startsWith("data:")) return url;
    return blobToDataUrl(await (await fetch(url)).blob());
}

export async function deleteStoredImages(keys: Iterable<string>) {
    await Promise.all(
        Array.from(new Set(keys)).map(async (key) => {
            const url = objectUrls.get(key);
            if (url) URL.revokeObjectURL(url);
            objectUrls.delete(key);
            await store.removeItem(key);
        }),
    );
}

export async function cleanupUnusedImages(usedData: unknown) {
    const usedKeys = collectImageStorageKeys(usedData);
    await Promise.all([
        imageLogStore.iterate((value) => {
            collectImageStorageKeys(value, usedKeys);
        }),
        videoLogStore.iterate((value) => {
            collectImageStorageKeys(value, usedKeys);
        }),
    ]);
    const unused: string[] = [];
    await store.iterate((_value, key) => {
        if (!usedKeys.has(key)) unused.push(key);
    });
    await deleteStoredImages(unused);
}

export function collectImageStorageKeys(value: unknown, keys = new Set<string>()) {
    if (!value || typeof value !== "object") return keys;
    if ("storageKey" in value && typeof value.storageKey === "string" && value.storageKey.startsWith("image:")) keys.add(value.storageKey);
    Object.values(value).forEach((item) => (Array.isArray(item) ? item.forEach((child) => collectImageStorageKeys(child, keys)) : collectImageStorageKeys(item, keys)));
    return keys;
}

function blobToDataUrl(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error(i18n.t("common.imageReadFailed")));
        reader.readAsDataURL(blob);
    });
}
