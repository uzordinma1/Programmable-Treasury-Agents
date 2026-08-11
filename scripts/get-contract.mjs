import { initiateSmartContractPlatformClient } from "@circle-fin/smart-contract-platform";
import { requireCircleCredentials, requireEnv } from "./config.mjs";
import { printCircleError } from "./circle-errors.mjs";

const client = initiateSmartContractPlatformClient(requireCircleCredentials());
const id = requireEnv("CIRCLE_CONTRACT_ID");

try {
  const response = await client.getContract({ id });
  console.log(JSON.stringify(response.data, null, 2));
} catch (error) {
  printCircleError("Circle contract status lookup failed.", error);
  process.exit(1);
}
