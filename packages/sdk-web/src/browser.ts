import { AariseAdsClient, type AariseSdkConfig, type MountSlotOptions } from "./client";

export * from "./client";
export * from "./errors";
export * from "./renderer";
export * from "./safe-url";

interface QueueCommand {
  action: "init" | "render" | "destroyAll";
  config?: AariseSdkConfig;
  slot?: MountSlotOptions;
}

declare global {
  interface Window {
    AariseAds?: QueueCommand[] | { push: (cmd: QueueCommand) => void };
  }
}

let singletonClient: AariseAdsClient | null = null;

function processCommand(cmd: QueueCommand): void {
  if (cmd.action === "init" && cmd.config) {
    if (!singletonClient || singletonClient.getState() === "destroyed") {
      singletonClient = new AariseAdsClient(cmd.config);
    }
  } else if (cmd.action === "render" && cmd.slot) {
    if ((!singletonClient || singletonClient.getState() === "destroyed") && cmd.config) {
      singletonClient = new AariseAdsClient(cmd.config);
    }
    singletonClient?.mountSlot(cmd.slot);
  } else if (cmd.action === "destroyAll") {
    singletonClient?.destroy();
    singletonClient = null;
  }
}

if (typeof window !== "undefined") {
  const existingQueue = Array.isArray(window.AariseAds) ? window.AariseAds : [];
  for (const cmd of existingQueue) {
    processCommand(cmd);
  }
  window.AariseAds = {
    push(cmd: QueueCommand) {
      processCommand(cmd);
    },
  };
}
