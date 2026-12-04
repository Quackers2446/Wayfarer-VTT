export default {
  version:1,module:'training',scene:'wayfarer-yard',restPolicy:'safe',
  props:[{
    id:'practice-lever',kind:'lever',name:'Practice lever',
    placement:{kind:'room',regionId:'yard'},uses:1,
    text:'A lever beside the practice ring sounds the training bell.',
    flag:{key:'practice_bell_rung',value:true},
  }],
};
