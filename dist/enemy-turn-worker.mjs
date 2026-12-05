import {advanceEnemyInspiration} from './enemy-inspiration.mjs';
import {setSpellRuleContext} from './spell-rule-store.mjs';

self.addEventListener('message', ({data: {battle,map,options}}) => {
  try {
    setSpellRuleContext(battle.spellRules ?? {});
    const message=advanceEnemyInspiration(battle,map,options);
    self.postMessage({battle,message});
  } catch {
    self.postMessage(null);
  }
});
