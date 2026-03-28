/**
 * Adds a random delay between min and max milliseconds.
 * Useful for "jittering" background requests to avoid spike-DDoS behavior
 * against upstream APIs/MCPs.
 */
export const sleepJitter = (min = 1000, max = 3000): Promise<void> => {
    const ms = Math.floor(Math.random() * (max - min + 1) + min);
    return new Promise(resolve => setTimeout(resolve, ms));
};
