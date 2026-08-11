import { config } from "dotenv";

config({ override: true });

export const defaultContractName = "ArcTreasuryAgent";
export const defaultDeploymentFile = "deployments/arc-ai-treasury-agent.arc-testnet.json";

export const circleConfig = {
  apiKey: process.env.CIRCLE_API_KEY,
  entitySecret: process.env.CIRCLE_ENTITY_SECRET,
  blockchain: process.env.ARC_BLOCKCHAIN || "ARC-TESTNET",
  rpcUrl: process.env.ARC_TESTNET_RPC_URL || "https://rpc.testnet.arc.network",
  walletSetId: process.env.CIRCLE_WALLET_SET_ID,
  walletId: process.env.CIRCLE_WALLET_ID,
  walletAddress: process.env.CIRCLE_WALLET_ADDRESS,
  contractId: process.env.CIRCLE_CONTRACT_ID,
  contractAddress: process.env.TREASURY_CONTRACT_ADDRESS,
  contractName: process.env.ARC_CONTRACT_NAME || defaultContractName,
  deploymentFile: process.env.ARC_DEPLOYMENT_FILE || defaultDeploymentFile,
};

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Add it to .env first.`);
  }
  return value;
}

export function requireCircleCredentials() {
  return {
    apiKey: requireEnv("CIRCLE_API_KEY"),
    entitySecret: requireEnv("CIRCLE_ENTITY_SECRET"),
  };
}

export function parseNativeUsdc(value, name = "amount") {
  if (!/^\d+(\.\d{1,18})?$/.test(value)) {
    throw new Error(`Invalid native USDC ${name}: ${value}`);
  }

  const [whole, fraction = ""] = value.split(".");
  return `${whole}${fraction.padEnd(18, "0")}`.replace(/^0+(?=\d)/, "");
}
