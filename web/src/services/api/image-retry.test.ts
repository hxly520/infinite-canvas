import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";

Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null, setItem() {}, removeItem() {}, clear() {}, key: () => null, get length() { return 0; } } satisfies Storage,
});

const [{ defaultConfig }, { AcceptedImageResponseError, isImageRequestRetryable, requestGeneration }, { retryImageResult }] = await Promise.all([
    import("@/stores/use-config-store"),
    import("./image"),
    import("./image-retry"),
]);

const config = {
    ...defaultConfig,
    baseUrl: "https://api.example/v1",
    apiKey: "mock-key",
    apiFormat: "openai" as const,
    channels: [{ id: "mock", name: "mock", baseUrl: "https://api.example/v1", apiKey: "mock-key", apiFormat: "openai" as const, models: [{ name: "mock-image", capability: "image" as const }] }],
    model: "mock::mock-image",
    imageModel: "mock::mock-image",
    models: ["mock::mock-image"],
    count: "1",
};

test("an accepted but unparseable image response disables retry without another generation call", async () => {
    const originalPost = axios.post;
    const originalFetch = globalThis.fetch;
    let generationCalls = 0;
    let fetchCalls = 0;
    axios.post = (async () => {
        generationCalls += 1;
        return { data: { data: [{ url: "https://video.52token.org/v1/image-content/SIGNED" }] } };
    }) as typeof axios.post;
    globalThis.fetch = (async () => {
        fetchCalls += 1;
        throw new Error("the blocked media URL must not be fetched");
    }) as typeof fetch;

    try {
        const error = await requestGeneration(config, "mock prompt").then(() => undefined, (reason: unknown) => reason);
        assert.ok(error instanceof AcceptedImageResponseError);
        assert.equal(error.accepted, true);
        assert.equal(isImageRequestRetryable(error), false);

        // This callback is the same dispatcher used by the UI retry action.
        const retryClick = () => retryImageResult(
            { retryable: isImageRequestRetryable(error) },
            {
                retryDelivery: async () => { throw new Error("no retained image to retry"); },
                retryGeneration: () => requestGeneration(config, "should not be submitted"),
            },
        );
        assert.equal(await retryClick(), undefined);
        assert.equal(generationCalls, 1, "the click must not submit a second image generation request");
        assert.equal(fetchCalls, 0, "the rejected media URL must not be fetched");
    } finally {
        axios.post = originalPost;
        globalThis.fetch = originalFetch;
    }
});

test("a normal HTTP failure remains retryable and retries through the generation action", async () => {
    const originalPost = axios.post;
    let generationCalls = 0;
    axios.post = (async () => {
        generationCalls += 1;
        if (generationCalls === 1) {
            throw Object.assign(new Error("HTTP 502"), { isAxiosError: true, response: { status: 502, data: {} } });
        }
        return { data: { data: [{ url: "https://images.example/result.png" }] } };
    }) as typeof axios.post;

    try {
        const error = await requestGeneration(config, "mock prompt").then(() => undefined, (reason: unknown) => reason);
        assert.ok(error instanceof Error);
        assert.equal(error instanceof AcceptedImageResponseError, false);
        assert.equal(isImageRequestRetryable(error), true);

        const retryClick = () => retryImageResult(
            { retryable: isImageRequestRetryable(error) },
            {
                retryDelivery: async () => { throw new Error("no retained image after HTTP failure"); },
                retryGeneration: () => requestGeneration(config, "retry after transient HTTP failure"),
            },
        );
        assert.equal((await retryClick())?.[0]?.dataUrl, "https://images.example/result.png");
        assert.equal(generationCalls, 2, "the normal transient HTTP failure keeps the existing retry behavior");
    } finally {
        axios.post = originalPost;
    }
});

test("a delivery-only retry reuses its retained result instead of regenerating", async () => {
    let generationCalls = 0;
    let deliveryCalls = 0;
    const deliveryImage = { id: "retained", dataUrl: "data:image/png;base64,AA" };
    const result = await retryImageResult(
        { retryable: true, deliveryImage },
        {
            retryDelivery: async (image) => { deliveryCalls += 1; return image; },
            retryGeneration: async () => { generationCalls += 1; return { id: "new", dataUrl: "" }; },
        },
    );
    assert.equal(result, deliveryImage);
    assert.equal(deliveryCalls, 1);
    assert.equal(generationCalls, 0);
});
