Deployment guide — Arc testnet + free hosting

1) Create a `.env` file by copying `.env.example` and filling your Circle API credentials and wallet IDs.

2) Install dependencies:

```bash
npm install
```

3) Compile the contract:

```bash
npm run compile
```

4) Deploy to Arc testnet via Circle Smart Contract Platform:

```bash
npm run deploy:circle
```

After deployment, copy `CIRCLE_CONTRACT_ID` from the response into your `.env` as `CIRCLE_CONTRACT_ID` and `TREASURY_CONTRACT_ADDRESS` with the deployed address.

5) Interact with the treasury (examples):

```bash
npm run treasury:fund -- --amount 100
npm run treasury:allow-target -- --target 0x... --allowed true
npm run treasury:propose -- --to 0x... --amount 10 --memo "Payment"
npm run treasury:approve -- --id 1
npm run treasury:execute -- --id 1
```

6) Host the static UI on free hosting (GitHub Pages / Netlify). For GitHub Pages, push the `web/` folder to a repository and enable Pages for the `main` branch.

Vercel (recommended quick deploy):

1. Add a repository secret `VERCEL_TOKEN` (your Vercel personal token).
2. Push this repo to GitHub.
3. In GitHub Actions, run the workflow 'Deploy web/ to Vercel (manual)'. Choose `preview` to create a Vercel preview deployment or `production` for a live production deploy.
4. The workflow will call the Vercel CLI and the deployed URL will appear in the Action logs.

Alternatively, deploy locally with the Vercel CLI:

```bash
npm i -g vercel
vercel --cwd web --prod
```


Notes:
- Secrets must never be committed. Use GitHub Actions secrets or Netlify environment variables for CI deploys.
- This repo includes CLI scripts for all interactions; adapt for a server-based agent if you need an always-on bot.
