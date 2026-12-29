# Offline Axo manual resolver

Development experiment for the private Workout repository. The app, chat UI and live service do not load this code. The resolver reads the bundled public manual and guide. It does not open a workout database, send questions to a provider or execute app actions.

From this directory with the repository's npm dependencies installed:

```sh
node cli.cjs build
node cli.cjs ask 'How do I add a widget to my training screen?'
node cli.cjs ask 'Change my rest timer'
node cli.cjs ask 'Change my rest timer' --choice action.rest-options
node cli.cjs ask 'No, every time I finish a set' --previous action.timer-plus
node cli.cjs ask 'Which unit should I use?' --screen 'Workout logging' --lexical
node cli.cjs bench baseline.json
node cli.cjs bench fresh.json
node cli.cjs bench confirmation.json
node --test test.cjs
```

The build command uses the bundled quantized MiniLM pack and Chrome through Playwright on loopback. Set CHROME_PATH for another local Chrome installation. Keyword retrieval also works independently via --lexical. Query and benchmark output is JSON. Each diagnostic candidate includes its source ID and keyword, semantic and combined scores. Scores are ranking signals, not probabilities. The production guide's existing direct router is not invoked. This experiment independently checks exact article IDs, labels and authored questions while comparing retrieval methods.

The compiler splits manual entries by section and paragraph and adds the existing authored guide's meaning, how, where and missing passages. It saves a keyword index and dense vectors under the OS temporary directory in workout-axo-retrieval. Set AXO_INDEX_CACHE for a persistent cache. Cache filenames depend on their contents and indexing inputs. Deleting this experiment's cache only requires rebuilding the experimental index. It includes a legacy whole-article representation for the benchmark; its size should not be used as a proposed phone download size.

The resolver combines weighted reciprocal ranks from lexical and semantic search, with explicit label, intent and context adjustments, then collapses passages to distinct articles. Its direct, clarification and suggestion thresholds are provisional. A reply can carry a source passage and a manual anchor. Only the caller can act on a selected destination. No phone integration is included.

To repeat the historical comparison on a newer checkout, export the two public source files for the known edition and select them for both the build and the benchmark:

```sh
fixture_dir=$(mktemp -d)
git show v391:frontend/static/manual-data.js > "$fixture_dir/manual-data.js"
git show v391:frontend/static/axo-bank.js > "$fixture_dir/axo-bank.js"
AXO_MANUAL_DIR="$fixture_dir" node cli.cjs build
AXO_MANUAL_DIR="$fixture_dir" node cli.cjs bench baseline.json
```

AXO_MANUAL_DIR expects trusted app-generated JavaScript. The bundled encoder is identical in v391 and v392. See [results and per-query ranks](RESULTS.md) for the baseline, additional sets, direct-answer checks and observed limitations.
