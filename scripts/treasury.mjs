import fs from "node:fs";
import { initiateDeveloperControlledWalletsClient } from "@circle-fin/developer-controlled-wallets";
import { isAddress, keccak256, toHex } from "viem";
import {
  circleConfig,
  parseNativeUsdc,
  requireCircleCredentials,
  requireEnv,
} from "./config.mjs";
import { printCircleError } from "./circle-errors.mjs";

const [command, ...rawArgs] = process.argv.slice(2);
const args = parseArgs(rawArgs);

if (!command) {
  usage();
  process.exit(1);
}

const calls = {
  fund: () => ({
    signature: "fundTreasury()",
    params: [],
    amount: requiredAmount("amount"),
  }),
  "allow-target": () => ({
    signature: "setTargetAllowed(address,bool)",
    params: [requiredAddress("target"), parseBool(args.allowed ?? "true")],
  }),
  "set-agent": () => ({
    signature: "setAgent(address)",
    params: [requiredAddress("agent")],
  }),
  "set-policy": () => ({
    signature: "setPolicy(uint256,uint256,uint256,uint256)",
    params: [
      parseNativeUsdc(args.single || process.env.TREASURY_SINGLE_PAYMENT_LIMIT_USDC || "100", "single limit"),
      parseNativeUsdc(args.daily || process.env.TREASURY_DAILY_SPEND_LIMIT_USDC || "250", "daily limit"),
      parseNativeUsdc(args.reserve || process.env.TREASURY_MIN_RESERVE_USDC || "0", "reserve"),
      parseNativeUsdc(args.auto || process.env.TREASURY_AUTO_APPROVAL_LIMIT_USDC || "25", "auto limit"),
    ],
  }),
  propose: () => ({
    signature: "proposeAction(address,uint256,bytes,bytes32)",
    params: [
      requiredAddress("to"),
      requiredAmount("amount"),
      bytesArg(args.data || "0x", "data"),
      memoHash(),
    ],
  }),
  approve: () => ({
    signature: "approveProposal(uint256)",
    params: [requiredId()],
  }),
  execute: () => ({
    signature: "executeProposal(uint256)",
    params: [requiredId()],
  }),
  cancel: () => ({
    signature: "cancelProposal(uint256)",
    params: [requiredId()],
  }),
};

if (!calls[command]) {
  usage();
  process.exit(1);
}

let call;
try {
  call = calls[command]();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const client = initiateDeveloperControlledWalletsClient(requireCircleCredentials());

try {
  const response = await client.createContractExecutionTransaction({
    walletId: requireEnv("CIRCLE_WALLET_ID"),
    contractAddress: resolveContractAddress(),
    abiFunctionSignature: call.signature,
    abiParameters: call.params,
    amount: call.amount,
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
  printCircleError(`Treasury ${command} transaction failed.`, error);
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

function requiredAddress(name) {
  const value = args[name];
  if (!value || !isAddress(value)) {
    throw new Error(`Missing or invalid --${name} address.`);
  }
  return value;
}

function requiredAmount(name) {
  if (!args[name]) {
    throw new Error(`Missing --${name}.`);
  }
  return parseNativeUsdc(args[name], name);
}

function requiredId() {
  if (!args.id || !/^\d+$/.test(args.id)) {
    throw new Error("Missing or invalid --id.");
  }
  return args.id;
}

function parseBool(value) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  throw new Error("--allowed must be true or false.");
}

function bytesArg(value, name) {
  if (!/^0x([0-9a-fA-F]{2})*$/.test(value)) {
    throw new Error(`--${name} must be 0x-prefixed hex bytes.`);
  }
  return value;
}

function memoHash() {
  if (args.memoHash) {
    return bytes32Arg(args.memoHash, "memoHash");
  }

  return keccak256(toHex(args.memo || ""));
}

function bytes32Arg(value, name) {
  bytesArg(value, name);
  if (value.length !== 66) {
    throw new Error(`--${name} must be 32 bytes.`);
  }
  return value;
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

function usage() {
  console.error("Usage:");
  console.error("  npm run treasury:fund -- --amount 100");
  console.error("  npm run treasury:allow-target -- --target 0x... --allowed true");
  console.error("  npm run treasury:propose -- --to 0x... --amount 10 --memo \"Vendor invoice\"");
  console.error("  npm run treasury:approve -- --id 1");
  console.error("  npm run treasury:execute -- --id 1");
}
