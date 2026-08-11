import fs from "node:fs";
import path from "node:path";
import solc from "solc";

const contractFiles = fs
  .readdirSync("contracts")
  .filter((file) => file.endsWith(".sol"))
  .sort();

if (contractFiles.length === 0) {
  throw new Error("No Solidity files found in contracts/.");
}

const input = {
  language: "Solidity",
  sources: Object.fromEntries(
    contractFiles.map((file) => [
      file,
      {
        content: fs.readFileSync(path.resolve("contracts", file), "utf8"),
      },
    ])
  ),
  settings: {
    optimizer: {
      enabled: true,
      runs: 200,
    },
    outputSelection: {
      "*": {
        "*": ["abi", "evm.bytecode.object"],
      },
    },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = output.errors || [];
const fatalErrors = errors.filter((error) => error.severity === "error");

for (const error of errors) {
  console.log(error.formattedMessage);
}

if (fatalErrors.length > 0) {
  process.exit(1);
}

fs.mkdirSync("artifacts", { recursive: true });

for (const [sourceName, contracts] of Object.entries(output.contracts)) {
  for (const [contractName, compiled] of Object.entries(contracts)) {
    const artifact = {
      contractName,
      sourceName,
      abi: compiled.abi,
      bytecode: `0x${compiled.evm.bytecode.object}`,
    };

    fs.writeFileSync(
      path.resolve("artifacts", `${contractName}.json`),
      `${JSON.stringify(artifact, null, 2)}\n`
    );

    console.log(`Compiled ${contractName} -> artifacts/${contractName}.json`);
  }
}
