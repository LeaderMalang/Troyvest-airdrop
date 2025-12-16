import fs from "fs";
import path from "path";
import "dotenv/config";
import { ethers } from "ethers";

const COUNT = Number(process.env.COUNT || "10");
const PASS = process.env.KEYSTORE_PASSWORD;

if (!PASS || PASS.length < 10) {
  throw new Error("Set KEYSTORE_PASSWORD in .env (min 10 chars).");
}

const outDir = "keys";
fs.mkdirSync(outDir, { recursive: true });

const addrFile = "addresses.txt";
fs.writeFileSync(addrFile, ""); // reset

(async () => {
  for (let i = 0; i < COUNT; i++) {
    const w = ethers.Wallet.createRandom();

    // Save address
    fs.appendFileSync(addrFile, w.address + "\n");

    // Save encrypted keystore JSON (safe to store)
    const json = await w.encrypt(PASS);

    // one file per wallet
    const file = path.join(outDir, `${w.address}.json`);
    fs.writeFileSync(file, json);

    if ((i + 1) % 500 === 0) console.log(`Generated ${i + 1}/${COUNT}`);
  }

  console.log(`✅ Done. addresses -> ${addrFile}, keystores -> ${outDir}/`);
})();
