import { execSync } from "node:child_process";
import { config } from "dotenv";

config();

const url = process.env.DATABASE_URL_TEST;
if (!url) {
  throw new Error("DATABASE_URL_TEST is required to migrate the test database.");
}

execSync("npx prisma migrate deploy", {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: url,
  },
});
