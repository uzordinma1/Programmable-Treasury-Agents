import fs from "node:fs";
import { createPublicClient, http } from "viem";
import { circleConfig, requireEnv } from "./config.mjs";

const [, , functionName, paramsJson = "[]"] = process.argv;

if (!functionName) {
  console.error("Usage: npm run contract:read -- bankroll \"[]\"");
  process.exit(1);
}

let args;
try {
  args = JSON.parse(paramsJson);
  if (!Array.isArray(args)) {
    throw new Error("params must be a JSON array");
  }
} catch (error) {
  console.error(`Invalid params JSON: ${error.message}`);
  process.exit(1);
}

const artifact = JSON.parse(fs.readFileSync(`artifacts/${circleConfig.contractName}.json`, "utf8"));
const contractAddress = resolveContractAddress();

const arcTestnet = {
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: {
    name: "USDC",
    symbol: "USDC",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [requireEnv("ARC_TESTNET_RPC_URL")],
    },
  },
};

const client = createPublicClient({
  chain: arcTestnet,
  transport: http(circleConfig.rpcUrl || requireEnv("ARC_TESTNET_RPC_URL")),
});

try {
  const result = await client.readContract({
    address: contractAddress,
    abi: artifact.abi,
    functionName,
    args,
  });

  console.log(formatBigInts(result));
} catch (error) {
  console.error("Arc RPC contract read failed.");
  console.error(error.shortMessage || error.message);
  process.exit(1);
}

function formatBigInts(value) {
  return JSON.stringify(
    value,
    (_, innerValue) => (typeof innerValue === "bigint" ? innerValue.toString() : innerValue),
    2
  );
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
