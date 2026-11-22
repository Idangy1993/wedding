import { getEnv } from "@/lib/env";

export type GreenApiClient = {
  getStateInstance: () => Promise<string>;
  sendMessage: (input: {
    chatId: string;
    message: string;
  }) => Promise<{ idMessage: string }>;
};

export function e164ToChatId(e164: string): string {
  const digits = e164.replace(/^\+/, "").replace(/\D/g, "");
  if (digits.length < 8) {
    throw new Error("Add a phone first.");
  }
  return `${digits}@c.us`;
}

export function instanceStateMessage(state: string): string {
  switch (state) {
    case "authorized":
      return "";
    case "notAuthorized":
      return "WhatsApp is not connected. Scan the Green API QR.";
    case "sleepMode":
      return "Turn the prepaid phone on. WhatsApp is asleep.";
    case "blocked":
    case "suspended":
    case "yellowCard":
      return "This WhatsApp number is in trouble. Check Green API.";
    case "starting":
      return "WhatsApp is starting. Wait a minute and retry.";
    default:
      return "WhatsApp is not connected. Scan the Green API QR.";
  }
}

export async function assertInstanceAuthorized(
  client: GreenApiClient,
): Promise<void> {
  const state = await client.getStateInstance();
  if (state !== "authorized") {
    throw new Error(instanceStateMessage(state));
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  return value as Record<string, unknown>;
}

function readIdMessage(body: unknown): string {
  const record = asRecord(body);
  const id = record?.idMessage;
  if (typeof id === "string" && id) {
    return id;
  }
  throw new Error("Green API did not return a message id.");
}

function readState(body: unknown): string {
  const record = asRecord(body);
  const state = record?.stateInstance;
  if (typeof state === "string" && state) {
    return state;
  }
  throw new Error("Green API did not return an instance state.");
}

function greenErrorMessage(body: unknown, status: number): string {
  const record = asRecord(body);
  const message = record?.message;
  if (typeof message === "string" && message) {
    return message;
  }
  return `Green API returned ${status}.`;
}

export function createGreenApiClient(
  input: {
    apiUrl?: string;
    instanceId?: string;
    token?: string;
    fetchImpl?: typeof fetch;
  } = {},
): GreenApiClient {
  const env = getEnv();
  const apiUrl = (input.apiUrl ?? env.GREEN_API_URL ?? "https://api.greenapi.com")
    .replace(/\/$/, "");
  const instanceId = input.instanceId ?? env.GREEN_API_INSTANCE_ID;
  const token = input.token ?? env.GREEN_API_TOKEN;
  const fetchImpl = input.fetchImpl ?? fetch;

  if (!instanceId || !token) {
    throw new Error("WhatsApp send is not configured.");
  }

  async function request(path: string, init?: RequestInit): Promise<unknown> {
    const response = await fetchImpl(`${apiUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        throw new Error("Green API returned a response we could not read.");
      }
    }
    if (!response.ok) {
      throw new Error(greenErrorMessage(body, response.status));
    }
    return body;
  }

  return {
    async getStateInstance() {
      return readState(
        await request(`/waInstance${instanceId}/getStateInstance/${token}`),
      );
    },
    async sendMessage(messageInput) {
      const body = await request(
        `/waInstance${instanceId}/sendMessage/${token}`,
        {
          method: "POST",
          body: JSON.stringify({
            chatId: messageInput.chatId,
            message: messageInput.message,
          }),
        },
      );
      return { idMessage: readIdMessage(body) };
    },
  };
}
