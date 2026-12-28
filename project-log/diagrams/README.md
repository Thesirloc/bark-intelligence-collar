# Diagrams

| Picture | What it shows |
|---|---|
| [`architecture.png`](architecture.png) | Every part of the system and the links between them. Solid teal is in the prototype, dashed amber is for later |
| [`bark-types.png`](bark-types.png) | The plan for telling four bark types apart |

To change a picture, edit its script in `source` and run it. You need Python 3.12 or newer, and `npm install` done in `home-base` for the font:

```
pip install playwright
playwright install chromium
python source/architecture.py
python source/bark_type.py
```
