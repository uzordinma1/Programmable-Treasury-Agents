import fs from "node:fs";
import { initiateDeveloperControlledWalletsClient } from "@circle-fin/developer-controlled-wallets";
import { circleConfig, requireCircleCredentials, requireEnv } from "./config.mjs";
import { printCircleError } from "./circle-errors.mjs";

const args = parseArgs(process.argv.slice(2));

if (!args.function) {
  console.error("Usage: npm run contract:execute -- --function \"flip()\" --amount 0.01 --params \"[]\"");
  process.exit(1);
}

let abiParameters;
try {
  abiParameters = JSON.parse(args.params || "[]");
  if (!Array.isArray(abiParameters)) {
    throw new Error("params must be a JSON array");
  }
} catch (error) {
  console.error(`Invalid params JSON: ${error.message}`);
  process.exit(1);
}

const client = initiateDeveloperControlledWalletsClient(requireCircleCredentials());

try {
  const response = await client.createContractExecutionTransaction({
    walletId: requireEnv("CIRCLE_WALLET_ID"),
    contractAddress: resolveContractAddress(),
    abiFunctionSignature: args.function,
    abiParameters,
    amount: args.amount,
    refId: args.refId,
    fee: {
      type: "level",
      config: {
        feeLevel: args.feeLevel || "MEDIUM",
      },
    },
  });

  console.log(JSON.stringify(response.data, null, 2));
} catch (error) {
  printCircleError("Circle contract execution failed.", error);
  process.exit(1);
}

function parseArgs(values) {
  const parsed = {};
  for (let index = 0; index < values.length; index += 1) {
    const key = values[index];
    if (!key.startsWith("--")) {
      continue;
    }

    parsed[key.slice(2)] = values[index + 1];
    index += 1;
  }
  return parsed;
}

function resolveContractAddress() {
  if (circleConfig.contractAddress) {
    return circleConfig.contractAddress;
  }

  if (fs.existsSync(circleConfig.deploymentFile)) {
    const deployment = JSON.parse(fs.readFileSync(circleConfig.deploymentFile, "utf8"));
    if (deployment.contractAddress) {
      return deployment.contractAddress;
    }
  }

  throw new Error(
    `Missing TREASURY_CONTRACT_ADDRESS and no contractAddress found in ${circleConfig.deploymentFile}.`
  );
}
