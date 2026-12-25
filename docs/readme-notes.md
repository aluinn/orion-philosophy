# Notes for the README

Collected while building, to be written up in the final README (stage 5).

## Data

- **Authors quoting others.** Some training passages are the author quoting someone else, and they are deliberately left in because the quotation is part of how the author argues. For example, Russell quotes Plato (the cave in *Mysticism and Logic*), Heraclitus and Frege at length, and Socrates quotes Homer in the *Republic*. The model may pick up some of the quoted writer's voice under the quoting author's token.
- **Translators' notes.** Jowett added notes in brackets inside his Plato translations, such as cross-references (`(Compare Meno.)`), source labels (`(Iliad)`), glosses (`(daimon)`), workings for the "nuptial number" in *Republic* VIII, and a quotation from Milton's *Comus* in the *Phaedo*. The notebook removes these using the patterns under `translator_notes` in `philosophers.json` and prints every note it removed. Plato's own bracketed asides are kept.
- **Translated authors.** Plato (Jowett), Kant (Abbott, Meiklejohn), Nietzsche (Zimmern, Samuel, Common), Poincaré (Halsted) and Bacon's *Novum Organum* (from the Latin; translator not named in this edition) are read in translation, so the model may be learning the translator's voice as much as the author's.
- **Emphasis in capitals.** Several editions print emphasised words in CAPITALS. These are turned back into normal words so the capitals don't give the author away.
- **Only part of the long books.** Each author is capped at about 1 MB of text, so long works such as Mill's *A System of Logic* contribute only their earlier chapters.
