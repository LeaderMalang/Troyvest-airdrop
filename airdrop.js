import fs from "fs";
import "dotenv/config";
import { parse } from "csv-parse/sync";
import { ethers } from "ethers";

const {
  RPC_URL,
  PRIVATE_KEY,
  DISTRIBUTOR_ADDRESS,
  BATCH_SIZE = "200",
  CONFIRMATIONS = "2",
  MAX_RETRIES = "4",
  RETRY_DELAY_MS = "5000",
  GAS_PRICE_GWEI = "",
} = process.env;

if (!RPC_URL || !PRIVATE_KEY || !DISTRIBUTOR_ADDRESS) {
  throw new Error("Missing env: RPC_URL, PRIVATE_KEY, DISTRIBUTOR_ADDRESS");
}

const distributorAbi = [
  // function airdropCustom(address[] users, uint256[] dust, uint256[] locked)
  "function airdropCustom(address[] users, uint256[] dust, uint256[] locked) external",
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function isValidRow(r) {
  try {
    return (
      ethers.isAddress(r.address) &&
      BigInt(r.dustWei) >= 0n &&
      BigInt(r.lockedWei) >= 0n
    );
  } catch {
    return false;
  }
}

async function sendWithRetries(fn, label) {
  const max = Number(MAX_RETRIES);
  for (let attempt = 1; attempt <= max; attempt++) {
    try {
      const tx = await fn();
      console.log(`[${label}] sent: ${tx.hash}`);
      const receipt = await tx.wait(Number(CONFIRMATIONS));
      console.log(
        `[${label}] confirmed in block ${receipt.blockNumber} (status=${receipt.status})`
      );
      if (receipt.status !== 1) throw new Error("Tx reverted (status=0)");
      return receipt;
    } catch (err) {
      const msg = err?.shortMessage || err?.message || String(err);
      console.error(`[${label}] attempt ${attempt}/${max} failed: ${msg}`);

      // If last attempt, rethrow
      if (attempt === max) throw err;

      // backoff
      await sleep(Number(RETRY_DELAY_MS) * attempt);
    }
  }
}

async function main() {
  const csvText = fs.readFileSync("airdrop.csv", "utf8");
  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  const rows = records
    .map((r) => ({
      address: (r.address || "").trim(),
      dustWei: (r.dustWei || "0").trim(),
      lockedWei: (r.lockedWei || "0").trim(),
    }))
    .filter(isValidRow);

  if (rows.length === 0) throw new Error("No valid rows found in airdrop.csv");

  console.log(`Loaded ${rows.length} valid rows.`);

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
  const distributor = new ethers.Contract(
    DISTRIBUTOR_ADDRESS,
    distributorAbi,
    wallet
  );

  const batchSize = Number(BATCH_SIZE);
  const batches = chunk(rows, batchSize);

  console.log(`Sending ${batches.length} batches of up to ${batchSize}...`);

  // Optional fixed gas price (BSC)
  const overrides = {};
  if (GAS_PRICE_GWEI && GAS_PRICE_GWEI.length > 0) {
    overrides.gasPrice = ethers.parseUnits(GAS_PRICE_GWEI, "gwei");
    console.log(`Using gasPrice = ${GAS_PRICE_GWEI} gwei`);
  }

  for (let i = 0; i < batches.length; i++) {
    const b = batches[i];

    const users = b.map((x) => x.address);
    const dust = b.map((x) => BigInt(x.dustWei).toString());
    const locked = b.map((x) => BigInt(x.lockedWei).toString());

    const label = `batch ${i + 1}/${batches.length} (n=${b.length})`;

    await sendWithRetries(
      async () => {
        // estimate gas with same overrides
        const gas = await distributor.airdropCustom.estimateGas(
          users,
          dust,
          locked,
          overrides
        );
        const gasLimit = (gas * 120n) / 100n; // +20% buffer

        return distributor.airdropCustom(users, dust, locked, {
          ...overrides,
          gasLimit,
        });
      },
      label
    );

    // small delay between batches to avoid RPC rate limits / nonce issues
    await sleep(1500);
  }

  console.log("All batches sent ✅");
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
