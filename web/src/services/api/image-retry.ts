export type ImageRetryResult<TImage> = {
    retryable?: boolean;
    deliveryImage?: TImage;
};

export function canRetryImageResult<TImage>(result: ImageRetryResult<TImage>) {
    return Boolean(result.deliveryImage) || result.retryable !== false;
}

/** Runs the exact branch used by the UI retry control. Delivery retries reuse the
 * accepted image; generation retries are only allowed for retryable failures. */
export async function retryImageResult<TImage, TResult>(
    result: ImageRetryResult<TImage>,
    actions: {
        retryDelivery: (image: TImage) => Promise<TResult>;
        retryGeneration: () => Promise<TResult>;
    },
): Promise<TResult | undefined> {
    if (result.deliveryImage) return actions.retryDelivery(result.deliveryImage);
    if (result.retryable === false) return undefined;
    return actions.retryGeneration();
}
