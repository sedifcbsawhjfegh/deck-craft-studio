Fx, Fy = 421.0, 300.0
# per-layer focus anchor (fx, fy): nearer layers anchor closer to the
# bottom-right focal point so their growth pushes content off to the left.
anchor = {
 "sky":  (520, 300),
 "far":  (560, 320),
 "mas":  (620, 360),
 "mid":  (680, 400),
 "near": (760, 460),
 "fore": (800, 500),
}
tab = {
 "sky":  [(1.05,0,0,0),(1.075,-9,1,0.12),(1.09,-18,2,0.20),(1.10,-28,4,0.30)],
 "far":  [(1.05,0,0,0),(1.12,-18,2,0.18),(1.16,-36,4,0.30),(1.20,-56,7,0.45)],
 "mas":  [(1.05,0,0,0),(1.19,-30,3,0.26),(1.27,-58,6,0.44),(1.36,-96,10,0.65)],
 "mid":  [(1.05,0,0,0),(1.32,-52,6,0.36),(1.50,-104,12,0.62),(1.70,-176,20,0.95)],
 "near": [(1.05,0,0,0),(1.50,-96,11,0.50),(1.80,-190,22,0.90),(2.15,-300,36,1.35)],
 "fore": [(1.05,0,0,0),(1.55,-150,16,0.60),(1.95,-300,32,1.20),(2.55,-520,50,2.00)],
}
import json, os
out = {}
for p in range(4):
    out[p+1] = {}
    for k, rows in tab.items():
        c, dx, dy, rot = rows[p]
        fx, fy = anchor[k]
        # Clamp translation so the layer still covers the canvas even after
        # rotation; near layers can sweep farther but cannot expose edges.
        dx = max(dx, (1-c)*(960-fx) + 12)
        dy = max(dy, (1-c)*(540-fy) + 12)
        x = fx*(1-c) + dx; y = fy*(1-c) + dy; w = 960*c; h = 540*c
        assert x <= 0 and y <= 0 and x+w >= 960 and y+h >= 540, (p,k)
        out[p+1][k] = [round(x,1), round(y,1), round(w,1), round(h,1), rot]
        print(p+1, k, out[p+1][k])
json.dump(out, open(os.path.join(os.environ.get("DECK_MOTION_SAMPLES", os.getcwd()),
                                "parallax-v2", "work", "bounds.json"), "w"))
print("coverage OK")
