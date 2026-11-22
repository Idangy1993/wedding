import { z } from "zod";

const emptyToUndef = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_TEST: z.string().min(1).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
  APP_URL: emptyToUndef,
  GREEN_API_URL: emptyToUndef,
  GREEN_API_INSTANCE_ID: emptyToUndef,
  GREEN_API_TOKEN: emptyToUndef,
});

export type Env = z.infer<typeof envSchema>;

export function getEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid environment: ${JSON.stringify(fields)}`);
  }
  return parsed.data;
}

export function isWhatsAppConfigured(env: Env = getEnv()): boolean {
  return Boolean(env.GREEN_API_INSTANCE_ID && env.GREEN_API_TOKEN);
}

export function requireAppUrl(env: Env = getEnv()): string {
  const url = env.APP_URL?.replace(/\/$/, "");
  if (!url) {
    throw new Error(
      "APP_URL is not set. Add the public site origin so RSVP links work.",
    );
  }
  return url;
}
