# Orion Philosophy

A small language model trained from scratch on philosophy and philosophy of science, and a website where each philosopher is a model you can pick. You start a thought; the philosopher you choose carries it on.

**Live site: https://aluinn.github.io/orion-philosophy**

| Philosophy | Philosophy of science |
|---|---|
| Orion Plato | Orion Bacon |
| Orion Hume | Orion Mill |
| Orion Kant | Orion Poincaré |
| Orion Nietzsche | Orion Russell |

All eight are **one shared model**. Every training passage starts with a special token such as `<|hume|>`, so the model learns to switch voice when it sees one. Picking a philosopher on the website just changes that token.

The model **continues text; it doesn't answer questions**. Everything it writes is generated: none of it is a real quotation.

## What's in this repo

| Path | What it is |
|---|---|
| `orion_philosophy.ipynb` | The whole model: data, tokenizer, model, training, results and export, with a plain-English explanation before every code cell. Saved with the outputs of the full run. |
| `philosophers.json` | The shared config used by both the notebook and the website: each philosopher's name, group, dates, description, source books, special token and three example openings. |
| `web/` | The website: Next.js (static export) and Tailwind. It runs the model in the visitor's browser with ONNX Runtime Web. There's no server. |
| `web/public/model/` | The compressed model the website loads (18.9 MB), its tokenizer, the test results, and files that check the browser matches the notebook. |
| `.github/workflows/deploy-site.yml` | Builds the site and publishes it to GitHub Pages when the website or `philosophers.json` changes on `main`. |
| `docs/readme-notes.md` | Notes on the data collected while building. |

## How it works

1. **Data.** 22 public-domain English books from Project Gutenberg, about 1 MB of text per philosopher. Each ebook was looked up by number, and the notebook checks that the downloaded title and author match before using it. It removes Gutenberg's headers and licence, translators' introductions and notes, contents pages, indexes and footnotes. The last 10% of each book's share is held back for validation, as one continuous section.
2. **Tokenizer.** A byte-level BPE tokenizer with 4,000 tokens, trained on the training text only, plus one special token per philosopher. It's written from scratch in the notebook, and the website has an exact JavaScript copy.
3. **Model.** A GPT-style transformer in plain PyTorch, not pretrained: 6 layers, 6 heads, 384 dimensions, context of 256 tokens, dropout 0.2. That's 12.3 million parameters.
4. **Training.** Mixed precision, AdamW, a warm-up followed by a cosine learning-rate schedule, and early stopping on validation loss. It saves a best and a latest checkpoint, so you can resume.
5. **Export.** The model is converted to ONNX with a key/value cache, so the browser only processes each new token once. Its weights are compressed to 8 bits, which takes the file from 49.4 MB to 18.9 MB.
6. **Website.** The browser downloads the model once, then runs it with WebGPU if it can, otherwise with single-threaded WebAssembly. Nothing you type leaves your device.

## How to run it

### The notebook

The notebook downloads everything it needs itself (the config from this repo and the books from Gutenberg), so it runs anywhere with a GPU:

- **Google Colab (free T4 GPU).** Open the notebook in Colab, or in VS Code with the Colab extension, and choose a **T4 GPU** runtime.
- **A Mac with Apple silicon.** It uses the Mac's built-in GPU. You need Python with `torch`, `numpy`, `regex`, `matplotlib`, `scikit-learn`, `onnx`, `onnxscript` and `onnxruntime`.

Then:

1. In the first code cell, set `QUICK_TEST = True` and run all cells. This is a tiny version of everything that takes a few minutes and should end with every check saying **PASS**.
2. Set `QUICK_TEST = False` and run all cells again for the real run. On an M1 Pro the whole run took about 35 minutes (0.62 s per training step), and early stopping ended it after 3,250 of 5,000 steps.
3. If the run is interrupted, run it again: it resumes from the latest checkpoint. Once training has finished, running the notebook again reloads the finished model instead of retraining, so you can redo the results quickly.

The saved copy of the notebook is set to `QUICK_TEST = False` because it holds the outputs of the full run.

### The website

```bash
cd web
npm install
npm run dev               # http://localhost:3000/orion-philosophy/
npm run build             # static site in web/out
npm run test:tokenizer    # checks the JavaScript tokenizer against the notebook
```

The notebook's section 7 writes the model files into `web/public/model`. Opening `/orion-philosophy/check/` on the site runs the comparison in your own browser: it checks that the tokens are identical and that the predictions closely match the notebook.

### Publishing the site (GitHub Pages)

One-time setting: in the repo on GitHub, go to **Settings → Pages**, and under **Build and deployment → Source** choose **GitHub Actions**. After that, every push to `main` that changes `web/` or `philosophers.json` rebuilds the site. You can also start it by hand from the **Actions** tab (**Deploy website → Run workflow**).

### Storing the full model (GitHub Release)

The full checkpoint (`checkpoints/orion-philosophy-v1-best.pt`, about 150 MB) is too big for the repo, and the website doesn't need it. Attach it to a release instead:

1. On GitHub, open **Releases → Draft a new release**.
2. Click **Choose a tag**, type `v1`, and choose **Create new tag**.
3. Title the release `orion-philosophy-v1`.
4. Drag in `checkpoints/orion-philosophy-v1-best.pt`, then click **Publish release**.

## Example outputs

The same opening, continued by three of the philosophers (temperature 0.8, from the notebook's section 6.3). These are generated, not quotations, and a model this small makes up words and loses the thread:

> **Orion Kant:** It is commonly supposed that the mind is à priori in an object, which is given à priori, is not an à priori intuition. For example, that such a conception contains only a discurable intuition, which is here distinguished from the image of the object; that is, internal intuition, which is subject to the conception, as it is affected by objects of space.

> **Orion Russell:** It is commonly supposed that the mind of the sense-datum exists at this time-datum, and that the sense-datum itself diminishes as soon as, has ceased to exist in the same place at any sense-datum.

> **Orion Plato:** It is commonly supposed that the mind, as I remember, is the body, being no longer akin to be a picture, but is not to have a picture of the body, which may not be cured and shared with the body, but is always flowering out of the body, although the body is in the body itself and in motion. Very true.

All eight are in the notebook, side by side.

## Results

All numbers come from the full run saved in the notebook. All 17 checks passed.

**Training.** Validation loss fell from 8.37 (random guessing over 4,000 tokens) to **3.91** at step 2,250. After that, training loss kept falling but validation loss didn't, so training stopped at step 3,250. The best checkpoint is from step 2,250.

| Philosopher | Validation loss | Generated passages identified (all words) | (function words only) | Longest run copied from training text |
|---|---|---|---|---|
| Orion Plato | 3.95 | 100% | 98% | 0 words |
| Orion Hume | 3.86 | 100% | 80% | 8 words |
| Orion Kant | 3.74 | 95% | 70% | 9 words |
| Orion Nietzsche | 4.26 | 95% | 55% | 0 words |
| Orion Bacon | 4.06 | 98% | 68% | 0 words |
| Orion Mill | 3.97 | 98% | 68% | 8 words |
| Orion Poincaré | 3.79 | 100% | 92% | 8 words |
| Orion Russell | 3.61 | 98% | 65% | 0 words |

**Can a classifier tell them apart?** A logistic-regression classifier was trained on real passages of about 100 words. Random guessing would score 12.5%.

| Classifier | Held-out real passages | Generated passages (author removed) |
|---|---|---|
| All words and word pairs | 96.6% | 97.8% |
| 152 function words only (*the, of, which, upon, must…*) | 68.8% | 74.4% |

- **Style, not just vocabulary.** With only function words, which carry no subject matter, the classifier still identifies 74% of generated passages. So the model has learned something of each philosopher's style, not only their topics.
- **It exaggerates.** Generated passages are slightly *easier* to identify than real ones (97.8% against 96.6%). The model leans on each author's most typical words and turns of phrase, more like a caricature than a portrait.

**Who sounds alike?** No pair was confused more than 2% of the time; the most-confused pairs were Kant and Mill, and Nietzsche and Russell. The notebook flags a pair at 25% and suggests fixes, but no pair came close.

**Copying.** None of the 320 generated passages contains a run of 25 or more words from the training text. The longest copied run was 9 words. Real held-out passages share runs of up to 13 words with the training text, so this is about the level of stock phrases that real writing repeats.

**Compression.** The compressed model's validation loss matched the full-precision model's (3.963 against 3.963 on the test passages). It picks the same most likely next token 99.6% of the time.

**Browser against notebook.**
- The website's tokenizer gives identical tokens on every philosopher's whole validation text: 200,866 tokens, plus awkward cases such as accents, Greek, emoji and unusual whitespace.
- In the browser, the model's predictions differ from PyTorch's by at most 0.052 in score and 0.34% in probability, with the same top choice. This was checked with WebGPU and WebAssembly in Chrome.

## Limitations

- **Several authors are translated.** Plato (Jowett), Kant (Abbott, Meiklejohn), Nietzsche (Zimmern, Samuel, Common), Poincaré (Halsted) and Bacon's *Novum Organum* (an unnamed translator from the Latin) are read in English translation. The model may be learning the **translator's voice** as much as the philosopher's: Orion Plato is partly Orion Jowett. Hume, Mill, Russell and the rest of Bacon wrote in English.
- **One book per voice, roughly.** About 1 MB per philosopher is very little text. Long works contribute only their earlier chapters (Mill's *A System of Logic*, for example), so each voice reflects a narrow slice of the author.
- **Authors quoting others.** Some training passages are an author quoting someone else, left in because the quotation is part of the argument: Russell quotes Plato, Heraclitus and Frege at length, and Socrates quotes Homer. Some of the quoted writer's voice may come out under the quoting author's token.
- **Translators' notes.** Jowett's bracketed notes (cross-references, glosses, a quotation from Milton's *Comus*) were removed by pattern, and the notebook prints everything it removed. A few unusual ones could still slip through.
- **Small model, small context.** With 12.3 million parameters and a 256-token window, it produces locally plausible sentences that wander, contradict themselves and invent words. It has no knowledge or opinions of its own, and it can't answer questions.
- **Only 100-word tests.** The classifier and the copying check use passages of about 100 words at temperature 0.8. Longer passages, or other temperatures, may behave differently.
- **Not real quotations.** Nothing the model writes should be attributed to the real philosophers.

## Credits

Texts from [Project Gutenberg](https://www.gutenberg.org), in the public domain in the USA. Design follows [Orion Cognition](https://www.orioncognition.co.uk). The browser runtime is ONNX Runtime Web.
