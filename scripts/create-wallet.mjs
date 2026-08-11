import { initiateDeveloperControlledWalletsClient } from "@circle-fin/developer-controlled-wallets";
import { requireCircleCredentials, circleConfig } from "./config.mjs";

const credentials = requireCircleCredentials();
const client = initiateDeveloperControlledWalletsClient(credentials);

const walletSetId = circleConfig.walletSetId || (
  await client.createWalletSet({ name: "Arc AI Treasury Agent Wallet Set" })
).data?.walletSet?.id;

if (!walletSetId) {
  throw new Error("Circle did not return a wallet set id.");
}

const walletResponse = await client.createWallets({
  blockchains: [circleConfig.blockchain],
  count: 1,
  walletSetId,
});

const wallet = walletResponse.data?.wallets?.[0];
if (!wallet) {
  throw new Error("Circle did not return a wallet.");
}

console.log("Wallet created. Add these values to .env:");
console.log(`CIRCLE_WALLET_SET_ID=${walletSetId}`);
console.log(`CIRCLE_WALLET_ID=${wallet.id}`);
console.log(`CIRCLE_WALLET_ADDRESS=${wallet.address}`);
console.log("");
console.log("Next: fund the wallet from https://faucet.circle.com/ using Arc Testnet.");
