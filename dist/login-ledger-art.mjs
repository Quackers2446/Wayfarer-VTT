// The Ledger's little pictures: twelve-dot pixel art drawn in code, so there is nothing to license.
const PALETTE={k:'#241a12',w:'#f7efdc',y:'#f2c94c',o:'#e07a2f',r:'#c4413c',g:'#4a9a5a',b:'#4f86c6',n:'#8a5a33',l:'#c99a62',s:'#9aa4ad',d:'#5c646d',p:'#9b6bd1'};
const ICONS={
  torch:['.....yy.....','....yooy....','....yorroy..','...yorrroy..','...yorwroy..','....yoooy...','.....kkk....','.....nln....','.....nln....','.....nln....','.....nln....','......k.....'],
  rations:['............','....kkkk....','..kklllnkk..','.klllwllllk.','klllllllllnk','klnllnllnllk','klllllllllnk','knllllllllnk','.knnnnnnnnk.','..kkkkkkkk..','............','............'],
  arrows:['.........sk.','........ssk.','.......nss..','......nk....','..s..nk..s..','.ss.nk..ss..','..nnk..nk...','..nk..nk....','.wnwwnk.....','wwwwnww.....','.ww..www....','.....ww.....'],
  bolts:['............','..ks....ks..','..ss....ss..','..nn....nn..','..nn....nn..','..nn....nn..','..nn....nn..','..nn....nn..','..nn....nn..','.wnnw..wnnw.','.w..w..w..w.','............'],
  oil:['.....kk.....','....knnk....','.....ss.....','....s..s....','...s....s...','..soooooos..','..soyoooos..','..soyoooos..','..sooooooos.','..sooooooos.','...ssssss...','............'],
  rope:['............','....nnnn....','..nnllllnn..','.nlnnnnnnln.','.nln....nln.','.nln....nln.','.nln....nln.','.nlnnnnnnln.','..nnllllnn..','....nnnn.ln.','..........ln','............'],
  kit:['....kkkk....','...k....k...','.kkkkkkkkkk.','knnnnnnnnnnk','knnnnwwnnnnk','knnnnwwnnnnk','knnwwwwwwnnk','knnwwwwwwnnk','knnnnwwnnnnk','knnnnwwnnnnk','knnnnnnnnnnk','.kkkkkkkkkk.'],
  potion:['.....nn.....','....knnk....','....kwwk....','....kwwk....','...kwwwwk...','..kwrrrrwk..','.kwrrwrrrwk.','.krrwrrrrrk.','.krrrrrrrrk.','.krrrrrrrrk.','..krrrrrrk..','...kkkkkk...'],
  coin:['............','....kkkk....','..kkyyyykk..','.kyywwyyyok.','.kywyoooyok.','kyywyoyyyyok','kyyyyoyyyyok','kyyyyoooyyok','.kyyyyyyyok.','.koyyyyyook.','..kkooookk..','....kkkk....'],
  title:['............','.kkkkkkkkk..','kwwwwwwwwwk.','kwkkkkkkkwk.','.kwwwwwwwk..','.kwkkkkkwk..','.kwwwwwwwk..','.kwkkkkkwk..','.kwwwwwwwk..','kwwwwrrwwwk.','.kkkkrrkkk..','.....r.r....'],
  frame:['....kkkk....','..kk####kk..','.k##kkkk##k.','.k#k....k#k.','k#k......k#k','k#k......k#k','k#k......k#k','k#k......k#k','.k#k....k#k.','.k##kkkk##k.','..kk####kk..','....kkkk....'],
  dice:['.....kk.....','...kk##kk...','.kk######kk.','k##########k','k#w########k','k##########k','k####w#####k','k##########k','k########w#k','.kk######kk.','...kk##kk...','.....kk.....'],
  badge:['.....kk.....','....kyyk....','....kyyk....','kkkkkyykkkkk','kyyyyyyyyyyk','.kyyyyyyyyk.','..kyyyyyyk..','..kyyyyyyk..','.kyyykkyyyk.','.kyyk..kyyk.','kyyk....kyyk','kkk......kkk'],
  choice:['............','..kkkkkkkk..','.knnnnnnnnk.','knnnnnnnnnnk','kyyyyyyyyyyk','kkkkkyykkkkk','knnnkyyknnnk','knnnnkknnnnk','knnnnnnnnnnk','kyyyyyyyyyyk','kkkkkkkkkkkk','............'],
  stamp:['............','..........gg','.........ggg','........ggg.','.......ggg..','gg....ggg...','ggg..ggg....','.gggggg.....','..gggg......','...gg.......','............','............'],
};
const drawn=new Map();

/** An icon as inline SVG. `color` fills the parts a cosmetic tints. */
export function ledgerIcon(name,color='#d9b36a'){
  const key=name+color;
  if(!drawn.has(key)){
    const rows=ICONS[name] ?? ICONS.choice;
    let dots='';
    rows.forEach((row,y)=>{
      // One rectangle for each run of a colour, not one a dot.
      for(let x=0;x<row.length;){
        const code=row[x];let end=x+1;
        while(row[end]===code)end++;
        if(code!=='.')dots+=`<rect x="${x}" y="${y}" width="${end-x}" height="1" fill="${code==='#' ? color : PALETTE[code]}"/>`;
        x=end;
      }
    });
    drawn.set(key,`<svg class="ledger-icon" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${dots}</svg>`);
  }
  return drawn.get(key);
}
