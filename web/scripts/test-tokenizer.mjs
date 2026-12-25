// Checks that the website's tokenizer (src/lib/tokenizer.ts) turns text into exactly the
// same token numbers as the notebook. The notebook writes the expected answers to
// public/model/tokenizer-check.json when it exports the model.
//
//   npm run test:tokenizer                      (uses public/model/)
//   node scripts/test-tokenizer.mjs DIR         (uses DIR/tokenizer.json and DIR/tokenizer-check.json)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BPETokenizer } from "../src/lib/tokenizer.ts";

const dir = process.argv[2] ?? join(import.meta.dirname, "..", "public", "model");
const tokenizer = new BPETokenizer(JSON.parse(readFileSync(join(dir, "tokenizer.json"), "utf8")));
const { cases } = JSON.parse(readFileSync(join(dir, "tokenizer-check.json"), "utf8"));

let failed = 0;
let tokens = 0;
for (const { name, text, ids, decoded, pieces } of cases) {
  if (pieces && JSON.stringify(tokenizer.split(text)) !== JSON.stringify(pieces)) {
    failed++;
    console.log(`FAIL  ${name}: splits into different pieces: got ${JSON.stringify(tokenizer.split(text))} expected ${JSON.stringify(pieces)}`);
  }
  const got = tokenizer.encode(text);
  tokens += ids.length;
  const firstDiff = got.findIndex((id, i) => id !== ids[i]);
  const same = got.length === ids.length && firstDiff === -1;
  const back = tokenizer.decode(ids);
  if (!same || back !== decoded) {
    failed++;
    const at = firstDiff === -1 ? Math.min(got.length, ids.length) : firstDiff;
    console.log(`FAIL  ${name}: ${same ? "decode differs" : `first difference at token ${at}: got ${got.slice(at, at + 5)} expected ${ids.slice(at, at + 5)}`}`);
  }
}
const specials = Object.entries(tokenizer.specialTokens);
const specialsOk = specials.every(([t, id]) => tokenizer.tokenToId(t) === id && tokenizer.decode([id]) === t);
if (!specialsOk) failed++;
console.log(`${failed ? "FAIL" : "PASS"}  ${cases.length} texts, ${tokens.toLocaleString()} tokens: ` +
  `splitting, encoding and decoding match the notebook exactly${specialsOk ? `; ${specials.length} philosopher tokens match` : "; philosopher tokens DIFFER"}`);
process.exit(failed ? 1 : 0);
