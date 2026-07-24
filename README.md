# Arc AI Treasury Agent

AI-assisted, policy-enforced treasury manager for native USDC on Circle Arc Testnet. The off-chain agent can propose treasury actions, but the smart contract enforces owner-defined rules before any testnet USDC leaves the treasury.

This is testnet/demo code. It is designed to show the architecture from the shared concept: an AI CFO-style automation layer proposes actions, while an on-chain policy engine enforces limits, allowlists, reserve requirements, and approval thresholds.

## What Is Included

- `contracts/ArcTreasuryAgent.sol` - treasury contract with spend policies, target allowlists, proposals, approvals, execution, and audit events.
- `scripts/create-wallet.mjs` - creates a Circle developer-controlled wallet on `ARC-TESTNET`.
- `scripts/compile.mjs` - compiles the treasury contract and writes ABI/bytecode to `artifacts/`.
- `scripts/deploy-circle.mjs` - deploys `ArcTreasuryAgent` through Circle Smart Contract Platform.
- `scripts/treasury.mjs` - convenience CLI for funding, allowlisting, proposing, approving, and executing treasury actions.
- `scripts/read-contract.mjs` and `scripts/execute-contract.mjs` - generic read/write helpers.

## Architecture

```text
Off-chain agent
  -> proposes a payment or approved contract call
ArcTreasuryAgent contract
  -> checks target allowlist, spend limits, daily cap, reserve, approval threshold
  -> executes only if policy allows
Arc blockchain
  -> records the transaction and emitted audit events
```

The owner controls policy and allowlists. The agent can propose and execute actions only inside those policy boundaries. Actions above the auto-approval limit require an owner approval before execution.

## Circle And Arc Setup

1. Sign in to the Circle Developer Console: https://console.circle.com/
2. Create a Testnet API key.
3. Register an Entity Secret for developer-controlled wallets.
4. Copy `.env.example` to `.env` and fill:

```bash
CIRCLE_API_KEY=
CIRCLE_ENTITY_SECRET=
```

Arc Testnet defaults:

```bash
ARC_BLOCKCHAIN=ARC-TESTNET
ARC_TESTNET_RPC_URL=https://rpc.testnet.arc.network
```

## Install And Compile

```bash
npm install
npm run compile
```

## Create And Fund A Circle Wallet

```bash
npm run create:wallet
```

Copy the printed `CIRCLE_WALLET_SET_ID`, `CIRCLE_WALLET_ID`, and `CIRCLE_WALLET_ADDRESS` into `.env`.

Then fund `CIRCLE_WALLET_ADDRESS` from the Circle faucet:

https://faucet.circle.com/

Select Arc Testnet. Arc uses testnet USDC as the native gas and value token.

## Configure Treasury Policy

Deployment uses these `.env` values:

```bash
TREASURY_AGENT_ADDRESS=
TREASURY_OWNER_ADDRESS=
TREASURY_SINGLE_PAYMENT_LIMIT_USDC=100
TREASURY_DAILY_SPEND_LIMIT_USDC=250
TREASURY_MIN_RESERVE_USDC=0
TREASURY_AUTO_APPROVAL_LIMIT_USDC=25
```

If `TREASURY_OWNER_ADDRESS` or `TREASURY_AGENT_ADDRESS` are blank, deployment uses `CIRCLE_WALLET_ADDRESS`. For a real setup, use a separate agent wallet and keep the owner wallet for policy and approvals.

Policy meaning:

- `singlePaymentLimit` - maximum amount for one proposal.
- `dailySpendLimit` - maximum total amount executable in a rolling 24-hour window.
- `minReserve` - minimum treasury balance that must remain after execution.
- `autoApprovalLimit` - proposals above this amount require owner approval.

## Deploy With Circle SDK

```bash
npm run compile
npm run deploy:circle
```

Copy the returned `contractId` into `.env` as `CIRCLE_CONTRACT_ID`, then check status:

```bash
npm run contract:status
```

When Circle marks the deployment complete, copy the contract address into `.env`:

```bash
TREASURY_CONTRACT_ADDRESS=0x...
```

You can also store the deployment at `deployments/arc-ai-treasury-agent.arc-testnet.json`:

```json
{
  "blockchain": "ARC-TESTNET",
  "contractAddress": "0x..."
}
```

## Treasury Workflow

Fund the treasury:

```bash
npm run treasury:fund -- --amount 100
```

Allow a recipient or strategy contract:

```bash
npm run treasury:allow-target -- --target 0xRecipientOrStrategy --allowed true
```

Create a proposal:

```bash
npm run treasury:propose -- --to 0xRecipientOrStrategy --amount 10 --memo "Vendor invoice 1001"
```

If the amount is above `TREASURY_AUTO_APPROVAL_LIMIT_USDC`, approve it as owner:

```bash
npm run treasury:approve -- --id 1
```

Execute the proposal:

```bash
npm run treasury:execute -- --id 1
```

Check the Circle transaction:

```bash
npm run transaction:status -- <transaction-id>
```

## Read Contract State

```bash
npm run contract:read -- treasuryBalance
npm run contract:read -- policy
npm run contract:read -- agent
npm run contract:read -- allowedTargets "[\"0xRecipientOrStrategy\"]"
npm run contract:read -- getProposal "[1]"
npm run contract:read -- canExecute "[1]"
```

## Generic Contract Execution

The treasury wrapper scripts call the generic executor under the hood. You can still call contract functions directly:

```bash
npm run contract:execute -- --function "setPolicy(uint256,uint256,uint256,uint256)" --params "[\"100000000000000000000\",\"250000000000000000000\",\"0\",\"25000000000000000000\"]"
npm run contract:execute -- --function "withdraw(uint256,address)" --params "[\"1000000000000000000\",\"0xOwnerAddress\"]"
```

## Security Notes

- The AI or automation layer never receives unchecked custody. The contract enforces policy.
- Every payment or strategy target must be allowlisted by the owner.
- Keep `autoApprovalLimit` low for early testing.
- Arbitrary contract-call targets should be treated as high risk, even when allowlisted.
- This demo does not include multisig governance, invoice verification, market data, or risk scoring integrations. Add those before using the pattern outside testnet.
