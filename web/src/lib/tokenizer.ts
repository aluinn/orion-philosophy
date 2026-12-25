// Byte-level BPE tokenizer: a line-by-line copy of BPETokenizer in orion_philosophy.ipynb,
// so the browser turns text into exactly the same token numbers as the notebook.
// web/scripts/test-tokenizer.mjs checks this against encodings made by the notebook.

export type TokenizerFile = {
  type: "byte-level-bpe";
  pattern: string;
  vocab_size: number;
  special_tokens: Record<string, number>;
  merges: [number, number][];
};

// Python's `regex` module treats exactly these characters as whitespace (\s). JavaScript's \s
// doesn't quite agree: it adds U+FEFF and leaves out U+0085. Spelling the set out keeps
// the two identical (checked character by character against Python).
const WS = "\\t\\n\\v\\f\\r\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";

// The notebook's SPLIT_PATTERN, with \s and \S replaced by the set above.
function toJsPattern(pattern: string): RegExp {
  const js = pattern
    .replace(/\[\^\\s/g, `[^${WS}`)
    .replace(/\\S/g, `[^${WS}]`)
    .replace(/\\s/g, `[${WS}]`);
  return new RegExp(js, "gu");
}

const utf8 = new TextEncoder();

export class BPETokenizer {
  readonly vocabSize: number;
  readonly specialTokens: Record<string, number>;
  private readonly ranks = new Map<number, number>(); // pair key -> merged token id
  private readonly vocab: Uint8Array[] = [];
  private readonly pattern: RegExp;
  private readonly cache = new Map<string, number[]>();

  constructor(file: TokenizerFile) {
    this.specialTokens = file.special_tokens;
    const firstMergeId = 256 + Object.keys(file.special_tokens).length;
    for (let i = 0; i < 256; i++) this.vocab[i] = Uint8Array.of(i);
    for (const [token, id] of Object.entries(file.special_tokens)) this.vocab[id] = utf8.encode(token);
    file.merges.forEach(([a, b], i) => {
      const id = firstMergeId + i;
      this.ranks.set(BPETokenizer.key(a, b), id);
      const merged = new Uint8Array(this.vocab[a].length + this.vocab[b].length);
      merged.set(this.vocab[a]);
      merged.set(this.vocab[b], this.vocab[a].length);
      this.vocab[id] = merged;
    });
    this.vocabSize = this.vocab.length;
    this.pattern = toJsPattern(file.pattern);
  }

  private static key(a: number, b: number) {
    return a * 65536 + b;
  }

  private encodeWord(word: string): number[] {
    const cached = this.cache.get(word);
    if (cached) return cached;
    let ids = Array.from(utf8.encode(word));
    while (ids.length > 1) {
      // Apply the earliest-learned merge first; on a tie, the leftmost pair (like Python's min)
      let best = -1;
      let bestRank = Infinity;
      for (let j = 0; j < ids.length - 1; j++) {
        const rank = this.ranks.get(BPETokenizer.key(ids[j], ids[j + 1]));
        if (rank !== undefined && rank < bestRank) {
          bestRank = rank;
          best = j;
        }
      }
      if (best < 0) break;
      const a = ids[best];
      const b = ids[best + 1];
      const merged: number[] = [];
      for (let j = 0; j < ids.length; j++) {
        if (j < ids.length - 1 && ids[j] === a && ids[j + 1] === b) {
          merged.push(bestRank);
          j++;
        } else {
          merged.push(ids[j]);
        }
      }
      ids = merged;
    }
    this.cache.set(word, ids);
    return ids;
  }

  /** Text -> the words, spaces and punctuation that BPE then works on separately. */
  split(text: string): string[] {
    return Array.from(text.matchAll(this.pattern), (m) => m[0]);
  }

  /** Text -> token numbers. Special tokens typed in the text are treated as plain text. */
  encode(text: string): number[] {
    return this.split(text).flatMap((word) => this.encodeWord(word));
  }

  /** Token numbers -> the raw bytes they stand for. */
  bytes(ids: number[]): Uint8Array {
    const parts = ids.map((i) => this.vocab[i]);
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }

  /** Token numbers -> text. Broken byte sequences become U+FFFD, as in the notebook. */
  decode(ids: number[]): string {
    return new TextDecoder("utf-8").decode(this.bytes(ids));
  }

  tokenToId(token: string): number {
    const id = this.specialTokens[token];
    if (id === undefined) throw new Error(`Unknown special token ${token}`);
    return id;
  }
}
