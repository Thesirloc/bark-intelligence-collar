from draw import Page
W = "#fff"; P = "#eef3f3"
p = Page(1600, 1330, "Bark types: from a labelled bark to a confusion matrix", "The optional stretch goal. It reuses the collar app, the home base and the bark detector.")
p.raw("<div class=key style='left:40px;top:128px;font-size:20px'><span class=n style='position:static;width:44px;height:28px;padding:0'></span>Already built<span class='n new' style='position:static;width:44px;height:28px;padding:0;margin-left:26px'></span>New for this goal<span class='n maybe' style='position:static;width:44px;height:28px;padding:0;margin-left:26px'></span>Only if time allows</div>")
T = 184
p.zone(40, T, 750, 392, "1. Collect", small="known situations, real or played near the phone")
p.node("dogs", 65, T + 66, 330, 90, "Real dogs", "Near the phone, situation written down")
p.node("online", 65, T + 174, 330, 90, "Online recordings", "Freesound and others, with link and licence", "new")
p.node("play", 65, T + 282, 330, 90, "Play sessions", "17 dogs, open licence, from Zenodo", "new")
p.node("app", 490, T + 66, 275, 110, "Collar app", "Hears each bark and saves 20 s around it")
p.node("base", 490, T + 262, 275, 110, "Home base", "Stores the clip in SQLite and files")
p.link(("dogs", "r"), ("app", "l", -10)); p.link(("online", "r"), ("app", "l", 12), [("x", 440)]); p.link(("play", "r"), ("app", "l", 34), [("x", 460)])
p.link(("app", "b"), ("base", "t"), label="home Wi-Fi", bg=P)
p.zone(840, T, 720, 392, "2. Label", small="one person, by what was happening")
p.node("form", 865, T + 66, 270, 306, "Label form", "Cause and emotions, as today.<br><br>The type comes from the situation, not from how the bark sounds")
p.node("type", 1195, T + 66, 340, 186, "Bark type, pick one", "<ul><li>Alert</li><li>Play</li><li>Frustration</li><li>Attention-seeking</li></ul>or “Can't tell”, left out of the test", "new")
p.node("source", 1195, T + 270, 340, 102, "Which dog or recording", "Keeps one dog's barks together in the test", "new")
p.link(("base", "r"), ("form", "l", 98)); p.link(("form", "r", -60), ("type", "l")); p.link(("form", "r", 102), ("source", "l"))

Z = 648
p.zone(40, Z, 1520, 404, "3. Train and test")
p.raw(f"<span class=note style='left:66px;top:{Z+276}px;white-space:normal;width:262px;line-height:1.3'>One new Python script, next to the others in model-tests</span>")
p.node("cut", 65, Z + 72, 265, 118, "Cut out each bark", "2 s of sound around every bark in a clip", "new")
p.node("ced", 380, Z + 72, 265, 118, "CED-tiny", "The detector's own model: 527 sound scores")
p.node("layer", 695, Z + 72, 265, 118, "Bark type layer", "A small trained layer that picks one of the four", "new")
p.node("split", 380, Z + 262, 580, 112, "Test on dogs it has never heard", "Whole dogs and recordings are held back, five times over, so the score is not flattered by repeats", "new")
p.link(("source", "b"), ("cut", "t", 104), [("y", Z - 36)], "ZIP of labelled clips", 780, Z - 36, bg=W)
p.link(("cut", "r"), ("ced", "l")); p.link(("ced", "r"), ("layer", "l")); p.link(("split", "t", 157.5), ("layer", "b"), both=True)
# the matrix is a picture of the layout: there are no results yet
p.box["matrix"] = (1010, Z + 24, 525, 356)
names = ["Alert", "Play", "Frustration", "Attention"]
cw, ch, x0, y0 = 88, 47, 130, 104
grid = "".join(f"<i style='position:absolute;left:{x0+j*(cw+6)}px;top:{y0+i*(ch+6)}px;width:{cw}px;height:{ch}px;border-radius:7px;background:{'#1d5c63' if i==j else '#dfeaeb'}'></i>" for i in range(4) for j in range(4))
side = "".join(f"<span style='position:absolute;right:{525-x0+8}px;top:{y0+i*(ch+6)+11}px;font-size:18px'>{n}</span>" for i, n in enumerate(names))
head = "".join(f"<span style='position:absolute;left:{x0+j*(cw+6)}px;width:{cw}px;top:{y0-26}px;font-size:18px;text-align:center'>{n}</span>" for j, n in enumerate(names))
p.raw(f"<div style='position:absolute;left:1010px;top:{Z+24}px;width:525px;height:356px;border-radius:12px;background:#fff;border:3px solid #ffc45c'><b style='position:absolute;left:16px;top:8px;font-size:22px'>Confusion matrix</b><span style='position:absolute;left:16px;top:38px;font-size:18px;color:#4a5f62'>Down: the person's answer. Across: the model's answer</span>{head}{side}{grid}<span style='position:absolute;left:16px;top:{y0+4*(ch+6)+3}px;font-size:18px;color:#4a5f62;white-space:nowrap'>Right answers fall on the dark squares. Guessing gets 25%</span></div>")
p.link(("layer", "r"), ("matrix", "l", -71))

Y = 1120
p.zone(40, Y, 1520, 180, "4. Show it live", small="")
p.node("phone2", 330, Y + 34, 350, 112, "Collar app", "Runs the type layer on each bark, beside the detector", "maybe")
p.node("base2", 760, Y + 34, 350, 112, "Home base", "Hides the guess until the person has answered", "maybe")
p.node("chart2", 1190, Y + 34, 345, 112, "Charts page", "The matrix grows with every new label", "maybe")
p.link(("layer", "r", 40), ("phone2", "t"), [("x", 985), ("y", Y - 34)], "bark_type_layer.json", 700, Y - 34, "maybe", bg=W)
p.link(("phone2", "r"), ("base2", "l"), kind="maybe"); p.link(("base2", "r"), ("chart2", "l"), kind="maybe")
p.raw(f"<span class=note style='left:66px;top:{Y+66}px;white-space:normal;width:230px;line-height:1.3'>Only after the core test report is finished</span>")
p.save("bark-types.png")
