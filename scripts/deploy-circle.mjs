import fs from "node:fs";
import { initiateSmartContractPlatformClient } from "@circle-fin/smart-contract-platform";
import {
  circleConfig,
  parseNativeUsdc,
  requireCircleCredentials,
  requireEnv,
} from "./config.mjs";
import { printCircleError } from "./circle-errors.mjs";

const credentials = requireCircleCredentials();
const walletId = requireEnv("CIRCLE_WALLET_ID");
const artifact = JSON.parse(fs.readFileSync(`artifacts/${circleConfig.contractName}.json`, "utf8"));

const ownerAddress = process.env.TREASURY_OWNER_ADDRESS || requireEnv("CIRCLE_WALLET_ADDRESS");
const agentAddress = process.env.TREASURY_AGENT_ADDRESS || requireEnv("CIRCLE_WALLET_ADDRESS");
const singlePaymentLimit = parseNativeUsdc(
  process.env.TREASURY_SINGLE_PAYMENT_LIMIT_USDC || "100",
  "single payment limit"
);
const dailySpendLimit = parseNativeUsdc(
  process.env.TREASURY_DAILY_SPEND_LIMIT_USDC || "250",
  "daily spend limit"
);
const minReserve = parseNativeUsdc(process.env.TREASURY_MIN_RESERVE_USDC || "0", "minimum reserve");
const autoApprovalLimit = parseNativeUsdc(
  process.env.TREASURY_AUTO_APPROVAL_LIMIT_USDC || "25",
  "auto approval limit"
);

const client = initiateSmartContractPlatformClient(credentials);

try {
  const response = await client.deployContract({
    name: "Arc AI Treasury Agent",
    description: "AI assisted policy enforced Arc native USDC treasury",
    blockchain: circleConfig.blockchain,
    walletId,
    abiJson: JSON.stringify(artifact.abi, null, 2),
    bytecode: artifact.bytecode,
    constructorParameters: [
      ownerAddress,
      agentAddress,
      singlePaymentLimit,
      dailySpendLimit,
      minReserve,
      autoApprovalLimit,
    ],
    fee: { type: "level", config: { feeLevel: "MEDIUM" } },
  });

  console.log("Deployment submitted:");
  console.log(JSON.stringify(response.data, null, 2));
  console.log("");
  console.log("Add CIRCLE_CONTRACT_ID from the response to .env, then run:");
  console.log("npm run contract:status");
} catch (error) {
  printCircleError("Circle deployment failed.", error);
  process.exit(1);
}
