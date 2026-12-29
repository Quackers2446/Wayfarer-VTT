// Kaira, Holifer and Akoya, the DM's own creatures. Their sheets in assets/pixel/ are made from the DM's
// art by scripts/build-beast-sprites.mjs: eight standing frames, eight moving, then one strike. All face right.
// `unit` is how many dots span the creature's own squares (Kaira and Holifer are Large, so two of them), and
// `speed` is frames a second. `hover` is how far off the floor a flyer rides.
export const BEAST_FRAMES=8;
export const BEAST_ART=Object.freeze({
  kaira:{w:72,h:81,unit:60,speed:{idle:6,run:10}},
  holifer:{w:76,h:79,unit:62,hover:.16,speed:{idle:9,run:13}},
  akoya:{w:44,h:38,unit:35,speed:{idle:6,run:12}},
});
