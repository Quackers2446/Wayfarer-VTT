// What the two conjured helpers look like. Original drawings, made from simple shapes like the delve anchors.
import {draw} from '../delve-anchors.mjs';

export const SUMMON_ART={
  'Floating Disk':draw([
    ['oval','#3a6ea8',16,21,13,4],['oval','#7fc4ee',16,20,11,3],['oval','#d8f4ff',14,19,6,1],
    ['box','#7fc4ee',7,27,2,1],['box','#7fc4ee',16,28,2,1],['box','#7fc4ee',24,27,2,1],
  ]),
  'Faithful Hound':draw([
    ['oval','#8fc7d8',17,19,9,5],['oval','#8fc7d8',8,13,4,4],['box','#8fc7d8',4,14,4,3],['box','#6fb0c8',8,7,2,4],
    ['box','#8fc7d8',10,22,2,7],['box','#8fc7d8',14,23,2,6],['box','#8fc7d8',21,23,2,6],['box','#8fc7d8',24,22,2,7],
    ['box','#8fc7d8',25,13,2,6],['box','#ffffff',7,12,1,2],
  ]),
  'Arcane Hand':draw([
    ['box','#7a8ff0',9,12,14,13],['box','#7a8ff0',9,6,3,8],['box','#7a8ff0',13,4,3,10],['box','#7a8ff0',17,5,3,9],['box','#7a8ff0',21,7,3,8],
    ['box','#7a8ff0',5,15,5,4],['box','#c4d0ff',11,14,10,2],['box','#5668c4',12,25,8,5],
  ]),
  'Animated Object':draw([
    ['box','#8a5a32',9,4,3,14],['box','#8a5a32',20,4,3,14],['box','#b0703c',11,7,10,3],['box','#b0703c',8,17,16,4],
    ['box','#8a5a32',9,21,3,8],['box','#8a5a32',20,21,3,8],['box','#ffd66b',13,12,2,2],['box','#ffd66b',18,12,2,2],
  ]),
  'Grasping Vine':draw([
    ['oval','#3f6b2f',16,27,9,3],['box','#4f8a3a',14,19,4,9],['box','#4f8a3a',16,14,4,6],['box','#4f8a3a',13,9,4,6],
    ['box','#4f8a3a',16,5,6,4],['box','#4f8a3a',21,7,3,5],['box','#a8d672',12,21,2,2],['box','#a8d672',20,17,2,2],
    ['box','#a8d672',11,11,2,2],['box','#d8c47a',21,11,2,2],
  ]),
  'Unseen Servant':draw([
    ['oval','#9fd8e8',16,10,4,4],['oval','#9fd8e8',16,19,5,6],['box','#9fd8e8',9,16,3,6],['box','#9fd8e8',20,16,3,6],
    ['box','#d8f4ff',14,9,1,2],['box','#d8f4ff',18,9,1,2],['box','#6fb0c8',13,25,2,3],['box','#6fb0c8',18,25,2,3],
  ]),
};
