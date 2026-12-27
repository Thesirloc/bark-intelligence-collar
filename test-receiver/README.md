# Test receiver

A small Node.js program that stands in for the home base while the app is tested. The full base station comes later.

```
node receiver.js
```

It shows the laptop address and pairing code to enter in the app. It needs no other packages. To use another port, add it at the end,
for example `node receiver.js 9000`.

Each clip becomes two files in `received`: the sound as `.wav`, and everything else as `.json`. Bark alerts go to `alerts.jsonl`.

| Call | What it does |
|---|---|
| `GET /time` | Returns the laptop's clock, so the app can work out the difference |
| `POST /alerts` | Logs a bark at once |
| `POST /clips` | Saves a clip, then answers `{"saved": true}` |
