from draw import Page
F = "future"; CREAM = "#fff8ea"; WHITE = "#fff"
p = Page(1600, 1980, "Bark Intelligence Collar: full architecture", "From a bark at the collar to a labelled clip, and later to a model that learns emotions.")
p.raw("<div class=key style='right:40px;top:34px'><span class=pill style='position:static'>In scope of prototype</span><svg style='position:static' width=70 height=12><path d='M0 6H70' stroke='#1d5c63' stroke-width=3 /></svg>Works today</div>")
p.raw("<div class=key style='right:40px;top:80px'><span class='pill future' style='position:static'>Future scope</span><svg style='position:static' width=70 height=12><path d='M0 6H70' stroke='#d98a10' stroke-width=3 stroke-dasharray='9 7' /></svg>Planned</div>")

# ---- the phone
p.zone(40, 150, 1160, 570, "On the dog", "In scope of prototype", small="Android phone, Kotlin app")
X = [65, 355, 645, 935]; W = 240; R1, R2, R3 = 222, 400, 575; H = 104
p.node("mic", X[0], R1, W, H, "Microphone", "16 kHz sound, always on")
p.node("buffer", X[1], R1, W, H, "Sound buffer", "Last 30 s, only in memory")
p.node("detector", X[2], R1, W, H, "Bark detector", "CED-tiny and our layer, checks every 0.5 s")
p.node("clip", X[3], R1, W, H, "Clip maker", "10 s before and 10 s after each bark")
p.node("motion", X[0], R2, W, H, "Motion sensors", "Accelerometer and gyroscope, 50 times a s")
p.node("sensors", X[1], R2, W, H, "Sensor log", "Motion state and GPS route")
p.node("logs", X[2], R2, W, H, "Test logs", "Battery, route and barks as CSV files")
p.node("queue", X[3], R2, W, H, "Waiting clips", "SQLite and WAV files, kept until sent")
p.node("gps", X[0], R3, W, H, "GPS", "A fix every 5 s")
p.node("vitals", X[1], R3, W, H, "Vitals sensor", "Heart and breathing rate", F)
p.node("screen", X[2], R3, W, H, "App screen", "Start, laptop address and pairing code")
p.node("uploader", X[3], R3, W, H, "Uploader", "Alert at once, clips every minute")
p.link(("mic", "r"), ("buffer", "l")); p.link(("buffer", "r"), ("detector", "l")); p.link(("detector", "r", -26), ("clip", "l", -26))
p.link(("buffer", "b"), ("clip", "l", 6), [("y", 350), ("x", 905)], "the 20 s of sound", 640, 350)
p.link(("sensors", "t", 60), ("clip", "l", 34), [("y", 378), ("x", 920)], "motion, GPS", 790, 378)
p.link(("motion", "r"), ("sensors", "l")); p.link(("sensors", "r"), ("logs", "l")); p.link(("clip", "b"), ("queue", "t")); p.link(("queue", "b"), ("uploader", "t"))
p.link(("gps", "r"), ("sensors", "l", 34), [("x", 330)]); p.link(("vitals", "t"), ("sensors", "b"), kind=F); p.link(("screen", "r"), ("uploader", "l"))

# ---- training the detector
p.raw("<span class='note future' style='left:66px;top:688px'>Later: the same parts in a sealed collar unit under 50 g</span>")
p.zone(1250, 150, 310, 570, "Training", "In scope")
p.node("esc", 1275, R1, 260, 122, "Training sounds", "ESC-50 dog clips, 1,960 other clips, added noise")
p.node("train", 1275, R2 + 8, 260, 122, "Training script", "Python on a computer. Trains and tests our layer")
p.node("newdata", 1275, R3, 260, H, "New recordings", "Labelled clips from this home", F)
p.link(("esc", "b"), ("train", "t")); p.link(("newdata", "t"), ("train", "b"), kind=F)
p.link(("train", "l", -20), ("detector", "t"), [("x", 1225), ("y", 204)], "bark_layer.json, built into the app", 960, 204)

# ---- home sensors, home base, owner
Y = 850; B1, B2, B3 = Y + 72, Y + 232, Y + 392
p.zone(40, Y, 310, 530, "CCTV", "Future scope", F)
p.node("fetch", 65, B1, 260, H, "Video fetcher", "Asks for the same 20 s as each bark", F)
p.node("nvr", 65, B2, 260, H, "Camera recorder", "Frigate, on the home network", F)
p.node("cctv", 65, B3, 260, H + 10, "CCTV cameras", "With a microphone for home sound", F)
p.link(("cctv", "t"), ("nvr", "b"), label="video, RTSP", kind=F, bg=CREAM); p.link(("nvr", "t"), ("fetch", "b"), label="snapshot, video", kind=F, bg=CREAM)

p.zone(400, Y, 800, 530, "Home base", "In scope of prototype", small="Laptop, Node.js")
C = [425, 690, 955]; w = 220
p.node("db", C[0], B1, w, H, "Database", "SQLite: clips, labels, alerts")
p.node("files", C[0], B2, w, H, "Files", "Sound, motion")
p.node("svc", C[1], B1, w, B2 + H - B1, "Clip service", "Checks, saves and finds clips and labels.<br><br>A clip sent twice is stored once")
p.node("api", C[2], B1, w, H, "Phone API", "/time, /alerts, /clips with a pairing code")
p.node("web", C[2], B2, w, H, "Page API", "/api, after signing in with a PIN")
p.node("mood", C[1], B3, w, H + 10, "Emotion service", "Guesses emotions for each new clip", F)
p.node("charts", C[2], B3, w, H + 10, "Charts and export", "ZIP with clips.csv, sound and motion")
p.link(("uploader", "b", -40), ("api", "t", -50), label="", ); p.link(("api", "t", 60), ("uploader", "b", 70), kind=F)
p.raw("<span class='l' style='left:840px;top:786px;background:#fff'>alert at once, 20 s clip every minute\nHTTP on home Wi-Fi</span><span class='l future' style='left:1205px;top:786px;background:#fff'>better detector\nlayer, later</span>")
p.link(("api", "l"), ("svc", "r", -80)); p.link(("web", "l"), ("svc", "r", 80), both=True)
p.link(("svc", "l", -80), ("db", "r"), both=True); p.link(("svc", "l", 80), ("files", "r"), both=True)
p.link(("svc", "b"), ("mood", "t"), kind=F, both=True); p.link(("charts", "t"), ("web", "b"), both=True)
p.link(("svc", "b", 85), ("charts", "l"), [("y", B2 + H + 24), ("x", 932)])
p.link(("db", "l", -20), ("fetch", "r", -20), kind=F); p.link(("fetch", "r", 24), ("files", "l"), [("x", 375)], "20 s video", 375, B1 + 122, F, bg="#fff")
p.raw(f"<span class='l future' style='left:375px;top:{B1+8}px;background:#fff'>bark time</span>")

p.zone(1250, Y, 310, 530, "Owner", "In scope")
p.node("owner", 1275, B1, 260, H, "Owner", "Plays each clip and labels it")
p.node("page", 1275, B2, 260, H, "Web page", "React: To label, All clips, Charts")
p.node("alert", 1275, B3, 260, H + 10, "Owner alerts", "“She has sounded distressed for 10 minutes”", F)
p.link(("owner", "b"), ("page", "t"), label="cause, emotions", both=True); p.link(("page", "l"), ("web", "r"), both=True); p.link(("alert", "t"), ("page", "b"), label="opens the clip", kind=F)
p.link(("page", "r"), ("newdata", "r"), [("x", 1549)], "ZIP of clips", 1475, 786, F, bg="#fff")

# ---- learning
L = 1470; L1, L2 = L + 78, L + 268
p.zone(40, L, 1520, 478, "Learning emotions", "Future scope", F)
p.raw(f"<span class='note' style='left:66px;top:{L+434}px'>All of this runs on the home laptop, so recordings stay at home. Teal dots are recorded today, amber dots come later.</span>")
K = [65, 370, 675, 980, 1285]; k = 250
p.node("inputs", K[0], L1, k, 334, "What it learns from", "<ul><li>Bark sound</li><li>Motion before the bark</li><li>Place and time of day</li><li>Sounds heard nearby</li><li>Owner's cause</li><li class=f>Home sound</li><li class=f>What the camera saw</li><li class=f>Heart and breathing</li></ul>", "data future")
p.node("set", K[1], L1, k, 118, "Training set builder", "Joins each label with its clip. Keeps whole days aside for testing", F)
p.node("teach", K[1], L2, k, 144, "Emotion trainer", "Step 1: learns from the owner's labels. Several emotions per bark", F)
p.node("gate", K[2], L2, k, 144, "Test gate", "Tries barks it has never seen. A worse model is thrown away", F)
p.node("store", K[2], L1, k, 118, "Model store", "Every version, so we can go back", F)
p.node("reward", K[3], L1, k, 118, "Reward maker", "Agreed +1, corrected −1, skipped 0", F)
p.node("rl", K[4], L1, k, 334, "Reinforcement learner", "Step 2: a contextual bandit. It learns from rewards:<ul><li class=f>which emotion to suggest</li><li class=f>which barks to ask about</li><li class=f>when to alert the owner</li></ul>", F)
p.link(("files", "b"), ("set", "t", 40), label="labelled clips", ly=L - 45, kind=F, bg=WHITE)
p.link(("inputs", "r", -108), ("set", "l"), kind=F); p.link(("set", "b"), ("teach", "t"), kind=F); p.link(("teach", "r"), ("gate", "l"), kind=F); p.link(("gate", "t"), ("store", "b"), label="only if better", kind=F, bg=CREAM)
p.link(("store", "t"), ("mood", "b"), label="new emotion model", ly=L - 45, kind=F, bg=WHITE)
p.link(("web", "r", 30), ("reward", "t"), [("x", 1225), ("y", L - 26)], "owner's answers to guesses", 1096, L - 62, F, bg=WHITE)
p.link(("reward", "r"), ("rl", "l", -108), kind=F); p.link(("rl", "l", 95), ("gate", "r"), label="improved model", kind=F, bg=CREAM); p.link(("rl", "t", -5), ("alert", "b"), label="alert, or stay quiet", ly=L - 45, kind=F, bg=WHITE)
p.save("architecture.png")
