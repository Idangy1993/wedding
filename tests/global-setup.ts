import { execSync } from "node:child_process";
import { config } from "dotenv";

export default function globalSetup() {
  config();

  const url = process.env.DATABASE_URL_TEST;
  if (!url) {
    throw new Error(
      "DATABASE_URL_TEST is required. Start Docker (`npm run db:up`) and copy .env.example to .env.",
    );
  }

  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: url,
    },
  });
}
