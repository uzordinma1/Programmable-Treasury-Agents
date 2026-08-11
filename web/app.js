async function loadConfig() {
  try {
    const res = await fetch('/config.json');
    if (res.ok) return await res.json();
  } catch (error) {}

  try {
    const res = await fetch('/config.example.json');
    if (res.ok) return await res.json();
  } catch (error) {}

  return { contractAddress: null, rpcUrl: null, chainId: null };
}

let config;
let readProvider;
let walletProvider;
let signer;
let contract;
let signerContract;
const abi = await (await fetch('/artifacts/ArcTreasuryAgent.json')).then((r) => r.json()).then((j) => j.abi);

async function init() {
  config = await loadConfig();
  document.getElementById('contractAddress').textContent = config.contractAddress || 'not configured';
  document.getElementById('rpcUrl').textContent = config.rpcUrl || 'default';
  document.getElementById('chainId').textContent = config.chainId || 'unknown';

  document.getElementById('connectWallet').onclick = connectWallet;
  document.getElementById('refresh').onclick = refreshData;
  document.getElementById('proposeForm').onsubmit = proposeAction;
  document.getElementById('proposalLookupForm').onsubmit = lookupProposal;
  document.getElementById('approveForm').onsubmit = approveProposal;
  document.getElementById('executeForm').onsubmit = executeProposal;
  document.getElementById('cancelForm').onsubmit = cancelProposal;
  document.getElementById('allowlistForm').onsubmit = checkAllowlist;

  readProvider = new ethers.JsonRpcProvider(config.rpcUrl || 'https://rpc.testnet.arc.network', config.chainId || 84531);

  await refreshData();
}

function setStatus(message, isError = false) {
  const statusEl = document.getElementById('status');
  statusEl.textContent = message;
  statusEl.className = isError ? 'status-error' : '';
}

async function getReadContract() {
  if (!config.contractAddress) throw new Error('Contract address not configured');
  if (!contract || contract.address !== config.contractAddress) {
    contract = new ethers.Contract(config.contractAddress, abi, readProvider);
  }
  return contract;
}

async function getSignerContract() {
  if (!signer) throw new Error('Connect wallet first');
  if (!signerContract || signerContract.address !== config.contractAddress) {
    signerContract = new ethers.Contract(config.contractAddress, abi, signer);
  }
  return signerContract;
}

function formatUsd(value) {
  return `${ethers.formatUnits(value, 18)} USDC`;
}

function formatTimestamp(value) {
  if (!value) return '—';
  const date = new Date(Number(value) * 1000);
  return date.toLocaleString();
}

function safeText(id, value) {
  document.getElementById(id).textContent = value ?? '—';
}

async function refreshData() {
  setStatus('Loading treasury state...');
  try {
    const contract = await getReadContract();
    safeText('contractAddress', config.contractAddress || 'not configured');
    safeText('rpcUrl', config.rpcUrl || 'default');
    safeText('chainId', config.chainId || 'unknown');

    const [owner, agent, treasuryBalance, policy, windowSpend, proposalCount] = await Promise.all([
      contract.owner(),
      contract.agent(),
      contract.treasuryBalance(),
      contract.policy(),
      contract.currentWindowSpend(),
      contract.proposalCount(),
    ]);

    safeText('contractOwner', owner);
    safeText('agentAddress', agent);
    safeText('treasuryBalance', formatUsd(treasuryBalance));
    safeText('singlePaymentLimit', formatUsd(policy.singlePaymentLimit));
    safeText('dailySpendLimit', formatUsd(policy.dailySpendLimit));
    safeText('minReserve', formatUsd(policy.minReserve));
    safeText('autoApprovalLimit', formatUsd(policy.autoApprovalLimit));
    safeText('windowStart', formatTimestamp(windowSpend[0]));
    safeText('spentThisWindow', formatUsd(windowSpend[1]));
    safeText('proposalCount', proposalCount.toString());

    setStatus('Ready. Use the forms below to propose, approve, execute, or view proposals.');
  } catch (error) {
    console.error(error);
    setStatus('Unable to load contract state. Check config or network.', true);
  }
}

async function connectWallet() {
  if (!window.ethereum) return alert('No injected wallet found. Please install MetaMask or another EVM wallet.');
  try {
    walletProvider = new ethers.BrowserProvider(window.ethereum);
    await window.ethereum.request({ method: 'eth_requestAccounts' });
    signer = await walletProvider.getSigner();
    const account = await signer.getAddress();
    document.getElementById('connectedAccount').textContent = account;
    setStatus('Wallet connected: ' + account);
    await refreshData();
  } catch (error) {
    console.error(error);
    alert('Wallet connection failed.');
  }
}

async function proposeAction(event) {
  event.preventDefault();
  try {
    const to = document.getElementById('to').value.trim();
    const amount = document.getElementById('amount').value.trim();
    const memo = document.getElementById('memo').value.trim();

    if (!to || !amount) return alert('Recipient and amount are required.');

    const contract = await getSignerContract();
    const value = ethers.parseUnits(amount, 18);
    const memoHash = ethers.toBeHex(ethers.hashMessage(memo || ''));

    setStatus('Submitting proposal...');
    const tx = await contract.proposeAction(to, value, '0x', memoHash);
    await tx.wait();

    setStatus('Proposal submitted: ' + tx.hash);
    document.getElementById('proposeForm').reset();
    await refreshData();
  } catch (error) {
    console.error(error);
    alert(error.message || 'Proposal failed');
    setStatus('Proposal failed.', true);
  }
}

async function lookupProposal(event) {
  event.preventDefault();
  try {
    const id = document.getElementById('lookupId').value.trim();
    if (!id) return alert('Proposal ID is required.');

    const contract = await getReadContract();
    const proposal = await contract.getProposal(id);
    const canExecute = await contract.canExecute(id);

    document.getElementById('proposalDetails').innerHTML = `
      <div><strong>ID:</strong> ${id}</div>
      <div><strong>Proposer:</strong> ${proposal.proposer}</div>
      <div><strong>Target:</strong> ${proposal.target}</div>
      <div><strong>Amount:</strong> ${formatUsd(proposal.amount)}</div>
      <div><strong>Memo Hash:</strong> ${proposal.memoHash}</div>
      <div><strong>Created:</strong> ${formatTimestamp(proposal.createdAt)}</div>
      <div><strong>Approved:</strong> ${proposal.approved}</div>
      <div><strong>Executed:</strong> ${proposal.executed}</div>
      <div><strong>Canceled:</strong> ${proposal.canceled}</div>
      <div><strong>Needs approval:</strong> ${proposal.needsApproval}</div>
      <div><strong>Executable:</strong> ${canExecute[0]}</div>
      <div><strong>Reason:</strong> ${canExecute[1]}</div>
    `;
    setStatus('Loaded proposal ' + id);
  } catch (error) {
    console.error(error);
    alert(error.message || 'Unable to fetch proposal.');
    setStatus('Failed to load proposal.', true);
  }
}

async function approveProposal(event) {
  event.preventDefault();
  try {
    const id = document.getElementById('approveId').value.trim();
    if (!id) return alert('Proposal ID is required.');

    const contract = await getSignerContract();
    setStatus('Approving proposal...');
    const tx = await contract.approveProposal(id);
    await tx.wait();
    setStatus('Proposal approved: ' + tx.hash);
    document.getElementById('approveForm').reset();
    await refreshData();
  } catch (error) {
    console.error(error);
    alert(error.message || 'Approval failed');
    setStatus('Approval failed.', true);
  }
}

async function executeProposal(event) {
  event.preventDefault();
  try {
    const id = document.getElementById('executeId').value.trim();
    if (!id) return alert('Proposal ID is required.');

    const contract = await getSignerContract();
    setStatus('Executing proposal...');
    const tx = await contract.executeProposal(id);
    await tx.wait();
    setStatus('Proposal executed: ' + tx.hash);
    document.getElementById('executeForm').reset();
    await refreshData();
  } catch (error) {
    console.error(error);
    alert(error.message || 'Execution failed');
    setStatus('Execution failed.', true);
  }
}

async function cancelProposal(event) {
  event.preventDefault();
  try {
    const id = document.getElementById('cancelId').value.trim();
    if (!id) return alert('Proposal ID is required.');

    const contract = await getSignerContract();
    setStatus('Canceling proposal...');
    const tx = await contract.cancelProposal(id);
    await tx.wait();
    setStatus('Proposal canceled: ' + tx.hash);
    document.getElementById('cancelForm').reset();
    await refreshData();
  } catch (error) {
    console.error(error);
    alert(error.message || 'Cancel failed');
    setStatus('Cancel failed.', true);
  }
}

async function checkAllowlist(event) {
  event.preventDefault();
  try {
    const target = document.getElementById('allowlistTarget').value.trim();
    if (!target) return alert('Target address is required.');

    const contract = await getReadContract();
    const allowed = await contract.allowedTargets(target);
    document.getElementById('allowlistResult').textContent = allowed ? 'Allowed' : 'Not allowed';
    setStatus(`Target ${target} is ${allowed ? 'allowed' : 'not allowed'}`);
  } catch (error) {
    console.error(error);
    alert(error.message || 'Unable to check allowlist');
    setStatus('Allowlist lookup failed.', true);
  }
}

window.addEventListener('load', () => {
  init().catch((err) => console.error(err));
});
