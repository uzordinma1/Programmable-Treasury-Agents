import { initiateDeveloperControlledWalletsClient } from "@circle-fin/developer-controlled-wallets";
import { requireCircleCredentials } from "./config.mjs";
import { printCircleError } from "./circle-errors.mjs";

const [, , id] = process.argv;

if (!id) {
  console.error("Usage: npm run transaction:status -- <transaction-id>");
  process.exit(1);
}

const client = initiateDeveloperControlledWalletsClient(requireCircleCredentials());

try {
  const response = await client.getTransaction({ id });
  console.log(JSON.stringify(response.data, null, 2));
} catch (error) {
  printCircleError("Circle transaction status lookup failed.", error);
  process.exit(1);
}
