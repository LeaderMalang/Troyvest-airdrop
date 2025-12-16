import fs from "fs";

// ===== CONFIG =====
const INPUT_ADDRESSES_FILE = "addresses.txt";
const OUTPUT_CSV = "airdrop.csv";

// Dust range (TROY)
const DUST_MIN = 0.7;
const DUST_MAX = 1.3;

// Locked multiplier range
const LOCK_MULT_MIN = 4.5;
const LOCK_MULT_MAX = 6.5;

// Token decimals
const DECIMALS = 18n;
const ONE = 10n ** DECIMALS;

// ===== HELPERS =====
const rand = (min, max) => Math.random() * (max - min) + min;
const toWei = (num) => BigInt(Math.floor(num * 1e6)) * (ONE / 1000000n);

// ===== LOAD ADDRESSES =====
const addresses = fs
  .readFileSync(INPUT_ADDRESSES_FILE, "utf8")
  .split(/\r?\n/)
  .map((x) => x.trim())
  .filter(Boolean);

if (addresses.length === 0) {
  throw new Error("No addresses found");
}

console.log(`Generating CSV for ${addresses.length} wallets...`);

// ===== GENERATE =====
let lines = ["address,dustWei,lockedWei"];

let totalDust = 0n;
let totalLocked = 0n;

for (const addr of addresses) {
  // Dust: 0.7 – 1.3 TROY
  const dustTroy = rand(DUST_MIN, DUST_MAX);

  // Locked: dust × random(4.5 – 6.5)
  const lockMult = rand(LOCK_MULT_MIN, LOCK_MULT_MAX);
  const lockedTroy = dustTroy * lockMult;

  const dustWei = toWei(dustTroy);
  const lockedWei = toWei(lockedTroy);

  totalDust += dustWei;
  totalLocked += lockedWei;

  lines.push(`${addr},${dustWei.toString()},${lockedWei.toString()}`);
}

// ===== WRITE CSV =====
fs.writeFileSync(OUTPUT_CSV, lines.join("\n"));

console.log("Done ✅");
console.log("Totals:");
console.log("Dust (TROY):", Number(totalDust / ONE));
console.log("Locked (TROY):", Number(totalLocked / ONE));
console.log("CSV saved as:", OUTPUT_CSV);
