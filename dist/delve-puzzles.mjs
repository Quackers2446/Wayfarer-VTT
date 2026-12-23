const types = ['balance', 'circuit', 'rings'];

/** The same seed always places the same challenge. The settings are stored with the floor. */
export function vaultChallenge(symbols, order, seed) {
  const choice = Math.abs(seed) % types.length;
  const type = types[choice];
  const first = symbols.indexOf(order[0]), second = symbols.indexOf(order[1]);
  if (type === 'balance') {
    const weights = symbols.map(symbol=>order.indexOf(symbol)+2);
    // Omit the heaviest weight some of the time. The finished balance always uses two controls.
    const omitted = symbols.indexOf(order[Math.floor(Math.abs(seed)/3)%3]);
    return {type,symbols,weights,target:weights.reduce((total,weight,index)=>total+(index===omitted?0:weight),0),initial:[0,0,0]};
  }
  const target = symbols.map(symbol=>type==='circuit' ? Number(symbol===order[0]) : order.indexOf(symbol));
  const initial = target.slice();
  const period = type==='circuit' ? 2 : 3;
  for (const index of [first,second]) {
    initial[index]=(initial[index]+period-1)%period;
    if(index<symbols.length-1)initial[index+1]=(initial[index+1]+period-1)%period;
  }
  return {type,symbols,target,initial};
}

export function vaultControl(plan, values, symbol) {
  const index=plan.symbols.indexOf(symbol);
  if(index<0)throw Error('That control does not belong to this lock.');
  const next=values.slice(), period=plan.type==='rings'?3:2;
  next[index]=(next[index]+1)%period;
  if(plan.type!=='balance' && index<values.length-1)next[index+1]=(next[index+1]+1)%period;
  return next;
}

export const vaultWeight=(plan,values)=>values.reduce((total,value,index)=>total+value*plan.weights[index],0);
export const vaultMatches=(plan,values)=>plan.type==='balance'
  ? vaultWeight(plan,values)===plan.target : values.every((value,index)=>value===plan.target[index]);

export function vaultReadout(plan,values) {
  if(plan.type==='balance')return {
    title:'Counterweight chest',control:'Toggle',check:'Test balance',
    text:`Balance the scale at ${plan.target} stones. Current load ${vaultWeight(plan,values)}. `+
      plan.symbols.map((symbol,index)=>`${symbol} ${plan.weights[index]} (${values[index]?'on':'off'})`).join(' · '),
  };
  const circuit=plan.type==='circuit',names=circuit ? ['dark','lit'] : ['horizon','zenith','nadir'];
  return {
    title:circuit?'Lantern circuit':'Star dials',control:circuit?'Switch':'Turn',check:'Test lock',
    text:`Match the ${circuit?'lights':'dial positions'}. Each control also ${circuit?'switches':'turns'} the next one in this list. `+
      plan.symbols.map((symbol,index)=>`${symbol} ${names[values[index]]} → ${names[plan.target[index]]}`).join(' · '),
  };
}
