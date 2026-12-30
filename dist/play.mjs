import {carriedWeight,carryCapacity,closeDowntime,downtimeActivities,downtimeElapse,exhaustionLevel,overloaded,performDowntime,setExhaustion} from './survival.mjs';
import {beastForms,wishChoices} from './greater-spells.mjs';
import {beastChoice as beastChoiceOption,beastChoiceSorts} from './wild-shape.mjs';
import {creatureSense,senseReaches} from './creature-senses.mjs';
import {sensesGroundedCreature} from './combat.mjs';
import {tellDelveRoom} from './delve-scenes.mjs';
import {advanceQuest,questView} from './delve-quest.mjs';
import {advanceRoad,roadCard,useRoad} from './delve-road.mjs';
import {ANIMALS,FORAGE_NAMES,PLACE_COUNT,ALL_PLACES,bagOf,castSpot,reelIn,noteVale,setLine,settleCamps,valeCard,valeMoved,valeState,valeUse,valeWiped,watersAt,canCast,castCells} from './wilds.mjs';
import {PET_REACH,petLine} from './petting.mjs';
import {walkable} from './wilds-map.mjs';
import {ALL_CAMPS,areaOf,areaOfActor,isWild} from './wild-areas.mjs';
import {CREEL,FISH,creelWorth,fishName,fishPrice} from './wilds-fishing.mjs';
import {closeValeView,openJournal,openWorldMap} from './wilds-views.mjs';
import {worldMapView} from './world-map-view.mjs';
import {PLACE_IDS,clearsOf} from './delve-records.mjs';
import {boatBeside,boatList,boatOf,boatable,crewOf,leaveBoat,sail,tidyBoats} from './wilds-boats.mjs';
import {createAngling} from './wilds-angling.mjs';
import {DAY_MS,skyAt} from './pixel/sky-cycle.mjs';
import {beginTurnClock,extendTurnClock,timeLeftOnTurn,TURN_START_MS} from './turn-clock.mjs';
import {choiceFeedback,choiceOption,choiceSelect,choiceToolbar,longChoiceList,rememberChoicePickers,restoreChoicePickers} from './choice-picker.mjs';
import {createBoardEffects} from './board-effects.mjs';
import {activeHandLight,canLightTorch,canLightLantern,changeHandLight} from './carried-light.mjs';
import {slotItem,occupiedEquipmentHands} from './equipment.mjs';
import {activeSheetEffects} from './sheet-effects.mjs';
import {changeActorEquipment,equipmentChangedThisRound} from './combat.mjs';
import {legacyEquipment} from './equipment.mjs';
import {perceivedLight,sceneLightReader,sceneLighting,sceneLightSources} from './adventure-lighting.mjs';
import {saveDiceStyle} from './dice-styles.mjs';
import {setDiceInWorld} from './dice-stage.mjs';
import {aimTactics,createTacticalCache,enemyDetails,moveTactics} from './tactical-preview.mjs';
import {talkTargets as delveTalkTargets} from './delve-talk.mjs';
import {createTacticalOverlays,pingNames,tacticalScopeKey} from './tactical-overlays.mjs';
import {burningCells,flaskCells,flasksHeld,surfacesAt,throwFlask,throwReason} from './surfaces.mjs';
import {projectEnvironmentZones} from './custom-spells.mjs';
import {beginParley,chooseParley,holdingParley,nearbyParleys,parleyForNpc,renderParley,sceneParley} from './parley-engine.mjs';
import {parleyGraphs,parleyPassage} from './adventure-parley-data.mjs';
import {alertedEnemyIds,hideAction,observeExplorationStep,scopedSightCones,usesAdventureStealth} from './stealth-engine.mjs';
import {adventureFeatures,strikeAdventureProp,toggleAdventureDoor,unfoundTraps} from "./adventure-props.mjs";
import {castAtStructure,strikeStructure,structureAt,structureById,structureDistance,structureSpellMode,structureSpellReach,structureSummary,burstStructures} from "./structures.mjs";
import {stormElements} from "./thundersmith-play.mjs";
import {applyThundersmith,stormWeapons,syncStormArmory} from "./thundersmith-rules.mjs";
import {syncItemSpells} from "./weapon-effects.mjs";
import {flourishItem} from "./item-flourish.mjs";
import {attunedWondrous,wondrousCatalog,ringEntryId,ringLoad,ringOptions,ringPool,RING_LEVELS,storeInRing} from "./wondrous-items.mjs";
import {frostCharges} from './staff-of-frost.mjs';
import {projectLevelOntoActor,remainingAfterIncrease} from "./character-level-up.mjs";
import {answerPlayerInspiration,executePlayerRoll,hasRemoteInspiration,playerRollRecipe,startPlayerInspiration} from "./player-inspiration.mjs";
import {advanceEnemyInspiration} from "./enemy-inspiration.mjs";
import {simulateEnemyTurns} from "./enemy-turn-client.mjs";
import {warmDiceRenderer} from "./dice-theatre.mjs";
import {createInspirationReplay} from "./inspiration-roll.mjs";
import {reactionManeuvers,weaponManeuvers} from "./class-core.mjs";
import {metamagicChoices,transmutableTypes} from "./metamagic.mjs";
import { canWithdrawDefeatedParty, fallenSeats, partyHasRecoveryTurn, replaceFallenCharacter, resurrectFallenCharacter } from "./party-recovery.mjs";
import {applyEconomy,applyReturnedTavernHealth,applyReturnedTavernResources,applyRoomInventory,applyRoomVitals,economyOf,healingItems,recordTavernReturnHealth,recordTavernReturnResources} from './character-sync.mjs';
import {mergeSheetChanges,roomBuildFields,roomCharacterRecord} from './shared-character-sheet.mjs';
import {addGold,coinText,coinValueText} from './coin-purse.mjs';
import {COIN_UNITS, TRADE_REACH_FT, cancelTrade, dropItems, itemKey, normalizeBundle, pruneTrades, setTradeAccepted, setTradeOffer, startTrade, tradeBlocker, tradeFor, tradePartner} from './item-exchange.mjs';
import {upgradeOpenedRoom, upgradeRoomState, upgradeUndermountainOpening} from './room-upgrades.mjs';
import {resolveWitheredHeart} from './undermountain-puzzles.mjs';
import {populateUndermountainLevel} from './adventure-library/wdmm/level-1-defaults.mjs';
import {applyHestiasFury} from './hestias-fury.mjs';
import {applyVernalbloom,isVernalbloomWeapon} from './vernalbloom.mjs';
import {canAdministerElixir} from './artificer-play.mjs';
import {replicaSpells,replicaSpellRanks,updateEfaItems} from './efa-artificer.mjs';
import {verdantCharges} from './vernalbloom-combat.mjs';
import './custom-select.mjs';
import {loadRestEncounters,restTableChoices,restPolicy,restRiskSummary,restBlocked,restTiming,takeDungeonRest} from './dungeon-rests.mjs';
import {campMembers,canWatch,interruptedCamp,rationCount,sceneRestStatus,toggleBarricade,unbarDoor} from './rest-manager.mjs';
import {tinyHutRitual} from './camp-shelter.mjs';
import {canListenAtDoor,doorwayEncounter,listenAtDoor} from './door-scouting.mjs';
import {callPet,eggReady,eggsOf,hasPet,hatchPet,petById} from './pets.mjs';
import {openPetStudio} from './pet-studio.mjs';
import {applyShopReceipt,tradeWithQuartermaster} from './shop-economy.mjs';
import {formatPrice,shopLedger,updateShopQuantity} from './shop-ui.mjs';
import {TOWN_SHOPS} from './town-shops.mjs';
import {levelUpOffered} from './campaign-progression.mjs';
import {chronicleCard,chroniclePending,compileSessionChronicle,noteEncounterClear} from './session-recap.mjs';
import {heldScroll,inventoryKey,inventoryQuantity,isIdentifyScroll,itemIdentity,manageMagicItem,scrollSpells} from './magic-inventory.mjs';
import { loadSpellRules, setSpellRuleContext, customSpellRule } from './spell-rule-store.mjs';
import { customSpellCells, moveCustomSphere, fireZoneBeam, sizedRule, chaosTypes, sustainCustomSpell } from './custom-spells.mjs';
import { directional, needsEndpoint } from './spell-shapes.mjs';
import { allowsWallRing, formRule } from './spell-animation-library.mjs';
import { armReaction, disarmReaction, isArmed, reactionSpells, canOfferManualReaction, manualReactionOptions, resolveManualReaction, silveryBarbsRef } from './reactions.mjs';
import { resetSceneBoard } from "./board-reset.mjs";
import { clientFloorBattle, commitHubFloorState, commitRoomState, compactRoomSnapshot, normalizeRoomState, roomBattle, travelActorFloor, travelRoom, travelExpedition, roomMapChoices, sceneFields, viewerFloorMap } from "./room-state.mjs";
import {hubExpeditionsForParty,sameDelveRoster} from "./hub-expeditions.mjs";
import {alignUndermountainGrid,isDungeonOpening,isEntryWell,sameUndermountainGrid,SLANTED_AREA} from "./adventure-library/wdmm/dungeon-level.mjs";
import {alignUndermountainFallback,loadUndermountainArtwork} from "./undermountain-artwork.mjs";
import {prepareUndermountainSentries} from "./undermountain-opening.mjs";
import { blackjackActive, blackjackHands, prepareTavernGame, tavernGameState } from "./tavern-games.mjs";
import { stageRoomEconomy } from "./character-sync.mjs";
import { ROULETTE_DURATION } from "./tavern-games.mjs";
import { playAneirin, playSound, sceneSoundtrack, setSoundtrack, stopSound } from "./audio-engine.mjs";
import {doorCue,doorFoley,foleyLevel,FOOTSTEPS} from "./foley.mjs";
import { applyReturnedTavernSupplies, hasTavernConversation, performTavernChoice, tavernContact, tavernConversation, tavernJournal, tavernSupplyFingerprint, tavernWallet } from "./tavern-life.mjs";
import { collectWellAscent, enterSavedTavern, ensureYpFloorScenery, expeditionParties, expeditionStateForParties, hubActions, hubPlaces, hubDepartureActions, hubPartyQuest, delveHome, tavernDoor, tavernDoors, isYpHub, isYpOutdoorCell, runHubAction, seedYpHubScene, tavernEntrance, TAVERN_ENTRANCES, ypBalconyStep, ypDefaultMap, ypFloorGeometry, ypMapByKey, ypViewerViewMode, YP_CELLAR, YP_FIRST, YP_SECOND, YP_THIRD, YP_ROOF } from "./hub-quests.mjs";
import { HUB_TABLES, tickHubAmbience } from "./hub-ambience.mjs";
import {
  canProvokeKennel, followKennelAllies, pullAlertedDen, pullBefriendedPack, resolveKennelAttack,
} from "./kennel-wolves.mjs";
import {bindAdventureBoard,runAdventureHooks} from "./adventure-triggers.mjs";
import {takeLedgeResult} from "./western-passage.mjs";
import {
  ambushActions,
  ambushHoldingFire,
  checkGoblinAmbush,
  isGoblinAmbush,
  refreshAmbushCleared,
  runAmbushAction,
  seedGoblinAmbush,
} from "./goblin-ambush.mjs";
import { prepareMonsterRewards } from "./encounter-rewards.mjs";
import { withinReach, withinChestReach, takeLoot, joinLootRoll, passLootRoll, resolveLootRolls, lootSource, LOOT_ROLL_MS, lootContents, carryBody, dragBody, dropBody, placeBody, syncRewardSheets, bodyWeight, initializeTreasure, openChest, releaseRevivedBodies, searchRegion, investigateFeature, useFeature, featureCardModel, applyPassiveFeatureHints, triggerFeaturesAt, recordFeatureDiscovery } from "./world-interactions.mjs";
import {LOOT_AWARD_MS,recentLootAwards} from './world-interactions.mjs';
import { featuresInRegion, visibleFeaturePips, setFeatureState, syncMarkerForFeature, featureProximityEvents, inferPresentAs } from "./room-features.mjs";
import { createFloatingPanels } from "./floating-panels.mjs";
import { createWallEditor } from './wall-editor.mjs';
import { applyBakedWalls } from './baked-walls.mjs';
import { clearApiKey } from './ai-forecast.mjs';
import { createMovingFog, fogSettings, visionActors, visionSettings, viewerVision, viewerMemory, viewerPartyId } from './dynamic-fog.mjs';
// Temporarily disable Gemini wall forecast — wipe any remembered browser key.
try { clearApiKey(); } catch { /* ignore */ }
import { knownRooms, forgetRoom, rememberRoom, rememberRooms, roomList, roomActivityLabel, privacyToggle } from './adventure-rooms.mjs';
import { declineTruce, needsDeathSave, attacksLeft, turnView, canTakeTurn, sharedTurnGroup, turnBudgetStamp, handsOccupied, escapeOf, isSpectralSummon } from './combat.mjs';
import { leaveCombat, leaveRefusal } from './leave-combat.mjs';
import { creatureSize, tokenSize, sizeRank, actorCells, containsCell, touchesArea } from './actor-space.mjs';
import { pickedAt } from './pick.mjs';
import {accountLedger} from './account-client.mjs';
import {openLedger} from './login-ledger.mjs';
import { drawMonsterArtwork, monsterArtwork } from "./monster-art.mjs";
import { characterTokenArtwork, localTokenBlob, paintCharacterPortraits, sharedTokenBlob, tokenPortrait, uploadSessionToken } from "./character-token.mjs";
import { enrichCharacter, loadCharacterRules } from "./character-rules.mjs";
import { characterProfile, initials } from "./character-view.mjs";
import { alignArtwork, artworkFitIsDefault, defaultSquareFeet, fitsCurrentGrid, gridGeometry, migrateGridState, normalizeArtworkFit, savedGridAlignment } from "./map-grid.mjs";
import { areaKey, populateScene, rosterTokens } from "./scene-populate.mjs";
import { applyMapTemplate, loadMapTemplate, loadMapTemplateEntry, templateArtworkUrl } from "./map-templates.mjs";
import { commitQuartermasterTrade, accountSettled, accountState } from "./account-client.mjs";
import { gameScreen, patchGameScreen } from "./game-screen.mjs";
import { perfBegin, perfCount } from "./perf.mjs";
import { applyStatePatch } from "./state-patch.mjs";
import { createHealthPresentation } from "./health-presentation.mjs";
import { createCombatCues, showsInActivity } from "./combat-cues.mjs";
import { playCombatVictory, shouldPlayCombatVictory } from "./combat-victory.mjs";
import { announceCombatTurn, clearCombatTurnCue } from "./combat-turn-cue.mjs";
import { createTalkMarkers } from "./talk-markers.mjs";
import { createTurnNudge } from "./turn-nudge.mjs";
import { storyPrompts } from "./story-prompts.mjs";
import { createSpeechBubbles } from "./speech-bubbles.mjs";
import { createTokenHover, renderConditionIcons } from "./token-hover.mjs";
import { activeConditionNames } from "./conditions.mjs";
import { createTokenMotion } from './token-motion.mjs';
import { TOP_SPEED, atRest, freeWalk, walkFrame } from './free-walk.mjs';
import { followParty, partyFollowers } from './party-follow.mjs';
import { createGameChat } from "./game-chat.mjs";
import { createSpatialVoice } from "./spatial-voice.mjs";
import { recordAction,recordTale,withActionEvent } from "./action-events.mjs";
import { fogOfWarEnabled, readGameSettings } from "./game-settings.mjs";
import { buildActionBar, entryReason, hotbarDetailModel, renderActionBar, renderActionResources, toggleHotbarFilter, parseHotbarFilters } from "./action-bar.mjs";
import {inWater, useManeuver} from './maneuvers.mjs';
import {AMBIENT_LEVELS, EFFECT_MODES, nextOf, pixelSettings, setPixelSettings} from './pvfx-settings.mjs';
import {CARD_FLASH, WEATHER as PIXEL_WEATHER} from './pvfx-map.mjs';
import {burstOn} from './pvfx.mjs';
import {emoteArt,emoteWheel} from './pvfx-wheel.mjs';
import {EMOTES} from './pvfx-map.mjs';
import { classActions, classSkillCheck, classWeapons, inspirationTarget, migrateDruidResources, migratePactResources, migrateSubclassResources, rollClassSkillCheck, hitDiceOpen, hitDicePool, spendHitDie, shortRestsLeft, syncClassResources, useClassAction } from "./class-actions.mjs";
import { abilityFields, layOnHandsTarget, longDeathTarget, readAbilityOptions } from "./class-abilities.mjs";
import {pendingWildSurgeAction,wildMagicTargets} from './wild-magic-barbarian.mjs';
import { canRescue, createStoryToasts, discoverStory, storyPanel, storyVersion } from "./adventure-story.mjs";
import { companionInitiativeOwner, followHomunculi } from "./class-companions.mjs";
import {followLoreholdCompanions} from './lorehold-play.mjs';
import { enemyTurnPending } from "./enemy-turn.mjs";
import { DOMINATE_ORDERS, issueDominateCommand, seizeDominateControl } from "./dominate.mjs";
import { enemyInSight, enemySpotsExplorer, engageEnemy, inSight, noticesEnemy, partyDefeated, partyEscaped, partyVision, rememberVision } from "./exploration.mjs";
import {
  DEFAULT_PARTY_ID, MAX_PARTY_SIZE, actorPartyId, assignParty, canCreateParty, characterSheetOwner, createParty, ensureParties,
  isAttackablePc, isCombatFoe, isPlayerCharacter, isPvpCombat, pvpParticipants, partyFull, partyLabel, partyMembers, partyRosterLimit, removedFromDelve, sameParty
} from "./parties.mjs";
import { exploredCells, hasExplored, saveExplored, forgetExploration } from "./fog-memory.mjs";
import { answerBout, boutAsks, boutCall, boutProblem, boutPurse, boutStatus, callBout, endBout, settleBout, startBout } from "./bout.mjs";
import { ARENAS, boutMap } from "./bout-arena.mjs";
import { inColosseum } from "./colosseum.mjs";
import { addDoor, addWall, barredAgainst, doorAt, doorInVision, doorWithinReach, getWallData, interactableDoorAt, mapFloor, mapWalls, pointToSegmentDistance, removeDoor, removeWall, segKey, toggleDoor, crossesMapWall } from "./map-walls.mjs";
import { escape, plural, signed, text } from "./format.mjs";
import {dmChangeHp,dmRun,isDm,setRevealed,unrevealed} from "./dm.mjs";
import {answerRoll,beginAttempt,createRolls,rewind,RollNeeded,ruleRoll,withRolls} from "./manual-dice.mjs";
import {asRolled,rollCard} from "./dm-roll.mjs";
import {armedShields,choiceKey,heldReactions} from "./held-reactions.mjs";
import {askRoll} from "./roll-prompt.mjs";
import {dmAbilities,useDmAbility} from "./dm-turn.mjs";
import {renderDmNotice} from "./dm-panel.mjs";
import {loadCreatureList} from "./creature-list.mjs";
import {currentEntry,ensureTracker,viewOf,joinOrder,knownBounds,moveTracker,paperHero,playerSight,rememberParty,rollInitiative as tableRoll,setTableMode,tableOn,uncoverSquare} from "./table-mode.mjs";
import {createTableScreen} from "./table-screen.mjs";
import {takeStep,walked} from "./turn-move.mjs";
import {marchers,marchTo} from "./marching.mjs";
import {createPlayerSheet} from "./player-sheet.mjs";
import {CUSTOM,dungeonMap,savedDungeons,startSquare} from "./custom-dungeon.mjs";
import { icon, iconCursor } from "./icons.mjs";
import { attachArchive, archiveName, cachedSpell, formatEntries, fullSpell, hasArchive, hostedMapImage, loadRules, mapImage, matchSpell, monsterRecord, readArchive, ruleKey, spellByKey, spellFacts } from "./rules-library.mjs";
import { applySceneFogDefault, cellCenter, creatureActor, isBuiltinModule, moduleMaps, moduleMapsOrBuiltin, partyActor, regionAt, regionCells, resolveExpeditionMap, roomNotes, roomRoster, startingRegion, trainingActors, trainingMap } from "./encounters.mjs";
import { cellsNearSpawn, createSpawnMarker, defaultSpawn, findSpawn, removeSpawnMarker, resolveSpawn, spawnMarkers } from "./spawn-points.mjs";
import { listHomebrew } from "./homebrew-store.mjs?v=species-library";
import { monsterStatBlock } from "./homebrew-schema.mjs?v=species-library";
import { statBlockHtml } from "./stat-block.mjs";
import { summonForms, pocketFamiliar, recallFamiliar } from "./summons.mjs";
import { interactReach, DISGUISES } from "./utility-spells.mjs";
import { heatMetalEquipment, meteorsFree, spellSustainActions } from "./spell-sustain.mjs";
import { GAZES } from "./held-spells.mjs";
import { curableConditions, resurrectionTarget } from "./spell-recovery.mjs";
import { boardMarkerPaintKey, defeatedCreature, drawGrid, gridPosition, nearestGridEdge, terrainAt } from "./grid-view.mjs";
import { createCamera, mapControls, mapHint, mapViewport } from "./map-camera.mjs";
import { cleanView, setCleanView } from "./clean-view.mjs";
import { combo, commandFor, openKeybinds, WALKS } from "./keybinds.mjs";
import { boardProjection, boardViewFor, openingBoardView } from "./board-views.mjs";
import { monsterSprites, setMonsterSprites } from "./pixel/monster-tiles.mjs";
import { chooseFirstPerson, firstPersonChosen, onFirstPersonChange } from "./pixel/eyes-choice.mjs";
import { chooseSkin, skinChosen } from "./ui-skin.mjs";
import { createAuthoredPixelCamera, createPaintedPixelCamera, createPixelCamera, hasPaintedPlan, releasePixelBoard, warmPixelBoard } from "./pixel/view.mjs";
import { cleanPixelPalette, validPixelSprite } from "./character-sprites.mjs";
import { cleanPixelArt } from "./pixel-art-schema.mjs";
import { drawnTokenArtwork, paintSpritePortraits, spriteTokenArtwork } from "./pixel-art-token.mjs";
import { arriving, doorMarkup, dropArrival, openArrival, showArrival } from "./arrival.mjs";
import { sendOffDone, showSendOff } from "./send-off.mjs";
import { DESTINATIONS, DIFFICULTIES, canDelveDeeper, cancelDelveCall, deeperDelveMap, delveCall, delveCheck, delveDeparture, delvePlan, isDelve, monsterStats, seedDelve, setDelveReady, setDelveSite, stairsRest, STAIRS_REST } from "./delve.mjs";
import { besideSleeper, creep, slumbers } from "./sleepers.mjs";
import { BREAKABLE, breakableAt, burningBrazierAt, coldBrazierAt, fixtureCard, gather, kick, kindle, smash, useFixture } from "./delve-objects.mjs";
import { creditDelvePayout, delveLootBlock, delveOutcome, delvePaid, delveReceipt, delveResult, delveWon, descentStatus, extractionStatus, finishDelve, saveDelveResult, voteToDescend } from "./delve-result.mjs";
import {summaryModel,syncSummary} from "./delve-summary.mjs";
import {boonOffers,boonPending,takeBoon} from "./delve-boons.mjs";
import {advanceFinale,bossView} from "./delve-finale.mjs";
import {choosePrize,pendingPrizes} from "./delve-records.mjs";
import {delvePresentPlayers} from './hub-expeditions.mjs';
import { chestChances, chestMarkers } from "./delve-loot.mjs";
import { createChestReveals } from "./chest-reveal.mjs";
import { driftwoodMap, hubName, isDriftwood } from "./driftwood-tavern.mjs";
import { DM_CREATURES } from "./dm-creatures.mjs";
import {footlockerAt,footlockerPanel,footlockerReach,moveStash} from './footlockers.mjs';
import {
  listRooms, deleteRoom, artworkURL, createSession, inviteURL, joinDelve, joinPanel, readSession, recentSession, rememberedHubSession, rememberedUsername, sessionCode, sessionHash, sheetInviteActor,
  kickFromRoom, retryRoomRequest, setRoomPrivacy, syncSessionPlayers, tablePanel, writeSession
} from "./multiplayer.mjs";
import { connectSessionLive } from "./session-live.mjs";
import { gameplayTime, setGameplayPaused } from "./game-pause.mjs";
import { pauseSession } from "./multiplayer.mjs";
import {
  createActionCommand,
  createAttackCommand,
  createEndTurnCommand,
  createMoveCommand,
  createSpellCommand,
  pickNewestSnapshot,
} from "./session-commands.mjs";
import {
  actorIsUp, advanceTime, applyDamage, armorClass, breathTypes, canEndTurn, castSpell, checkSpellTethers, condition, currentActor, d20, deathSave, finishDeathSaveTurn, recoverDownedCharacter, diceTerms, distanceFt, drinkPotion, helpUp, throwHealingPotion,
  endConcentration, settleAfterFight, endInitiative, endTurn, fallingDamage, helpAttack, hasFeature, incapacitated, joinInitiative, joinNearbyCombat, keyAt, moveLeft,
  approachForInteract, dropFromInitiative, listedInOrder, approachForStrike, approachSpot, canSee, canMoveThisTurn, exploreToken, exploringMovement, heal, jumpReachFt, jumpToken, jumpLandingCells, jumpReason, JUMP_MOVE_COST, lineClear, log, moveToken, newBattle, occupies, opportunity, placeToken, canStand, stuckCells, previewMovement, recordSpell, resolveDeflection, resolveOpportunity, requestTruce, rollDice,
  rollStrike, sneakAttackStatus, slotRank, spellCells, spellHasAutomation, spellTargetCount, startInitiative, supportedSpell, sustainWitchBolt, triggerCampAmbush, turnAction, wakeCreature,
  canFly, changeAltitude, clampAltitude, settleAltitude, settleHeights, syncAbsoluteAltitude, climbRock, dropDown, ledgeDrops,
} from "./combat.mjs";
import {climbCost,climbHeight,climbsAt,climbsFreely,handsFull, climbRaised } from "./climbing.mjs";
import {ceilingOverActor, 
  altitudeOf,
  absoluteAltitude,
  elevationLabel,
  ensureElevationDefaults,
  groundUnder,
  sharesSpace,
  standingHeight,
  deckAt,
} from "./elevation.mjs";

const saveKey = "wayfarer-encounters-v1";
const defaultPageTitle = document.title;
let battles;
try { battles = JSON.parse(localStorage.getItem(saveKey)) || {}; } catch { battles = {}; }
const previewKey='wayfarer-preview-room-v2';
let previewState;try{previewState=upgradeUndermountainOpening(JSON.parse(localStorage.getItem(previewKey)));}catch{}
let maps = [trainingMap];
let moduleId = "training";
let map = trainingMap;
let context;
let selectedId = "";
let lastPortraitClick;
let targetId = "";
let combatChoice = "";
let battle;
let room;
let art;
/** Roof overlay for outdoor cutaway / legacy composite. */
let roofArt = null;
/** When true, roof is punched by current vision on the live overlay. */
let roofCutaway = false;
let sceneViewSignature = "";
// 2.5D wherever a map can be drawn that way, unless this browser has asked for the flat board.
const dungeonViewKey = "wayfarer-2.5d";
let dungeonView = true;
try { dungeonView = localStorage.getItem(dungeonViewKey) !== "0"; } catch {}
const hasDungeonView = entry => Boolean(isDungeonOpening(entry) && entry.floorRows || hasPaintedPlan(entry));
// Which map each loaded picture belongs to, so a plan is never laid over another map's art.
const artKeys = new WeakMap();
let paintedCameraKey = "";
/** The picture to stand a planned map up with: its own address, or the art the game has loaded for it. */
const paintingOf = entry => entry.asset?.startsWith("/assets/") ? undefined : art && artKeys.get(art) === entry.key ? art : null;
const canPaint = entry => hasPaintedPlan(entry) && paintingOf(entry) !== null;
// The menu names the view it would switch to, so it is redrawn when the V key switches too.
onFirstPersonChange(() => queueMicrotask(redraw));
function setDungeonView(on) {
  dungeonView = on;
  try { localStorage.setItem(dungeonViewKey, on ? "1" : "0"); } catch {}
}
/** Decoded hub map images keyed by asset URL — avoid re-fetch/re-decode on floor swaps. */
const hubArtCache = new Map();
let cursor;
let tool = "room";
let pending = false;
let revision = 0;
let status = "";
let diceResult = "";
let lastAdventure;
let diceFormula = "1d20";
let cover = "";
let rollMode = "";
let customWeapon = { name: "Custom strike", bonus: "", damage: "", type: "", normalRange: "", reach: "" };
let selectedCreature = 0;
let selectedHomebrew = 0;
let selectedParty = "";
let camera;
let focusedGameMap;
let artworkRequest;
let artworkLoading = false;
let artworkNote = "";
let customArtwork;
let table;
// The DM's own tools. What they are doing is theirs alone; only what it changes is shared.
let dmTool="",dmPick="",dmSide="hostile",dmUnseen=false,dmMoving="",dmGoing=[],dmBestiary=null,dmBestiaryArchived=false,dmAmount="",dmGhost=null,dmPicked=null;
let manualDice=false;
/** How long a shared room waits on someone rolling their own dice before their turn can be ended. */
const ROLLING_TIME_MS=5*60_000;
try { manualDice = localStorage.getItem("wayfarer-manual-dice") === "1"; } catch { /* storage unavailable */ }
let tableOpen = false;
let partyOpen = false;
// The PvP setup panel while it is open, and whether Yield has been pressed once.
let boutDraft = null, boutCounter = null, boutYieldArmed = false;
let restOpen=false;
let restDraft, restPending=false;
let defeatedDismissed = false, lastFallenSeat = null, darknessDismissed = "", fixtureDismissed = "";
// Glasswater Vale: this player's own rod, and a look around from where their hero stands.
let looking = null;
// Which flask the Throw button is holding.
let flaskChoice = '';
// The Christmas memory being told on this player's vale card: {who, words, seat, arg}.
let valeTelling = null;
// The vale card this player has asked for by its marker; the rest wait on the board.
let valeAsked = '';
const angling = createAngling({
  changed: () => redraw({soft: true}),
  show: rod => root()?.querySelector('#play-grid')?.angle?.(rod),
  host: () => root()?.querySelector('.game-stage'),
  sound: (name, options) => void playSound(name, options),
  onCast: (id, spot) => void valeWrite(() => { const hero = battle.actors.find(entry => entry.id === id); if (hero) setLine(battle, hero, true, spot); }),
  onStop: id => void valeWrite(() => { const hero = battle.actors.find(entry => entry.id === id); if (hero) setLine(battle, hero, false); }),
  onCatch: async (id, fish) => {
    let words = '';
    await valeWrite(() => { words = reelIn(battle, battle.actors.find(entry => entry.id === id), fish); status = words; });
    return words;
  },
});
let tableMessage = "";
/** Nearby hub prompts can be dismissed; a new actor/action set brings them back. */
let hubActionsHiddenSignature = "", hubActionSignature = "", nearbyActionCount = 0;
let needsHostSignIn = false;
let showInvitation;
let category = "move";
let hotbarTab = "all", hotbarFilter = "", hotbarSearch = "", hotbarSelection = "", hotbarActor = "", hotbarExpanded = false, hotbarTools = false;
/** Mobile/compact: actions sheet opens from character select; closes when aiming. */
let actionsSheetOpen = false;
function compactPlayUi() {
  return typeof matchMedia === "function" && matchMedia("(max-width: 820px)").matches;
}
let compactUiMatch = compactPlayUi();
if (typeof matchMedia === "function") {
  const compactQuery = matchMedia("(max-width: 820px)");
  const onCompactChange = () => {
    const next = compactQuery.matches;
    if (next === compactUiMatch) return;
    compactUiMatch = next;
    if (!next) actionsSheetOpen = false;
    if (context?.game && root()) redraw();
  };
  if (typeof compactQuery.addEventListener === "function") compactQuery.addEventListener("change", onCompactChange);
  else compactQuery.addListener?.(onCompactChange);
}
let eventLogMode = 'compact';
try { const saved = localStorage.getItem('wayfarer-log-mode-v1'); if (['compact', 'expanded', 'collapsed'].includes(saved)) eventLogMode = saved; } catch { }
let eventLogPlacement = 'chat';
try {
  const saved = localStorage.getItem('wayfarer-activity-placement-v2');
  if (['separate', 'chat', 'hidden'].includes(saved)) eventLogPlacement = saved;
} catch { }
function setActivityPlacement(value) {
  eventLogPlacement = value;
  try { localStorage.setItem('wayfarer-activity-placement-v2', value); } catch { }
  redraw();
}
const eventLogScroll = new Map(); let eventLogScope;
let renderedMapKey = "";
let renderedTableId = "";
let screenNeedsFullRedraw = false;
function setEventLogMode(mode) {
  eventLogMode = mode;
  try { localStorage.setItem('wayfarer-log-mode-v1', mode); } catch { }
}
function logRows(panel) {
  return [...(panel.querySelector(panel.dataset.logMode === 'expanded' ? '.game-complete-log' : '.game-event-feed')?.children ?? [])];
}
function rememberEventLogScroll() {
  const panel = root()?.querySelector('.game-event-slot'), body = panel?.querySelector('.game-event-body');
  if (!body || !body.getClientRects().length || panel.dataset.logMode === 'collapsed') return;
  const rows = logRows(panel), rect = body.getBoundingClientRect(), index = rows.findIndex(row => row.getBoundingClientRect().bottom > rect.top);
  eventLogScroll.set(panel.dataset.logMode, {
    top: body.scrollTop, bottom: body.scrollHeight - body.clientHeight - body.scrollTop < 24,
    keys: rows.map(row => row.dataset.event ?? row.textContent), index, offset: index < 0 ? 0 : rows[index].getBoundingClientRect().top - rect.top
  });
}
function restoreEventLogScroll() {
  const panel = root()?.querySelector('.game-event-slot'), body = panel?.querySelector('.game-event-body'), saved = eventLogScroll.get(eventLogMode);
  if (!body || body.hidden || !body.getClientRects().length) return;
  if (!saved || saved.bottom) { body.scrollTop = body.scrollHeight; return; }
  const rows = logRows(panel), keys = rows.map(row => row.dataset.event ?? row.textContent);
  let index = keys.indexOf(saved.keys[saved.index]);
  if (eventLogMode === 'expanded') {
    // The engine bounds history; preserve the visible entry when older lines fall off the front.
    for (let removed = 0; removed < saved.keys.length; removed++) {
      const shared = Math.min(saved.keys.length - removed, keys.length);
      if (shared && saved.keys.slice(removed, removed + shared).every((key, i) => key === keys[i])) { index = saved.index - removed; break; }
    }
  }
  if (index >= 0 && rows[index]) body.scrollTop += rows[index].getBoundingClientRect().top - body.getBoundingClientRect().top - saved.offset;
  else body.scrollTop = saved.top;
}

let toolsOpen = false;
let storyOpen = false;
let shopOpen = false;
/** Which of Bellwater's counters is open; empty for the quartermaster's. */
let townShop = '';
// Whose tavern chest is open on this screen.
let lockerOpen = null;
let chronicleOffer = null;
let shopBusy = false;
let pendingCombatVictory;
let shopMode = 'buy';
const shopQuantities = new Map();
let scheduledEnemyBattle;
let enemyResolution;
const combatCues = createCombatCues();
const chestReveals = createChestReveals();
const speechBubbles = createSpeechBubbles();
const talkMarkers = createTalkMarkers(pickTalkMark);
const storyToasts = createStoryToasts(talkMarkers.place);
let talkMarks = [];
const turnNudge = createTurnNudge();
let ambientTimer = 0;
let reactionPause = null;

function scheduleHubAmbience() {
  clearTimeout(ambientTimer);
  if (!context?.game || !isYpHub(map) || battle?.round) return;
  ambientTimer = setTimeout(() => {
    if (!context?.game || !isYpHub(map) || battle?.round || document.hidden) {
      scheduleHubAmbience();
      return;
    }
    const bark = tickHubAmbience(battle, map, battle.actors.filter((actor) => actor.side === "party" && onViewerFloor(actor)));
    if (bark?.actorId) speechBubbles.say(bark.actorId, bark.lines, { name: bark.name });
    if (bark?.reply) {
      const {actorId,name,lines} = bark.reply;
      const scope = table?.id, floor = map.key;
      setTimeout(() => {
        if (context?.game && map.key === floor && table?.id === scope && !battle.round && !document.hidden) {
          speechBubbles.say(actorId,lines,{name});
        }
      },2700);
    }
    scheduleHubAmbience();
  }, 4500);
}
let localChat;
let revealHudTimer = 0;

function openReactionPause(event, resume, showChoices) {
  const choices = () => manualReactionOptions(battle, event, {canControl, map});
  const render = (message = '') => {
    const options = choices();
    const rows = options.map(option =>
      `<button type="button" class="dice-reaction-choice" data-reaction-id="${escape(option.id)}">` +
      `<strong>${escape(option.actorName)}</strong> · ${escape(option.name)}` +
      (option.level ? ` <span class="dice-reaction-slot">slot ${option.slot}</span>` : '') +
      `<small>${escape(option.note)}</small></button>`
    ).join('');
    showChoices(
      `<div class="dice-reaction-menu">` +
      `<p>${escape(message || 'Choose a reaction, then combat continues.')}</p>` +
      (rows || '<p class="dice-reaction-empty">No reactions available right now.</p>') +
      `<button type="button" class="dice-reaction-continue">Continue without reacting</button>` +
      `</div>`
    );
    const panel = document.querySelector('.dice-reaction-panel');
    panel?.querySelector('.dice-reaction-continue')?.addEventListener('click', () => {
      reactionPause = null;
      resume();
    }, {once: true});
    for (const button of panel?.querySelectorAll('.dice-reaction-choice') ?? []) {
      button.addEventListener('click', () => {
        const option = options.find(entry => entry.id === button.dataset.reactionId);
        if (!option) return;
        interact(() => {
          const result = resolveManualReaction(battle, option, event, {map});
          if (result.needsTarget) {
            status = result.message;
            throw new Error(result.message);
          }
          status = result.message;
        }).then(() => {
          reactionPause = null;
          resume();
          if (root() && context?.game) redraw();
        }).catch(() => {
          render(status || 'That reaction could not be used.');
        });
      }, {once: true});
    }
  };
  reactionPause = {event, resume};
  render();
}

document.addEventListener('wayfarer:chat-roll', event => {
  combatCues.ingestChatRoll(event.detail);
});
const floatingPanels = createFloatingPanels();
const healthPresentation = createHealthPresentation();
function combatPresentationScope(party=adventureViewerParty()) {
  return table ? JSON.stringify([table.id,map.key,party]) : battle;
}
function resetCombatPresentation() {
  combatCues.reset();
  healthPresentation.reset();
}
function displayedActor(actor,options) {
  const committed = table?.writing && table.state?.battle?.actors.find(entry => entry.id === actor?.id);
  return healthPresentation.actor(committed ? { ...actor, hp: committed.hp, maxHp: committed.maxHp, tempHp: committed.tempHp, dead: committed.dead, prone: committed.prone } : actor,options);
}
function prepareHealth() {
  if (!context?.game) { healthPresentation.reset(); return; }
  const state=table?.state?.battle ?? battle;
  const party=adventureViewerParty();
  healthPresentation.sync(combatPresentationScope(party),state.actionEvents ?? state.monsterEvents,
    event=>adventureEventVisible(event,party));
}
let hoverFrame;
const tokenHover = createTokenHover(id => {
  if(!animatedBoard || animatedBoard.camera!==camera || !context?.game)return;
  animatedBoard.options.hovered=id;
  if(hoverFrame!=null)return;
  hoverFrame=requestAnimationFrame(()=>{
    hoverFrame=null;
    if(animatedBoard?.camera===camera && camera && context?.game)paintAnimationFrame();
    syncAimCursor(root()?.querySelector("#play-grid"));
  });
});
let animatedBoard;
const movingFog = createMovingFog();
const boardEffects=createBoardEffects(()=>{
  if(camera&&animatedBoard?.camera===camera&&context?.game) paintAnimationFrame();
});
let lightTimer=null;
function syncLightFlicker(battle,map){
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce), (pointer: coarse)');
  const on=context?.game&&!motion?.matches&&document.visibilityState==='visible'&&
    sceneLightSources(battle,map).some(light=>light.flicker);
  if(!on){clearTimeout(lightTimer);lightTimer=null;return;}
  if(lightTimer!=null)return;
  lightTimer=setTimeout(()=>{
    lightTimer=null;
    if(!context?.game||document.visibilityState!=='visible'||motion?.matches)return;
    if(animatedBoard?.camera===camera&&animatedBoard?.drawingMap.key===map.key) paintAnimationFrame();
    if(animatedBoard)syncLightFlicker(animatedBoard.state,animatedBoard.drawingMap);
  },160);
}
let voiceSyncFrame = 0;
let animationPaintFrame = 0;
function paintAnimationFrame() {
  if (animationPaintFrame || boardPaintFrame || softRedrawFrame) return;
  animationPaintFrame=requestAnimationFrame(()=>{
    animationPaintFrame=0;
    if (context?.game) drawAnimationFrame();
  });
}
function drawAnimationFrame() {
  if (animatedBoard && animatedBoard.camera === camera && context?.game) {
    const { state, options } = animatedBoard;
    const fog = options.fog && (movingFog.active || state.actors.some(actor => actor.side === "party" && tokenMotion.moving(actor.id)))
      ? sampleBoardFog() : options.fog;
    if (fog !== options.fog) paintBoard(fog);
    else camera.repaint();
  } else paintBoard();
  // Voice proximity does not need 60fps DOM during token slides — positions only.
  if (table?.voice && !voiceSyncFrame) {
    voiceSyncFrame = requestAnimationFrame(() => {
      voiceSyncFrame = 0;
      table?.voice?.syncPositions?.({battle, map, tokenPositions: tokenMotion.positions, selected: selectedId});
    });
  }
}
let stepVariant=0;
const tokenMotion = createTokenMotion(steps=>{
  paintAnimationFrame();
  if(steps?.length)playFootsteps(steps);
});

function playFootsteps(steps){
  if(!context?.game||document.hidden)return;
  const listener=viewerSceneActor();
  if(!occupiesListeningPosition(listener))return;
  const here=tokenMotion.positions.get(listener.id)??listener;
  const view=animatedBoard?.drawingMap.key===map.key?animatedBoard.options:null;
  for(const {actor:id,point} of steps){
    const actor=battle.actors.find(entry=>entry.id===id);
    if(!actor||!onViewerFloor(actor)||altitudeOf(actor)>0||isSpectralSummon(actor))continue;
    const own=id===listener.id,ally=sameParty(actor,listener),hidden=condition(actor,'Hidden')||condition(actor,'Invisible');
    const x=Math.round(point.x),y=Math.round(point.y),sight=view?.fog?.visible;
    if(!own&&(!view?.visible?.has(id)||!ally&&(hidden||sight&&!sight.has(keyAt(x,y)))))continue;
    const volume=foleyLevel(here,point,6)*(hidden ? .19 : own ? .56 : .36);
    if(volume<.025)continue;
    const water=['water','deep'].includes(battle.terrain?.[keyAt(x,y)])||
      map.module==='WDMM'&&regionAt(map,...cellCenter(map,{x,y}))?.id===SLANTED_AREA;
    const timber=map.module==='YPHub'&&!isWild(map)&&map.key!==YP_CELLAR&&map.key!==YP_ROOF&&!isYpOutdoorCell(map,x,y);
    const clips=FOOTSTEPS[water?'water':timber?'wood':'stone'];
    void playSound(clips[stepVariant++%clips.length],{volume,rate:.94+Math.random()*.12});
  }
}

function occupiesListeningPosition(actor){
  return actor&&onViewerFloor(actor)&&occupies(actor)&&!condition(actor,'Deafened');
}

function playDoorFoley(event,state,sight){
  if(event.kind!=='door'||document.hidden||event.sceneKey&&event.sceneKey!==map.key)return;
  const listener=viewerSceneActor();
  if(!occupiesListeningPosition(listener))return;
  const source=state.actors.find(actor=>actor.id===event.actor);
  if(event.quiet&&(!source||source.id!==listener.id&&!sameParty(source,listener)))return;
  const door=event.doorId&&getWallData(map,state)?.doors?.find(entry=>entry.id===event.doorId);
  const point=door?{x:(door.x1+door.x2)/2-.5,y:(door.y1+door.y2)/2-.5}:event;
  if(sight&&!(door?doorInVision(door,sight):sight.has(keyAt(event.x,event.y))))return;
  const from=tokenMotion.positions.get(listener.id)??listener;
  const volume=foleyLevel(from,point,event.quiet?3:8)*(event.quiet ? .25 : .8);
  if(volume>.025)void playSound(doorCue(event),{volume,rate:event.opening===false?.93:1});
}
let queuedMove = null;
const controllerKey = "wayfarer-player-v1";
let controller = globalThis.crypto.randomUUID();
try {
  controller = localStorage.getItem(controllerKey) || controller;
  localStorage.setItem(controllerKey, controller);
} catch { }
let rooms = knownRooms(), roomsLoading = false, roomsError = '', roomListRequest = 0, deletingRoom = '';
const roomDraft = { name: '', username: '', prepared: false, party: null, adventure: 'training' };
let spawnNameDraft = 'Party 1 start';
let selectedSpawnId = '';
async function refreshRooms() {
  const request = ++roomListRequest; rooms = knownRooms(); roomsLoading = true; roomsError = '';
  try {
    const response = await listRooms(controller);
    if (request !== roomListRequest) return;
    rooms = rememberRooms(response.rooms, { authoritative: true });
    if (context?.hubEntry && rememberedHubSession() &&
        !rooms.some(entry=>entry.id===rememberedHubSession())) rememberedHubSession(null);
  } catch (error) {
    if (request === roomListRequest) roomsError = 'Saved rooms are temporarily unavailable. ' + (rooms.length ? 'You can still open a remembered room.' : 'Try again shortly.');
  } finally {
    if (request === roomListRequest) { roomsLoading = false; if (context && !context.game && root()) redraw(); }
  }
}
function roomNameDefault() {
  const name = (roomDraft.adventure === CUSTOM && map.module === CUSTOM ? map.title : null) ?? context?.adventures.find(entry => entry.id === roomDraft.adventure)?.name ?? (roomDraft.adventure === "training" ? trainingMap.title : roomDraft.adventure === "YPHub" ? "Yawning Portal" : roomDraft.adventure);
  return (name + ' · Room ' + (rooms.filter(room => room.adventure === roomDraft.adventure).length + 1)).slice(0, 80);
}
function preferredCharacterId() {
  const id = context?.preferredCharacter;
  return id && context.characters.some((character) => character.id === id) ? id : null;
}
/** Default starting party: only the preferred character when set; otherwise the first sheet. */
function defaultPartyIds() {
  const preferred = preferredCharacterId();
  if (preferred) return [preferred];
  const first = context.characters[0]?.id;
  return first ? [first] : [];
}
function charactersForParty(ids) {
  const preferred = preferredCharacterId();
  const chosen = context.characters.filter((character) => ids.has(character.id));
  if (!preferred) return chosen;
  return [
    ...chosen.filter((character) => character.id === preferred),
    ...chosen.filter((character) => character.id !== preferred),
  ];
}
function preferredPartyActor(actors = battle.actors) {
  const preferred = preferredCharacterId();
  const party = actors.filter((actor) => actor.side === "party" && actorIsUp(actor) && !actor.kennelAlly);
  if (preferred) {
    const match = party.find((actor) => actor.id === "party:" + preferred && canControl(actor));
    if (match) return match;
  }
  return party.find((actor) => canControl(actor)) ?? party[0] ?? null;
}
function rememberPreferredFromActor(actor) {
  const id = actor?.id?.startsWith("party:") ? actor.id.slice(6) : "";
  if (!id || !context?.characters.some((character) => character.id === id)) return;
  context.preferredCharacter = id;
  document.dispatchEvent(new CustomEvent("wayfarer:prefer-character", { detail: { id } }));
}
function adventureLevelLabel(entry) {
  const range = entry?.level;
  if (!range?.start) return "";
  return range.end && range.end !== range.start
    ? `Levels ${range.start}–${range.end}`
    : `Level ${range.start}${range.end ? "" : "+"}`;
}
function adventureBriefing(selected) {
  const id = roomDraft.adventure;
  const party = context.characters.filter((character) => selected.has(character.id)).map((record) => enrichCharacter(record));
  const partyLevels = party.map((character) => Number(character.level)).filter((level) => Number.isFinite(level));
  const partyLine = partyLevels.length
    ? `Your party · ${partyLevels.length === 1 ? `level ${partyLevels[0]}` : `levels ${Math.min(...partyLevels)}–${Math.max(...partyLevels)}`}`
    : "No starting characters selected yet";

  if (id === "YPHub" || context?.hubEntry) {
    return `<aside class="adventure-brief" aria-label="Adventure details">
      <div class="adventure-brief-main">
        <strong>Choose a tavern</strong>
        <p>Plan a delve at Driftwood, or visit the well to Undermountain at the Yawning Portal.</p>
      </div>
      <ul class="adventure-brief-facts">
        <li><span>Recommended</span><b>Any level</b></li>
        <li><span>Style</span><b>Social hub</b></li>
        <li><span>Party</span><b>${escape(partyLine)}</b></li>
      </ul>
    </aside>`;
  }
  if (id === "training") {
    return `<aside class="adventure-brief" aria-label="Adventure details">
      <div class="adventure-brief-main">
        <strong>Wayfarer practice yard</strong>
        <p>A safe map for testing movement, combat, and sheets. Includes a ready-to-play character if you start empty.</p>
      </div>
      <ul class="adventure-brief-facts">
        <li><span>Recommended</span><b>Any level</b></li>
        <li><span>Style</span><b>Practice</b></li>
        <li><span>Party</span><b>${escape(partyLine)}</b></li>
      </ul>
    </aside>`;
  }

  const entry = context.adventures.find((adventure) => adventure.id === id);
  if (!entry) {
    const [title, note] = id === CUSTOM ? ["Your own dungeon", "A map you painted in the dungeon builder."] : [id, "Attach your 5etools archive to load this module’s maps and room notes."];
    return `<aside class="adventure-brief" aria-label="Adventure details">
      <div class="adventure-brief-main"><strong>${escape(title)}</strong><p>${escape(note)}</p></div>
      <ul class="adventure-brief-facts"><li><span>Party</span><b>${escape(partyLine)}</b></li></ul>
    </aside>`;
  }

  const levelLabel = adventureLevelLabel(entry) || "Levels vary";
  const squareMaps = (entry.maps ?? []).filter((item) => item.grid === "square" && !item.player).length;
  const facts = [
    ["Recommended", levelLabel],
    entry.storyline ? ["Series", entry.storyline] : null,
    entry.source ? ["Source", entry.source] : null,
    entry.chapters?.length ? ["Chapters", String(entry.chapters.length)] : null,
    squareMaps ? ["Square maps", String(squareMaps)] : null,
    ["Party", partyLine],
  ].filter(Boolean);

  let fit = "";
  const start = entry.level?.start, end = entry.level?.end ?? entry.level?.start;
  if (start && partyLevels.length) {
    const low = Math.min(...partyLevels), high = Math.max(...partyLevels);
    if (high < start) fit = `Your party is below the recommended band (level ${start}${end && end !== start ? "–" + end : ""}).`;
    else if (low > end) fit = `Your party is above the recommended band (level ${start}${end && end !== start ? "–" + end : ""}).`;
    else if (low < start || high > end) fit = `Some characters sit outside the recommended band (level ${start}${end && end !== start ? "–" + end : ""}).`;
    else fit = `Fits the recommended level band.`;
  }

  return `<aside class="adventure-brief" aria-label="Adventure details">
    <div class="adventure-brief-main">
      <strong>${escape(entry.name)}</strong>
      <p>${escape([entry.author, entry.published?.slice(0, 4)].filter(Boolean).join(" · ") || "Published 5e adventure module.")}</p>
      ${fit ? `<p class="adventure-brief-fit">${escape(fit)}</p>` : ""}
    </div>
    <ul class="adventure-brief-facts">${facts.map(([label, value]) =>
      `<li><span>${escape(label)}</span><b>${escape(value)}</b></li>`).join("")}</ul>
  </aside>`;
}
function roomCreationForm(moduleOptions, ready) {
  const selected = roomDraft.party ?? new Set(defaultPartyIds());
  const preferred = preferredCharacterId();
  const searchParty=longChoiceList(context.characters.length)&&!roomDraft.prepared;
  return `<form id="create-room-form" class="room-create-form">
    <div class="play-field-row">
      ${field("Adventure","play-module",moduleOptions,pending?"disabled":"")}
      ${roomDraft.adventure!=="training"&&ready?field("Starting map","play-map",maps.map(entry=>option(entry.key,entry.title,map.key===entry.key)),pending?"disabled":""):""}
    </div>
    ${adventureBriefing(selected)}
    ${!isBuiltinModule(roomDraft.adventure)&&!hasArchive()?archivePanel():""}
    <div class="play-field-row">${input('Room name', 'new-room-name', roomDraft.name || roomNameDefault(), 'text', 'required maxlength="80"')}
      ${input('Your username', 'new-room-username', roomDraft.username || rememberedUsername(), 'text', 'required maxlength="24" autocomplete="nickname"')}</div>
    <p class="play-hint"><a class="text-link" href="#dungeon-builder">${roomDraft.adventure===CUSTOM?"Edit your dungeons in the builder":"Or paint your own dungeon in the builder"}</a></p>
    <div class="room-party-guidance"><p>You can add more characters in the room after you arrive.</p><button type="button" class="button outline small" data-action="upload">Import character sheets</button></div>
    <label class="room-prepared"><input id="new-room-dm" type="checkbox" ${roomDraft.dm ? 'checked' : ''}> I’ll be the DM: I run the monsters and see the whole map</label>
    <label class="room-prepared"><input id="new-room-private" type="checkbox" ${roomDraft.private ? 'checked' : ''}> Private room: friends can’t join it from their Friends page</label>
    ${roomDraft.dm ? `<label class="room-prepared"><input id="new-room-table" type="checkbox" ${roomDraft.atTable ? 'checked' : ''}> We’re playing in person: table mode (you keep initiative and HP, players roll their own dice)</label><p class="play-hint">Players add their own characters when they join.</p>` : context.characters.length ? `<fieldset class="room-party-picker"${searchParty?' data-choice-picker="starting-party"':''}${roomDraft.prepared?' disabled':''}>
      <legend>Starting party <span class="room-party-count">${selected.size} selected</span><span class="room-party-limit">· up to ${MAX_PARTY_SIZE}</span></legend>
      ${searchParty?choiceToolbar('Characters')+choiceFeedback:''}
      <div class="room-party-grid" data-choice-list>${context.characters.map((record, index) => {
        const character = enrichCharacter(record);
        const checked = selected.has(character.id);
        const isDefault = preferred === character.id;
        const profile = characterProfile(character);
        const level = character.level != null ? 'Level ' + text(character.level) : '';
        const meta = [profile, level].filter(Boolean).join(' · ');
        return `<label class="room-party-tile${checked?' is-selected':''}${isDefault?' is-default':''}" data-choice-name="${escape(character.name)}" data-choice-search-text="${escape(meta)}">
          <input type="checkbox" class="sr-only" name="room-character" value="${escape(character.id)}" ${checked?'checked':''} ${roomDraft.prepared?'disabled':''}>
          <span class="avatar${character.tokenImage?' has-photo':` tone-${index%4}`}" aria-hidden="true">${tokenPortrait(initials(character.name),character.tokenImage)}</span>
          <span class="room-party-copy"><strong>${escape(character.name)}</strong>${meta?`<small>${meta}</small>`:''}${isDefault?'<small class="room-party-default">Default</small>':''}</span>
          <span class="room-party-mark" aria-hidden="true">${icon('check',15)}</span>
        </label>`;
      }).join('')}</div>
    </fieldset>` :
      (roomDraft.adventure==='training'&&!roomDraft.dm?'<p class="play-hint">The practice yard includes a ready-to-play character.</p>':'')}
    ${roomDraft.prepared?'<p class="play-hint">The room will use your prepared encounter and its party.</p>':''}
    <div class="play-action-row"><button type="submit" class="button primary small" ${pending || !ready || sceneJobs.has(battle) ? 'disabled' : ''}>${pending ? 'Preparing room…' : 'Create room'}</button>
      <span class="play-hint">${ready?"Saves automatically":""}</span></div>
    <p class="room-create-status" role="status">${escape(status || tableMessage)}</p>
  </form>`;
}
async function createAdventureRoom() {
  if (pending || table || !context?.newRoom || map.module!==roomDraft.adventure || (!isBuiltinModule(map.module)&&!hasArchive())) return;
  if (roomDraft.adventure === "YPHub") { location.hash = "#hub"; return; }
  const name = (roomDraft.name || roomNameDefault()).normalize('NFKC').trim(), username = (roomDraft.username || rememberedUsername()).normalize('NFKC').trim();
  if (!name || name.length > 80 || !username || username.length > 24) { status = 'Enter a room name and a username.'; redraw(); return; }
  const characters = roomDraft.dm ? [] : charactersForParty(roomDraft.party ?? new Set(defaultPartyIds()));
  if (!roomDraft.prepared && characters.length > MAX_PARTY_SIZE) { status = `Choose up to ${MAX_PARTY_SIZE} starting characters.`; redraw(); return; }
  const previous = { battle, selectedId, room, tool, category,previewState }, route = location.hash;
  const fresh = roomDraft.prepared ? structuredClone(battle) : newBattle();
  fresh.authoredLighting=true;
  if (!roomDraft.prepared && map.module === 'training') fresh.actors = trainingActors().filter(actor => !characters.length && !roomDraft.dm || actor.side !== 'party');
  delete fresh.controllers;
  if (roomDraft.dm) fresh.dm = 'solo'; else delete fresh.dm;
  if (roomDraft.dm && roomDraft.atTable) setTableMode(fresh, true); else delete fresh.tracker;
  if(!roomDraft.prepared)previewState=null;
  if (map.module === CUSTOM && !roomDraft.prepared) {
    const [x, y] = map.pixel.start[0] ? map.pixel.start[0] : [0, 0];
    createSpawnMarker(fresh, {x, y, name: "Party arrival"});
  }
  battle = fresh; selectedId = ''; pending = true; status = ''; redraw();
  try {
    if (map.module === CUSTOM && !roomDraft.prepared) await furnishBuilderRoom(characters);
    await launchGame({ roomName: name, username, roomKind: "campaign" }, characters);
    roomDraft.name = ''; roomDraft.prepared = false; rooms = knownRooms();
  } catch (error) { if (location.hash === route) status = error.message; }
  finally {
    if (battle === fresh) ({ battle, selectedId, room, tool, category,previewState } = previous);
    pending = false; if (context && !context.game && root()) redraw();
  }
}

/** null | "fresh" (extra real tavern) | "test" (admin throwaway). */
let hubCreateMode = null;
let requestedTavernEntry = null;
function openTavern(id, destination) {
  if (!sessionCode(id)) return;
  requestedTavernEntry = {id, destination};
  location.hash = sessionHash(id);
}

function tavernEntryButtons({resumeId, disabled = false} = {}) {
  return TAVERN_ENTRANCES.map(({id,name}, index) => `<button type="${resumeId ? "button" : "submit"}"
    class="button ${index ? "outline" : "primary"}" ${resumeId ? `data-play="enter-saved-tavern" data-room="${escape(resumeId)}" data-id="${id}"` : `name="tavern" value="${id}"`}
    ${disabled ? "disabled" : ""}>Enter ${id === "yawning-portal" ? "the " : ""}${name}</button>`).join("");
}
function hubPartyLine(entry) {
  return Array.isArray(entry?.party) && entry.party.length ? entry.party.join(" · ") : "No characters yet";
}
function hubEntryPage() {
  const selected = roomDraft.party ?? new Set(defaultPartyIds());
  const savedHubs = rooms.filter(entry => entry.kind === "hub" || entry.adventure === "YPHub");
  const remembered = rememberedHubSession();
  const resume = savedHubs.find(entry => entry.id === remembered) ?? savedHubs[0] ?? null;
  const resumeId = resume?.id ?? remembered;
  const others = savedHubs.filter(entry => entry.id !== resumeId);
  const admin = accountState().betaAdmin;
  if (resumeId && !hubCreateMode) return `<section class="room-setup hub-entry">
    <header class="play-header"><div><h1>Taverns</h1><p>Choose where to meet your party.</p></div></header>
    <div class="hub-resume">
      <p class="hub-resume-party">${escape(resume ? hubPartyLine(resume) : "Your tavern")}</p>
      <p class="hub-resume-meta">${resume ? `Last visited ${escape(roomActivityLabel(resume))}` : "Continue your saved session"}</p>
      <div class="play-action-row hub-resume-actions">
        ${tavernEntryButtons({resumeId})}
        <a class="button outline" href="${sessionHash(resumeId)}">Resume where you left off</a>
        <a class="button outline" href="#play">Adventure rooms</a>
        ${admin ? '<button class="button outline" data-play="hub-fresh-setup">New tavern</button>' : ""}
        ${admin ? '<button class="button outline" data-play="hub-test-setup">Create a test tavern</button>' : ""}
      </div>
      ${resume?.canDelete ? privacyToggle(resume.id,resume.private,hubPartyLine(resume)) : ""}
    </div>
    ${others.length ? `<details class="hub-other-taverns">
      <summary>Other taverns <span>${others.length}</span></summary>
      <div class="room-grid hub-tavern-grid">${others.map(entry => `<article class="adventure-room hub-tavern" data-room="${escape(entry.id)}">
        <h2>${escape(hubPartyLine(entry))}</h2>
        <div class="room-card-bottom"><small>Last visited ${escape(roomActivityLabel(entry))}</small>
          <a class="button outline small" href="${sessionHash(entry.id)}" aria-label="Open tavern with ${escape(hubPartyLine(entry))}">Open</a></div>
        ${entry.canDelete ? privacyToggle(entry.id,entry.private,hubPartyLine(entry)) : ""}
        ${entry.canDelete ? `<button type="button" class="room-delete" data-play="delete-room" data-id="${escape(entry.id)}" aria-label="Delete tavern" ${deletingRoom ? "disabled" : ""}>${deletingRoom === entry.id ? "Deleting…" : "Delete tavern"}</button>` : `<button type="button" class="room-delete" data-play="forget-hub" data-id="${escape(entry.id)}" aria-label="Forget tavern">Forget</button>`}
      </article>`).join("")}</div>
    </details>` : ""}
    <p class="room-list-status" role="status">${escape(roomsError || (roomsLoading ? "Checking saved taverns…" : ""))}</p>
  </section>`;
  return `<section id="hub-entry" class="room-setup hub-entry">
    <header class="play-header"><div><h1>Taverns</h1>
      <p>${hubCreateMode === "fresh"
        ? "Start another tavern session with a fresh party. Your home tavern stays available to re-enter."
        : hubCreateMode === "test"
          ? "Spin up a throwaway test tavern. Your home tavern stays available to re-enter."
          : "Bring your party to Driftwood Tavern or the Yawning Portal."}</p></div>
      ${hubCreateMode ? '<button type="button" class="text-link" data-play="hub-cancel-setup">Back to resume</button>' : '<a class="text-link" href="#play">Adventure rooms</a>'}</header>
    <form id="enter-hub-form" class="room-create-form">
      ${adventureBriefing(selected)}
      <div class="play-field-row">${input("Your username", "hub-username", roomDraft.username || rememberedUsername(), "text", 'required maxlength="24" autocomplete="nickname"')}</div>
      <div class="room-party-guidance"><p>Bring up to ${MAX_PARTY_SIZE} characters into the tavern. Depart later opens a campaign room with this party.</p>
        <button type="button" class="button outline small" data-action="upload">Import character sheets</button></div>
      ${context.characters.length ? `<fieldset class="room-party-picker"${longChoiceList(context.characters.length)?' data-choice-picker="tavern-party"':''}>
        <legend>Party at the tavern <span class="room-party-count">${selected.size} selected</span><span class="room-party-limit">· up to ${MAX_PARTY_SIZE}</span></legend>
        ${longChoiceList(context.characters.length)?choiceToolbar('Characters')+choiceFeedback:''}
        <div class="room-party-grid" data-choice-list>${context.characters.map((record, index) => {
          const character = enrichCharacter(record);
          const checked = selected.has(character.id);
          const isDefault = preferredCharacterId() === character.id;
          const profile = characterProfile(character);
          const level = character.level != null ? "Level " + text(character.level) : "";
          const meta = [profile, level].filter(Boolean).join(" · ");
          return `<label class="room-party-tile${checked ? " is-selected" : ""}${isDefault ? " is-default" : ""}" data-choice-name="${escape(character.name)}" data-choice-search-text="${escape(meta)}">
            <input type="checkbox" class="sr-only" name="room-character" value="${escape(character.id)}" ${checked ? "checked" : ""}>
            <span class="avatar${character.tokenImage ? " has-photo" : ` tone-${index % 4}`}" aria-hidden="true">${tokenPortrait(initials(character.name), character.tokenImage)}</span>
            <span class="room-party-copy"><strong>${escape(character.name)}</strong>${meta ? `<small>${meta}</small>` : ""}${isDefault ? '<small class="room-party-default">Default</small>' : ""}</span>
            <span class="room-party-mark" aria-hidden="true">${icon("check", 15)}</span>
          </label>`;
        }).join("")}</div>
      </fieldset>` : '<p class="play-hint">Import or create a character before entering the tavern.</p>'}
      <div class="play-action-row">
        ${tavernEntryButtons({disabled:pending || roomsLoading || Boolean(roomsError) || !context.characters.length})}
        ${resumeId ? `<button type="button" class="button outline small" data-play="hub-cancel-setup">Back</button>` : ""}
        ${resumeId && !hubCreateMode ? `<a class="button outline small" href="${sessionHash(resumeId)}">Resume last hub</a>` : ""}
      </div>
      <p class="room-create-status" role="status">${escape(status || roomsError || tableMessage)}</p>
    </form>
  </section>`;
}

async function enterHubSession(destination) {
  if (pending || table || roomsLoading || roomsError || !context?.hubEntry) return;
  const entry=tavernEntrance(destination);
  if (!entry) return;
  if (!hubCreateMode) {
    const remembered = rememberedHubSession();
    const existing = rooms.find(entry => entry.id === remembered && entry.kind === "hub") ??
      rooms.find(entry=>entry.kind==="hub" || entry.adventure==="YPHub");
    if (existing || remembered) { openTavern(existing?.id ?? remembered,destination); return; }
  }
  const username = (roomDraft.username || rememberedUsername()).normalize("NFKC").trim();
  if (!username || username.length > 24) { status = "Enter a username."; redraw(); return; }
  const characters = charactersForParty(roomDraft.party ?? new Set(defaultPartyIds()));
  if (!characters.length) { status = "Choose at least one character."; redraw(); return; }
  if (characters.length > MAX_PARTY_SIZE) { status = `Choose up to ${MAX_PARTY_SIZE} characters.`; redraw(); return; }
  const previous = { battle, selectedId, room, tool, category, previewState, map }, route = location.hash;
  map = entry.map;
  moduleId = "YPHub";
  const fresh = newBattle();
  fresh.authoredLighting=true;
  delete fresh.controllers;
  previewState = null;
  battle = fresh;
  selectedId = "";
  pending = true;
  status = "";
  redraw();
  try {
    await launchGame({ roomName: entry.name, username, roomKind: "hub", tavern: entry }, characters);
  } catch (error) {
    if (location.hash === route) {
      const timedOut = error?.name === "TimeoutError" || /signal timed out|aborted|timeout/i.test(error?.message || "");
      status = timedOut
        ? "Opening the tavern took too long. Check your connection and try again."
        : (error.message || "Could not open the tavern.");
    }
  } finally {
    if (battle === fresh) ({ battle, selectedId, room, tool, category, previewState, map } = previous);
    pending = false;
    if (context && !context.game && root()) redraw();
  }
}

function clearMissingRoomToken(actor,sheet) {
  const hash = actor.tokenImage;
  delete actor.tokenImage;
  if (sheet && sheet.tokenImage === hash) delete sheet.tokenImage;
}

async function copyRoomToken(fromRoom,toRoom,actor,sheet) {
  if (!actor.tokenImage) return;
  const blob = await sharedTokenBlob(fromRoom,actor.tokenImage);
  if (blob) await uploadSessionToken(toRoom,actor.tokenImage,blob);
  else clearMissingRoomToken(actor,sheet);
}

/** Copy party vitals/loot and hub quest flags from the campaign session into the hub session. */
async function syncHubFromCampaign(hubId, campaignId, campaignState, campaignRevision) {
  if (!hubId || !campaignState?.battle) return;
  const campaignHub = campaignState.battle.story?.hub;
  const campaignParty = (campaignState.battle.actors ?? []).filter((actor) => actor.side === "party" && !actor.removedByHost);
  for (let attempt = 0; attempt < 2; attempt++) {
    const snapshot = await retryRoomRequest(()=>readSession(hubId));
    const hubState = structuredClone(snapshot.state);
    hubState.battle ??= { actors: [] };
    hubState.battle.story ??= {};
    const delveSettlements=[];
    if (campaignState.room?.adventure === "Delve") {
      let recorded = false;
      for (const partyId of campaignState.room.expeditionPartyIds ?? [DEFAULT_PARTY_ID]) {
        if (saveDelveResult(hubState.battle,partyId,campaignId,delveResult(campaignState.battle))) {
          const rests=campaignState.battle.rest;
          ((hubState.battle.rest??={}).shortUsedByParty??={})[partyId]=rests?.shortUsedByParty?.[partyId] ?? rests?.shortUsed ?? 0;
          recorded=true;delveSettlements.push(partyId);
        }
      }
      if (delveResult(campaignState.battle) && !recorded) return;
    }
    if (campaignHub) {
      for (const partyId of campaignState.room?.expeditionPartyIds ?? [DEFAULT_PARTY_ID]) {
        Object.assign(hubPartyQuest(hubState.battle, partyId), campaignHub);
      }
    }
    if (expeditionParties(hubState.battle).length <= 1 && Array.isArray(campaignState.battle.story?.discoveries)) {
      hubState.battle.story.discoveries ??= [];
      for (const entry of campaignState.battle.story.discoveries) {
        if (entry?.key && !hubState.battle.story.discoveries.some((item) => item.key === entry.key)) {
          hubState.battle.story.discoveries.push(structuredClone(entry));
        }
      }
    }
    const hubMap = hubState.currentMap ?? snapshot.map;
    for (const member of campaignParty) {
      if (!member.replacementFor || campaignState.battle.controllers?.[member.id] !== controller ||
          hubState.battle.actors.some(actor=>actor.id===member.id)) continue;
      const fallen = hubState.battle.actors.find(actor=>actor.id===member.replacementFor);
      const corpse = campaignParty.find(actor=>actor.id===member.replacementFor && actor.dead);
      if (!fallen || !corpse || hubState.battle.controllers?.[fallen.id] !== controller) continue;
      const replacement = {...structuredClone(member),hp:Math.max(1,member.hp),dead:false};
      const sheet = structuredClone(campaignState.battle.sheets?.[member.id]);
      await copyRoomToken(campaignId,hubId,replacement,sheet);
      Object.assign(fallen,{dead:true,hp:0,x:null,y:null,fallenController:controller});
      // A joint expedition uses a combined party internally. Keep the original tavern seat.
      replacement.partyId = actorPartyId(fallen);
      replaceFallenCharacter(hubState.battle,hubMap,fallen.id,replacement,{controller});
      if (sheet) (hubState.battle.sheets ??= {})[member.id] = sheet;
    }
    for (const member of campaignParty) {
      const hubMember = (hubState.battle.actors ?? []).find((actor) => actor.id === member.id && actor.side === "party");
      if (!hubMember) continue;
      if (member.dead && hubMember.resurrectedAt > (member.defeatedAt ?? 0)) continue;
      if (member.dead && !hubMember.dead) {
        hubMember.dead = true;
        hubMember.hp = 0;
        hubMember.x = hubMember.y = null;
      }
      if (hubMember.dead && !member.dead) {
        if (!member.resurrectedAt || member.resurrectedAt <= (hubMember.defeatedAt ?? 0) ||
            campaignState.battle.controllers?.[member.id] !== controller || hubState.battle.controllers?.[member.id] !== controller) continue;
        resurrectFallenCharacter(hubState.battle,hubMap,hubMember.id,{controller});
      }
      if (campaignState.room?.hubSession === hubId || campaignState.battle.controllers?.[member.id] === controller &&
          hubState.battle.controllers?.[member.id] === controller) {
        recordTavernReturnHealth(hubMember,member,campaignId,campaignRevision);
        recordTavernReturnResources(hubMember,member,campaignId,campaignRevision);
      }
      // Keep purchases made by players already back at the tavern when others return later.
      if (hubMember.tavernCheckpoint?.campaignId === campaignId &&
          hubMember.tavernUpdate !== hubMember.tavernCheckpoint.update &&
          hubMember.tavernUpdate !== member.tavernUpdate) continue;
      hubMember.tavernCheckpoint = {
        campaignId, update:member.tavernUpdate, fingerprint:await tavernSupplyFingerprint(member),
      };
      if (member.tavernUpdate) hubMember.tavernUpdate = member.tavernUpdate;
      else delete hubMember.tavernUpdate;
      // Items, gold and XP travel through the character record. Older rooms still need a direct copy.
      const synced = member.economyBase && hubMember.economyBase;
      for (const key of [...(synced ? [] : ["items", "potions", "currency", "xp", "earnedXp", "journal"]), "dead", "defeatedAt", "resurrectedAt"]) {
        if (member[key] !== undefined) hubMember[key] = structuredClone(member[key]);
      }
    }
    if (campaignState.room?.adventure === "WDMM") {
      for (const member of campaignParty) {
        if (!member.undermountainAscent || campaignState.battle.controllers?.[member.id]!==controller ||
            hubState.battle.controllers?.[member.id]!==controller) continue;
        const hubMember = hubState.battle.actors.find(actor=>actor.id===member.id);
        if (hubMember) collectWellAscent(hubState.battle,hubMember,member.undermountainAscent);
      }
    }
    for (const partyId of delveSettlements)creditDelvePayout(hubState.battle,partyId,campaignState.battle.story.delveRun?.payout);
    hubState.room = { ...(hubState.room ?? {}), updatedAt: Date.now() };
    const result = await retryRoomRequest(()=>writeSession(hubId,snapshot.revision,hubState,controller));
    if (!result.state) return;
  }
  throw new Error("The tavern changed while saving. Try returning again.");
}

/** Apply supplies collected since a character returned to the tavern. */
async function replenishExpedition(snapshot, hubBattle, hubId, campaignId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const state = snapshot.state;
    let changed = false;
    for (const member of hubBattle.actors) {
      if (!member.replacementFor || hubBattle.controllers?.[member.id] !== controller ||
          !actorIsUp(member) || state.battle.actors.some(actor => actor.id === member.id)) continue;
      const former = state.battle.actors.find(actor => actor.id === member.replacementFor && actor.dead);
      if (!former || state.battle.controllers?.[former.id] !== controller) continue;
      const replacement = structuredClone(member);
      const sheet = structuredClone(hubBattle.sheets?.[member.id]);
      await retryRoomRequest(()=>copyRoomToken(hubId,campaignId,replacement,sheet));
      replaceFallenCharacter(state.battle,state.currentMap ?? snapshot.map,former.id,replacement,{controller});
      if (sheet) (state.battle.sheets ??= {})[member.id] = sheet;
      changed = true;
    }
    const controlled = state.battle.actors.filter(actor => state.battle.controllers?.[actor.id] === controller);
    for (const actor of controlled) {
      const hubActor = hubBattle.actors.find(member => member.id === actor.id && hubBattle.controllers?.[member.id] === controller);
      if (actor.dead && !actor.replacedBy && actorIsUp(hubActor) &&
          hubActor.resurrectedAt > (actor.defeatedAt ?? 0)) {
        resurrectFallenCharacter(state.battle,state.currentMap ?? snapshot.map,actor.id,{controller});
        actor.resurrectedAt = hubActor.resurrectedAt;
        changed = true;
      }
      if (hubActor && await applyReturnedTavernSupplies(actor,hubActor,campaignId)) {
        if (state.battle.round) throw new Error("Finish the current encounter before bringing supplies from the tavern.");
        changed = true;
      }
      if (!state.battle.round && hubActor && applyReturnedTavernHealth(actor,hubActor,campaignId)) changed = true;
      if (!state.battle.round && hubActor && applyReturnedTavernResources(actor,hubActor,campaignId)) changed = true;
      if (state.room?.adventure === "WDMM" && hubActor && actor.undermountainAscent) {
        delete actor.undermountainAscent;
        changed = true;
      }
    }
    if (!changed) return;

    syncRewardSheets(state.battle);
    const result = await retryRoomRequest(()=>writeSession(campaignId,snapshot.revision,state,controller));
    if (!result.state) return;
    snapshot = result;
  }
  throw new Error("The expedition changed while loading supplies. Open it again.");
}

async function openCampaignFromHub({destinationMap, plan}) {
  if (!table?.state) throw new Error("Depart from the Yawning Portal hub session.");
  const hub=table, hubId=hub.id;
  const username = rememberedUsername() || hub.player || "Adventurer";
  status = "Opening the expedition room…";
  // A delve's door shuts once its send-off is over; the floor is being made behind it meanwhile.
  if (destinationMap.module === "Delve") void sendOffDone().then(() => { if (table === hub) showArrival(destinationMap.title, "The party descends…"); });
  else showArrival("Setting out", "Packing up…");
  redraw();
  let existing = false;
  if (plan?.id) {
    try {
      const snapshot = await retryRoomRequest(()=>readSession(plan.id));
      const room = snapshot.state?.room;
      if (room?.hubSession !== hubId || room.adventure !== destinationMap.module ||
          JSON.stringify(room.expeditionPartyIds) !== JSON.stringify(plan.partyIds)) {
        throw new Error("The expedition no longer matches this departure.");
      }
      existing = snapshot;
    }
    catch (error) { if (error.status !== 404) throw error; }
  }
  if (table!==hub) return false;
  if (existing) {
    if (destinationMap.module==="Delve" && delveResult(existing.state.battle)) {
      await syncHubFromCampaign(hubId,plan.id,existing.state,existing.revision);
      dropArrival();
      status=delveReceipt(delveResult(existing.state.battle)).title;
      return true;
    }
    if (destinationMap.module==="Delve") {
      const town=hub.state.battle;
      const arrivals=town.actors.filter(actor=>plan.partyIds.includes(actorPartyId(actor)) && plan.staying?.includes(actor.id) && town.controllers?.[actor.id]===controller &&
        !existing.state.battle.actors.some(member=>member.id===actor.id));
      if (arrivals.length) {
        for (const actor of arrivals) await retryRoomRequest(()=>copyRoomToken(hubId,plan.id,{...actor}));
        await retryRoomRequest(()=>joinDelve(plan.id,controller));
      }
    } else await replenishExpedition(existing,battle,hubId,plan.id);
    await retryRoomRequest(()=>syncSessionPlayers(plan.id,controller,username));
    if (table!==hub) return false;
    rememberedHubSession(hubId);
    leaveTable();
    location.hash = sessionHash(plan.id);
    return true;
  }
  const resolved = await resolveExpeditionMap(destinationMap);
  if (table!==hub) return false;
  if (resolved.module === "LMoP" && resolved.id === "1ab" && (resolved.regions?.length ?? 0) < 3) {
    throw new Error("Attach your 5etools archive so Cragmaw Hideout can load its rooms, creatures, and map art.");
  }
  const previous = expeditionStateForParties(tableState(), plan, resolved.module);
  const moved = travelExpedition(previous, resolved);
  const destination = moved.currentMap;
  const active = roomBattle(moved, destination);
  active.authoredLighting=true;
  await prepareExpeditionScene(destination, active);
  if (isGoblinAmbush(destination)) seedGoblinAmbush(destination, active);
  const hostiles = active.actors.filter((actor) => actor.side === "hostile" || actor.side === "neutral");
  if (destination.module === "LMoP" && destination.id === "1ab" && !hostiles.length) {
    throw new Error("Cragmaw Hideout did not load its creatures. Re-attach the 5etools archive and depart again.");
  }
  if (isGoblinAmbush(destination) && !hostiles.some((actor) => actor.ambushGoblin)) {
    throw new Error("The Triboar Trail ambush failed to seed. Reload and depart again.");
  }
  for (const member of active.actors.filter((entry) => entry.side === "party")) discoverStory(active, destination, member);
  rememberVision(active, destination);
  if (isGoblinAmbush(destination)) {
    const notice = checkGoblinAmbush(active, destination, active.actors.find((actor) => actor.side === "party"));
    if (notice) {
      try { sessionStorage.setItem("wayfarer-ambush-notice", JSON.stringify(notice.toast || null)); } catch { /* ignore */ }
    }
  }
  const state = commitRoomState(moved, destination, active, moved.alignment);
  const adventureName = context.adventures.find((entry) => entry.id === destination.module)?.name ?? destination.title;
  state.room = {
    name: destination.title + " · " + (plan.mode === "together" ? "Together" : partyLabel(plan.partyIds[0])),
    adventure: destination.module,
    adventureName,
    kind: "campaign",
    hubSession: hubId,
    expeditionPartyIds: plan.partyIds,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const tokens = new Map(), missingTokens = new Set();
  for (const actor of state.battle.actors) {
    const hash = partyTokenImage(actor);
    if (!hash) { delete actor.tokenImage; continue; }
    if (!tokens.has(hash) && !missingTokens.has(hash)) {
      const blob = await retryRoomRequest(()=>sharedTokenBlob(hubId,hash));
      if (blob) tokens.set(hash,blob);
      else missingTokens.add(hash);
    }
    if (missingTokens.has(hash)) clearMissingRoomToken(actor,state.battle.sheets?.[actor.id]);
  }
  const arrivalKeys = (state.battle.story?.discoveries ?? []).slice(-2).map((entry) => entry.key).filter(Boolean);
  if (table!==hub) return false;
  try { sessionStorage.setItem("wayfarer-arrival-story", JSON.stringify(arrivalKeys)); } catch { /* ignore */ }
  const result = await createSession({ ...destination, detectedGrid: null }, state, null, tokens, controller, plan.id);
  if (table!==hub) return false;
  rememberedHubSession(hubId);
  rooms = rememberRoom(result.id, destination, state);
  await retryRoomRequest(()=>syncSessionPlayers(result.id,controller,username)).catch(() => null);
  await sendOffDone();
  if (table!==hub) return false;
  leaveTable();
  location.hash = sessionHash(result.id);
  return true;
}

let pathPreview;
let previewMessage = "";
/** After a hub interact saves, open a campaign room or return to the tavern. */
let pendingHubDepart = null;
let tavernTalk = null;
let pendingHubReturn = false;
// The first click of a pair only marks a square; the throw goes when the last one is chosen.
function throwMeteors(actor,spot) {
  const sustain=actor.concentration.sustain,wanted=Math.min(meteorVolley,sustain.meteors),first=markedMeteor(actor);
  if(wanted>1 && !first) {
    if(distanceFt(actor,spot)>120 || !lineClear(battle,actor,spot,map)) throw new Error('Choose a square within 120 feet with a clear path.');
    meteorSpot={...spot,actor:actor.id};
    status='First meteor marked. Choose where the second lands (the same square sends both there).';
    return;
  }
  const points=wanted>1 ? [first,spot] : [spot],health=new Map(battle.actors.map(entry=>[entry.id,entry.hp+(entry.tempHp??0)]));
  meteorSpot=null;
  sustainCustomSpell(battle,actor,spot,map,undefined,{points,blasted:(cells,parts)=>burstStructures(battle,map,actor,cells,parts)});
  status=battle.log.at(-1);
  resetActionSelection();
  category='move';
  // A blast that catches someone hostile is the start of a fight.
  const foe=battle.round ? null : battle.actors.find(entry=>entry.side==='hostile' && actorIsUp(entry) && entry.hp+(entry.tempHp??0)<health.get(entry.id));
  if(foe) beginCombat(actor,foe,false);
}

/** Weapon attack waiting for move-into-range (and any opportunity attacks) to finish. */
let pendingStrike = null;
/** Door / loot / feature action waiting for approach (and OA) to finish — same pattern as strikes. */
let pendingInteract = null;
let interactionPosition = null;
let objectTarget = null, bodyPlacement = '', potionUse = 'drink', featureTargetId = '';
let spellEnd=null,spellHotSide='left',spellWallForm='wall',controlledZone=null,pendingManeuver='';
// Minute Meteors: how many go this throw, and where the first of two is marked.
let meteorVolley=2,meteorSpot=null;
const markedMeteor=actor=>meteorSpot && meteorSpot.actor===actor?.id ? meteorSpot : null;
// The squares the meteors would burst over: the marked one, and the one under the pointer.
function meteorFootprint(actor,pointed) {
  const sustain=actor?.concentration?.sustain;
  if(category!=='sustain-spell' || sustain?.mode!=='meteors') return null;
  const spots=[markedMeteor(actor),pointed && Number.isFinite(pointed.x) ? {x:pointed.x,y:pointed.y} : null].filter(Boolean);
  return spots.length ? new Set(spots.flatMap(spot=>[...customSpellCells({...sustain.rule,shape:'circle',radius:5},actor,spot,map,{})])) : null;
}
// Meteor Swarm and Fire Storm collect several squares. Clearing spellSquare discards them.
let spellPoints=[];
const aimPoints=()=>spellSquare ? (spellPoints[0]===spellSquare ? spellPoints : [spellSquare]) : [];
// Adds or removes a square; returns true once every point has been placed.
function toggleSpellPoint(rule,x,y,pick) {
  const points=[...aimPoints()],index=points.findIndex(point=>point.x===x && point.y===y),{count}=rule.points;
  if(index>=0)points.splice(index,1);
  else if(points.length<count)points.push(aimedSquare(x,y,pick));
  spellPoints=points;spellSquare=points[0] ?? null;spellEnd=null;
  status=points.length+' of '+count+' squares chosen. Tap more, tap one again to remove it, or press Cast spell.';
  return index<0 && points.length===count;
}
let spellSquare;
let castSlot = "", metamagic = "", maneuver = "", transmuteType = "acid", carefulTargets = [], heightenedTarget = "", empowerDamage = false, seekAttack = false;
let breathType = "fire";
let featureChoice = "";
const extraTargets = new Map();
let secondarySpellTarget="", chaosSpellType="", cureSpellCondition="";
let wishSpellChoice="heal", beastChoice="";
let pendingSquare;
const sceneJobs = new WeakMap();
let repaintScheduled = false;
let detectedGrid;
let gridDraft;
let artFitDraft;
let calibrateGrid = false;
const gridFields = ["width", "height", "x", "y"];
const gridModes = { artwork: "Artwork only", printed: "Artwork guides", tactical: "5-foot cells" };
const activeMapKey = "wayfarer-active-map-v1";
let preferredGame;
try { preferredGame = JSON.parse(localStorage.getItem(activeMapKey)); } catch { }


function root() { return document.querySelector("#play-mount"); }
function saveBattle(entry = map, state = battle) {
  if (table) return;
  const alignment = savedGridAlignment(entry,state);
  previewState = isYpHub(entry) && previewState?.currentMap
    ? commitHubFloorState(previewState,entry,state,alignment)
    : commitRoomState(previewState,entry,state,alignment);
  previewState=compactRoomSnapshot(previewState);
  try { localStorage.setItem(previewKey, JSON.stringify(previewState)); } catch {
    status = "Browser storage is unavailable. This encounter will last until the page closes.";
  }
}

async function decodeMapImage(blob, entry) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (entry && entry.width && entry.height && Math.abs(image.naturalWidth / image.naturalHeight / (entry.width / entry.height) - 1) > .15) {
      throw new Error("This image’s aspect ratio is too far from this map. Crop it closer, or pick the matching map variant.");
    }
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function cachedHubImage(assetUrl, loader) {
  if (!assetUrl) return null;
  const hit = hubArtCache.get(assetUrl);
  if (hit instanceof Promise) return hit;
  if (hit?.naturalWidth) return hit;
  const pending = Promise.resolve()
    .then(loader)
    .then((image) => {
      if (image?.naturalWidth) hubArtCache.set(assetUrl, image);
      else hubArtCache.delete(assetUrl);
      return image;
    })
    .catch((error) => {
      hubArtCache.delete(assetUrl);
      throw error;
    });
  hubArtCache.set(assetUrl, pending);
  return pending;
}

/** Sync peek at a decoded hub image already in cache (skips in-flight promises). */
function cachedHubImageSync(assetUrl) {
  const hit = hubArtCache.get(assetUrl);
  return hit?.naturalWidth ? hit : null;
}

function prefetchHubArtwork() {
  for (const url of [YP_CELLAR, YP_FIRST, YP_SECOND, YP_THIRD, YP_ROOF]) {
    if (hubArtCache.has(url)) continue;
    void cachedHubImage(url, async () => {
      const response = await fetch(url);
      if (!response.ok) return null;
      return decodeMapImage(await response.blob(), null);
    }).catch(() => null);
  }
}

let wallEditorHover = false;
const wallEditor = createWallEditor({
  state: () => ({ battle, map, surface: root()?.querySelector('#play-grid'), scope: (table?.id ?? 'local') + ':' + map.key }),
  change: (opts) => {
    wallEditorHover = Boolean(opts?.hover);
    paintBoard();
    wallEditorHover = false;
  },
  commit: async (before, next) => {
    const scope = (table?.id ?? 'local') + ':' + map.key, expected = JSON.stringify(before);
    return interact(() => { if (JSON.stringify(battle.wallData ?? map.wallData ?? { manual: true, walls: [], doors: [] }) !== expected) throw new Error("Walls changed while you were editing. Try again on the updated map."); battle.wallData = structuredClone(next); battle.wallRevision = (battle.wallRevision ?? 0) + 1; rememberVision(battle, map); saveExplored(battle, map); },
      { cosmetic: true, retryMove: () => scope === (table?.id ?? 'local') + ':' + map.key && JSON.stringify(battle.wallData ?? map.wallData ?? { manual: true, walls: [], doors: [] }) === expected });
  }
});
/** The shared screen, and anyone in a DM's room who has not taken a character: they see what the DM shows. */
const onlooker = () => Boolean(table && battle && dmRun(battle)) && !amDm() &&
  (spectating || !battle.actors.some(actor => actor.side === "party" && battle.controllers?.[actor.id] === controller));
/** Everyone at the table but the DM, on the shared screen or their own phone, sees the same of the map. */
const playersScreen = () => !amDm() && (tableOn(battle) || Boolean(battle?.tracker) && onlooker());
let screenSight;
/** What players see in table mode: what the party sees now, over what it has walked past. */
function screenFog() {
  const tracker = battle.tracker, stamp = [map.key, battle.wallRevision ?? 0, tracker.fog, tracker.seen, tracker.shown,
    ...battle.actors.filter(actor => actor.side === "party").map(actor => actor.x + "," + actor.y)].join("|");
  if (screenSight?.stamp === stamp) return screenSight.fog;
  const sight = playerSight(battle, map);
  if (!sight) return null;
  const bytes = new Uint8Array(Math.ceil(map.cols * map.rows / 8));
  for (const key of sight.remembered) { const [x, y] = key.split(":").map(Number), n = y * map.cols + x; bytes[n >> 3] |= 1 << (n & 7); }
  screenSight = {stamp, fog: {visible: sight.visible, polygons: [], usesLighting: false,
    memory: {cols: map.cols, rows: map.rows, bytes, revision: 0}, settings: fogSettings(battle)}};
  return screenSight.fog;
}
const displayVision = () => playersScreen() ? screenFog()?.visible ?? new Set() : viewerVision(battle, map, table ? controller : null).visible;
/** Fog-off is an admin test switch only — players always see fog on expedition maps. */
const canToggleFog = () => Boolean(accountState().betaAdmin);
const fogActive = () => {
  if (playersScreen()) return battle.tracker.fog !== "all";
  // The tavern is a lit, friendly room: nobody in it hides from anybody. The vale is open country under
  // the sky, to be seen as far as the eye goes, by night as well.
  if (wallEditor.active || isDriftwood(map) || isWild(map) || amDm()) return false;
  // Admin can toggle fog off for testing; everyone else always sees fog (hub included).
  if (!canToggleFog()) return true;
  return battle.fogEnabled ?? fogOfWarEnabled;
};

function viewerParty() {
  // A bout is seen from the side whose turn you are playing, the same as its fog.
  if (battle.boutId) return viewerPartyId(battle, table ? controller : null);
  const mine = battle.actors.find((actor) => actor.side === "party" && (table ? battle.controllers?.[actor.id] === controller : actor.id === selectedId))
    ?? selectedActor()
    ?? battle.actors.find((actor) => actor.side === "party");
  return mine?.side === "party" ? actorPartyId(mine) : null;
}

/** Controlled/selected party member that drives this client's map scene UI. */
function viewerSceneActor() {
  if (!battle) return null;
  const owned = table
    ? battle.actors.find((actor) => actor.side === "party" && battle.controllers?.[actor.id] === controller)
    : null;
  const selected = selectedActor();
  if (selected?.side === "party" && (!table || canControl(selected))) return selected;
  return owned ?? battle.actors.find((actor) => actor.side === "party" && canControl(actor)) ?? null;
}

function adventureViewerParty() {
  return table ? actorPartyId(battle.actors.find(actor=>actor.side==='party' &&
    battle.controllers?.[actor.id]===controller && onViewerFloor(actor))) : viewerParty();
}

function adventureEventVisible(event,partyId=adventureViewerParty()) {
  const scope=event.adventureScope;
  return !scope || scope.sceneKey===map.key && scope.partyId===partyId;
}

function onViewerFloor(actor) {
  if (!actor || !map) return true;
  return (actor.sceneKey ?? map.key) === map.key;
}

function visibleTokens(sight = context?.game ? displayVision() : null, { includeDefeated = false } = {}) {
  if (!sight) return null;
  const myParty = viewerParty();
  const dmView = !spectating && (!table || table.role === "dm" || amDm());
  const specialViewers=visionActors(battle,table ? controller : null,map).filter(viewer=>
    creatureSense(viewer,'blindsight') || creatureSense(viewer,'truesight') || creatureSense(viewer,'tremorsense') ||
    viewer.conditions?.some(entry=>entry.seeInvisible));
  return new Set(battle.actors.filter((actor) => {
    if (!onViewerFloor(actor)) return false;
    if (actor.side === "party" && (!myParty || sameParty({side: "party", partyId: myParty}, actor))) return true;
    // A sprung ambush is a staged reveal: show every goblin even if fog or the old
    // Hidden condition has not caught up yet.
    if (actor.ambushGoblin && battle.story?.ambush?.sprung) return true;
    // Hidden hostiles stay off the party board until spotted / ambush springs (DM still sees them).
    if (!dmView && (condition(actor, "Hidden") || unrevealed(actor)) && actor.side !== "party") return false;
    const revealed = (!condition(actor, "Invisible") && occupies(actor) || includeDefeated && defeatedCreature(actor)) &&
      (!fogActive() || touchesArea(actor, sight));
    if (revealed || !occupies(actor)) return revealed;
    return specialViewers.some(viewer=>sensesGroundedCreature(battle,viewer,actor,map) ||
      (senseReaches(viewer,actor,'blindsight') || senseReaches(viewer,actor,'truesight') ||
        touchesArea(actor,sight) && viewer.conditions?.some(entry=>entry.seeInvisible)) &&
      canSee(battle,viewer,actor,map));
  }).map(({ id }) => id));
}

function visibleMarkers(sight = context?.game ? displayVision() : null) {
  const entries = battle.markers ?? [];
  return sight ? entries.filter((marker) => (!marker.hidden || marker.revealed) && (!fogActive() || sight.has(keyAt(marker.x, marker.y)))) : entries;
}

function sceneFeatures(state=battle,entry=map) {
  return [...(state.features ?? []),...adventureFeatures(state,entry)];
}

function boardFeatureMarkers(sight = context?.game ? displayVision() : null) {
  const dm = !spectating && (!table || table.role === "dm" || amDm() || !fogActive());
  // Whoever runs a painted dungeon sees the traps they laid before anyone finds them.
  // In table mode the DM can put a trap on the players' screen.
  const laid = map.module !== CUSTOM ? [] : amDm() ? unfoundTraps(battle, map) :
    tableOn(battle) ? unfoundTraps(battle, map).filter(trap => battle.tracker.shownTraps?.includes(trap.id))
      // Shown to the players, it is simply a trap: the note about nobody having found it is the DM's.
      .map(trap => ({...trap, unfound: false, surfaceText: trap.name, truthText: trap.name})) : [];
  const pips = [...visibleFeaturePips({features:sceneFeatures()}, { dm, sight, fogOn: fogActive() }), ...laid];
  return pips.map((feature) => {
    const kind = feature.kind || "object";
    const type = feature.state === "hinted" ? "hint"
      : kind === "creature_hint" ? "creature"
      : kind === "secret" || kind === "mechanism" || kind === "lore" ? "object"
      : kind;
    return {
      id: feature.id,
      type,
      kind,
      adventureKind: feature.adventureKind,
      state: feature.state,
      unfound: feature.unfound,
      name: feature.name,
      detail: feature.surfaceText || feature.truthText || feature.name,
      surfaceText: feature.surfaceText,
      x: feature.x,
      y: feature.y,
      hinted: feature.state === "hinted",
      revealed: feature.state === "revealed" || feature.state === "resolved" || feature.state === "triggered",
      looted: feature.looted,
      presentAs: feature.presentAsResolved ?? inferPresentAs(feature),
      items: feature.items,
      lootCurrency: feature.lootCurrency,
      feature: true,
    };
  });
}

function repaintCreatureArt() {
  if (repaintScheduled) return;
  repaintScheduled = true;
  requestAnimationFrame(() => {
    repaintScheduled = false;
    paintBoard();
  });
}

document.addEventListener("wayfarer:character-token", repaintCreatureArt);

/**
 * Items, gold and XP are account-wide: ask the character record (owned by app.mjs) to merge with this
 * room's copy. HP, slots, resources and rests are never part of this exchange. Returns whether the
 * actor needed (or, with `dryRun`, would need) to change.
 */
function reconcileActorEconomy(actor, { dryRun = false } = {}) {
  if (battle.boutId || !ownsRoomSheet(actor) || !String(actor.id).startsWith("party:")) return false;
  const detail = { characterId: actor.id.slice("party:".length), actor, dryRun, deferLoadout: Boolean(battle.round), changed: false };
  document.dispatchEvent(new CustomEvent("wayfarer:character-economy", { detail }));
  return detail.changed;
}

function reconcileControlledEconomy(options) {
  let changed = false;
  for (const actor of battle.actors) if (reconcileActorEconomy(actor,options)) changed = true;
  return changed;
}

function characterSheetIsNewer(actor, character) {
  if (!character || actor.wildShape || !ownsRoomSheet(actor)) return false;
  return (character.sheetUpdatedAt ?? 0) > (actor.sheetUpdatedAt ?? -1) &&
    (character.sheetUpdatedAt != null || character.sheetEdits?.scores != null);
}

function reconcileCharacterSheets({dryRun = false} = {}) {
  let changed = false;
  if (battle.boutId) return changed;
  for (const actor of battle.actors) {
    const character = importedCharacter(actor);
    // A token frame is only for show, so it follows its owner's library without refreshing the sheet.
    if (character && ownsRoomSheet(actor) && (actor.frame ?? null) !== (character.frame ?? null)) {
      if (dryRun) return true;
      actor.frame = character.frame ?? null;
      changed = true;
    }
    // Rooms saved before blank slot boxes counted as full hold no number for some spell levels.
    const blankSlots = character && ownsRoomSheet(actor) ?
      Object.values(actor.slots ?? {}).filter(slot => slot.current == null && Number.isFinite(slot.maximum)) : [];
    if (blankSlots.length) {
      if (dryRun) return true;
      for (const slot of blankSlots) slot.current = slot.maximum;
      changed = true;
    }
    if (!characterSheetIsNewer(actor,character)) continue;
    if (dryRun) return true;
    try {
      refreshPartyToken(actor,character);
      (battle.sheets ??= {})[actor.id] = sharedSheet(character);
      changed = true;
    } catch { /* An incomplete sheet can still be edited while the room keeps its last valid token. */ }
  }
  return changed;
}

let economySyncAttempt = "";
/** A room with stale character data commits one reconciling write. */
function scheduleEconomySync(connection) {
  const attempt = connection.id + ":" + connection.revision;
  if (!context?.game || !connection.state || connection.writing || economySyncAttempt === attempt ||
      !(reconcileCharacterSheets({dryRun:true}) || reconcileControlledEconomy({dryRun:true}))) return;
  economySyncAttempt = attempt;
  setTimeout(async () => {
    if (reconcileCharacterSheets({dryRun:true})) await Promise.allSettled([loadCharacterRules(),loadRules()]);
    if (table === connection && !connection.writing && context?.game) void interact(() => {}, { quietError: true });
  }, 0);
}

function identifyMethod(actor) {
  const spell=actor.spells?.find(row=>row.reference?.toLowerCase()==='phb|identify');
  const wizard=Boolean(actor.classRules?.levels?.Wizard);
  const scroll=actor.items?.find(item=>!item.unidentified && inventoryQuantity(item)>0 && isIdentifyScroll(item));
  if(spell&&wizard)return {seconds:660};
  if(spell&&spell.prepared!==false){
    const rank=Object.keys(actor.slots??{}).find(rank=>Number(rank)>=1&&actor.slots[rank].current>0);
    if(rank)return {seconds:60,rank};
  }
  if(scroll && (spell || wizard || actor.classRules?.levels?.Bard || actor.classRules?.levels?.Artificer))return {seconds:60,scroll};
  return null;
}

function manageRoomItem(actor, text, {scrollKey} = {}) {
  requireControl(actor);
  if(!actorIsUp(actor)||incapacitated(actor)||battle.round)throw Error('Manage magic equipment outside combat with a conscious character.');
  const splitAt=text.lastIndexOf(':');
  const key=text.slice(0,splitAt),action=text.slice(splitAt+1);
  const afterRest=actor.campRecovery?.sceneKey===map.key&&actor.campRecovery?.partyId===actorPartyId(actor);
  const atSage=Boolean(tavernContact(battle,map,actor,'obaya'));
  const scroll=scrollKey && heldScroll(actor,scrollKey);
  if (scrollKey && (!isIdentifyScroll(scroll) || action!=='identify')) throw Error('That Identify scroll is no longer available.');
  if (scroll && (actor.wildShape || handsOccupied(actor))) throw Error('Free your hands to read the scroll.');
  const method=scroll ? {seconds:60,scroll} : action==='identify'&&!afterRest&&!atSage?identifyMethod(actor):null;
  const item=manageMagicItem(actor,key,action,{atSage,afterRest,castIdentify:Boolean(method)});
  if(method){
    if(method.rank)actor.slots[method.rank].current--;
    if(method.scroll)method.scroll.quantity=(method.scroll.quantity??1)-1;
    advanceTime(battle,method.seconds);
    log(battle,actor.name+' casts Identify on '+item.name+'.');
  }else {
    log(battle,actor.name+' updates '+itemIdentity(item)+'.');
  }
  resolveWitheredHeart(battle,map,actor,item,action);
  if (action==='equip' || action==='attune') flourishItem(item,action==='attune' ? 'Attuned' : 'Equipped');
  actor.potions=healingItems(actor.items??[]);
  status=battle.log.at(-1);
}

function publishRoomItems(actorId){
 const actor=battle.actors.find(entry=>entry.id===actorId);
 if(actor)document.dispatchEvent(new CustomEvent('wayfarer:actor-items',{detail:{actorId,items:actor.items,currency:actor.currency,hp:actor.hp,maxHp:actor.maxHp,
  campRecovery:actor.campRecovery,loadout:actor.loadout,ac:armorClass(actor,battle),handLight:activeHandLight(actor,battle)}}));
}

document.addEventListener("wayfarer:magic-item", event=>{
 const {actorId,id}=event.detail??{};
 if(!actorId||!id||!context?.game)return;
 void interact(()=>manageRoomItem(battle.actors.find(entry=>entry.id===actorId),id)).then(saved=>{
  if(saved)publishRoomItems(actorId);
 });
});

async function waitForRoomWrite(connection,sameRoom) {
  const deadline=Date.now()+4000;
  while (sameRoom() && connection?.writing && Date.now()<deadline) {
    await new Promise(resolve=>setTimeout(resolve,45));
  }
}

export function roomSheetStatus(actorId) {
  const current=table?.state?.battle ?? battle;
  const actor=context?.game && current?.actors?.find(entry=>entry.id===actorId);
  const round=actor ? current.round : 0;
  const editable=canEditRoomSheet(actor);
  return {
    equipmentRound:round,
    equipmentTurn:!round || canTakeTurn(current,actor),
    equipmentChangeUsed:equipmentChangedThisRound(current ?? {},actor),
    roomSheetEditable:editable,
    roomInventoryEditable:editable,
    roomSizeEditable:editable,
    roomSheetOwner:ownsRoomSheet(actor,current),
    activeEffects:actor ? activeSheetEffects(current,actor) : [],
  };
}

function ownsRoomSheet(actor,state=battle) {
  return isPlayerCharacter(actor) && !actor.removedByHost && (!table || characterSheetOwner(state,actor.id)===controller);
}

/** Everyone at the table may edit any character's sheet; only the library copy stays with its owner. */
function canEditRoomSheet(actor) {
  return isPlayerCharacter(actor) && !actor.removedByHost && (!table || Boolean(controller));
}

export function currentRoomSheet(actorId) {
  const current=table?.state?.battle ?? battle;
  const actor=context?.game && current?.actors?.find(entry=>entry.id===actorId && !entry.removedByHost);
  return actor && structuredClone({
    ...actor,ac:armorClass(actor,current),equipmentBaseAC:actor.ac,tokenImage:partyTokenImage(actor),
    tokenSession:table?.id,handLight:activeHandLight(actor,current),sharedSheet:current.sheets?.[actorId],
  });
}

export async function saveRoomCharacter(actorId,session,base,draft,{syncInventory=false,vitals,baseVitals}={}) {
  const connection=table, route=location.hash;
  const sameRoom=()=>context?.game && connection===table && table?.id===session && route===location.hash;
  const actor=()=>battle.actors.find(entry=>entry.id===actorId);
  const canSave=()=>sameRoom() && canEditRoomSheet(actor());
  if (!canSave()) throw Error('This sheet is read-only.');
  await waitForRoomWrite(connection,sameRoom);
  if (!canSave()) throw Error('Reopen the character sheet to save your changes.');
  if (connection?.writing || enemyResolution?.battle===battle) throw Error('Wait for the current room action to finish.');
  const saved=await interact(()=>{
    if (!canSave()) throw Error('This sheet is read-only.');
    const current=actor();
    const edited=mergeSheetChanges(base,draft,roomCharacterRecord(current,battle.sheets?.[actorId] ?? importedCharacter(current)));
    const roomVitals=vitals && Object.fromEntries(Object.entries(vitals).map(([key,value])=>{
      const latest=key==="slots" ? current.slots : current[key];
      return [key,mergeSheetChanges(baseVitals[key],value ?? baseVitals[key],latest)];
    }).filter(([key,value])=>JSON.stringify(value)!==JSON.stringify(current[key])));
    const merged={...edited,sheetUpdatedAt:Math.max(Date.now(),(current.sheetUpdatedAt ?? 0)+1)};
    refreshPartyToken(current,merged);
    current.sheetUpdatedAt=merged.sheetUpdatedAt;
    (battle.sheets ??= {})[actorId]=sharedSheet(merged);
    if (base.xp!==draft.xp) current.xp=merged.xp;
    if (syncInventory) {
      applyRoomInventory(current,{items:merged.items});
    }
    if (syncInventory || base.xp!==draft.xp) current.economyBase=economyOf(current);
    if (roomVitals) applyRoomVitals(current,roomVitals);
    syncItemSpells(current);
  },{cosmetic:true,retryMove:canSave});
  if (!saved) throw Error(status || 'The character sheet could not be saved.');
  if (!sameRoom() || !actor()) return null;
  return currentRoomSheet(actorId);
}

document.addEventListener("wayfarer:equipment-change",async event=>{
  const {actorId,slot,key,index,grip}=event.detail ?? {};
  if (!context?.game || !actorId) return;
  const connection=table, sceneKey=map.key;
  const sameRoom=()=>context?.game && table===connection && map?.key===sceneKey;
  const actor=()=>battle.actors.find(entry=>entry.id===actorId);
  if (!canEditRoomSheet(actor())) {
    document.dispatchEvent(new CustomEvent('wayfarer:room-actor-changed',{detail:{
      ok:false,message:'Only this character’s player can change their equipment.',
    }}));
    return;
  }
  // A sheet opened just after a room or account update can race its final save.
  await waitForRoomWrite(connection,sameRoom);
  if (!sameRoom()) return;
  if (connection?.writing) {
    document.dispatchEvent(new CustomEvent('wayfarer:room-actor-changed',{detail:{
      ok:false,message:'Wait for the current room action to save.',
    }}));
    return;
  }
  const fingerprint=current=>current && JSON.stringify([
    current.items,current.loadout,battle.combatId,battle.round,equipmentChangedThisRound(battle,current),
    battle.round ? turnBudgetStamp(battle,current) : null,
  ]);
  const before=fingerprint(actor());
  const ok=await interact(()=>{
    const current=actor();
    if (!canEditRoomSheet(current)) throw Error('Only this character’s owner can change their equipment.');
    const record=importedCharacter(current);
    if (!current.equipmentRules && record) current.equipmentRules=legacyEquipment(enrichCharacter(record));
    const candidate=current.items?.[index];
    const item=key && (candidate && inventoryKey(candidate)===key ? candidate :
      current.items?.find(entry=>inventoryKey(entry)===key));
    if (key && !item) throw Error('That item is no longer in the backpack.');
    changeActorEquipment(battle,current,{slot,item,grip});
    status=battle.log.at(-1);
    if (selectedActor()?.id===actorId) resetActionSelection();
  },{cosmetic:true,retryMove:()=>sameRoom() && canEditRoomSheet(actor()) && fingerprint(actor())===before});
  if (!sameRoom()) return;
  const fresh=actor();
  if (ok && fresh) reconcileActorEconomy(fresh);
  if (ok && fresh && key) flourishItem(slotItem(fresh,slot));
  document.dispatchEvent(new CustomEvent('wayfarer:room-actor-changed',{detail:{
    ok:Boolean(ok),message:status || 'Try again in a moment.',
    actor:fresh && structuredClone({...fresh,ac:armorClass(fresh,battle),equipmentBaseAC:fresh.ac,
      tokenImage:partyTokenImage(fresh),tokenSession:table?.id,sharedSheet:battle.sheets?.[actorId]}),
  }}));
});

document.addEventListener("wayfarer:character-sheet-updated", (event) => {
  // Inventory and other economy edits must sync even when combat stats did not change.
  if (!event.detail?.characterId || !context?.game) return;
  if (table) {
    economySyncAttempt = "";
    scheduleEconomySync(table);
  } else if (reconcileCharacterSheets({dryRun:true}) || reconcileControlledEconomy({dryRun:true})) {
    void interact(() => {});
  }
});

export async function addRoomGold(actorId, amount) {
  const connection=table, sceneKey=map?.key;
  const sameRoom=()=>context?.game && table===connection && map?.key===sceneKey;
  const actor=()=>battle.actors.find(entry=>entry.id===actorId);
  if (!sameRoom()) throw Error('Open the character’s sheet in the room to add gold.');
  await waitForRoomWrite(connection,sameRoom);
  if (!sameRoom()) throw Error('The room changed. Open the character sheet again.');
  if (connection?.writing || enemyResolution?.battle===battle) throw Error('Wait for the current room action to finish.');
  const checkActor=()=>{
    const current=actor();
    if (!canEditRoomSheet(current)) throw Error('Only this character’s owner can add gold.');
    return current;
  };
  checkActor();
  const saved=await interact(()=>{
    const current=checkActor();
    const record=importedCharacter(current);
    let currency=current.currency ?? record?.currency;
    // Legacy rooms reconcile to the larger holding before applying the new gold.
    if (!current.economyBase && record && Number(record.currency?.gp)>(Number(currency?.gp)||0)) {
      currency={...currency,gp:Number(record.currency.gp)};
    }
    current.currency=addGold(currency,amount);
    current.rewardsRevision=(current.rewardsRevision ?? 0)+1;
    status=`${current.name} receives ${amount} GP.`;
    log(battle,status);
  },{cosmetic:true,retryMove:()=>sameRoom() && canEditRoomSheet(actor())});
  if (!saved) throw Error(status || 'The room could not save the gold.');
  if (sameRoom()) {
    const current=actor();
    reconcileActorEconomy(current);
    publishRoomItems(actorId);
  }
}

document.addEventListener("wayfarer:manage-light", async (event) => {
  const { actorId, action } = event?.detail ?? {};
  const actor = context?.game && battle.actors.find((entry) => entry.id === actorId);
  if (!actor || !canControl(actor)) {
    document.dispatchEvent(new CustomEvent("wayfarer:room-actor-changed", {
      detail: { ok: false, message: "Only this character’s player can manage their light." },
    }));
    return;
  }
  const connection=table, sceneKey=map.key;
  const sameRoom=()=>context?.game && table===connection && map?.key===sceneKey;
  await waitForRoomWrite(connection,sameRoom);
  if (!sameRoom()) return;
  if (connection?.writing) {
    document.dispatchEvent(new CustomEvent("wayfarer:room-actor-changed", {
      detail: {ok:false,message:"Wait for the current room action to save."},
    }));
    return;
  }
  const ok=await interact(() => {
    const current=battle.actors.find(entry=>entry.id===actorId);
    requireControl(current);
    changeHandLight(battle, map, current, action);
    status = battle.log.at(-1);
    if (!battle.round && map.module === 'Delve') detectNearby(current);
  });
  if (!sameRoom()) return;
  const fresh = battle.actors.find((entry) => entry.id === actorId);
  document.dispatchEvent(new CustomEvent("wayfarer:room-actor-changed", {
    detail: {
      ok: Boolean(ok),
      message: ok ? (battle.log.at(-1) ?? status) : status || "Try again in a moment.",
      actor: fresh && structuredClone({
        ...fresh, tokenImage: partyTokenImage(fresh), tokenSession: table?.id, ac: armorClass(fresh,battle), equipmentBaseAC:fresh.ac,
        sharedSheet: table ? battle.sheets?.[actorId] : undefined,
      }),
    },
  }));
});

function partyTokenImage(actor) {
  if (actor.side !== "party") return;
  if (table) return actor.tokenImage;
  const character = importedCharacter(actor);
  return character ? character.tokenImage : actor.tokenImage;
}

function importedCharacter(actor) {
  return actor ? context.characters.find(({ id }) => actor.id === "party:" + id) : null;
}

function collectArtwork(visible) {
  const result = new Map();
  for (const actor of battle.actors) {
    if (visible && !visible.has(actor.id)) continue;
    if (isSpectralSummon(actor)) continue;
    const personalArt = !actor.wildShape && characterTokenArtwork(partyTokenImage(actor), table?.id, repaintCreatureArt);
    const art = personalArt || drawnTokenArtwork(actor) || spriteTokenArtwork(actor, repaintCreatureArt) || monsterArtwork(actor, map, repaintCreatureArt);
    if (art) result.set(actor.id, art);
  }
  return result;
}

// What the board last drew each creature with, for pictures of them outside it.
let boardPortraits = new Map();

function paintTokenPreviews(images, scope = root()) {
  for (const canvas of scope.querySelectorAll("canvas[data-creature-portrait]")) {
    const portrait = images.get(canvas.dataset.creaturePortrait);
    const initials = canvas.parentElement.querySelector("[data-token-initial]");
    canvas.hidden = !portrait;
    if (initials) initials.hidden = Boolean(portrait);
    if (!portrait || canvas.dataset.artPath === portrait.path) continue;
    canvas.width = 96; canvas.height = 96;
    const ctx = canvas.getContext("2d");
    drawMonsterArtwork(ctx, portrait, 48, 48, 96);
    canvas.dataset.artPath = portrait.path;
    canvas.dataset.artKind = portrait.type;
  }
}

async function loadStartingTemplate(entry, state) {
  try {
    const wdmm = isDungeonOpening(entry);
    const latest = await loadMapTemplateEntry(entry.module, entry.key, {refresh:wdmm,publishedOnly:wdmm && Boolean(table)});
    if (!latest) return;
    const {applied} = await applyMapTemplate(entry, state, latest.template);
    if (wdmm && applied) state._wdmmTemplateUpdatedAt = latest.updatedAt;
  } catch { /* offline / unsigned-in */ }
}

/** Load Map Studio template + populate + baked walls; fog defaults on (hub included). */
async function prepareExpeditionScene(destination, active) {
  if (isDelve(destination)) {
    await seedDelve(destination, active);
    ensureElevationDefaults(active, destination);
    return;
  }
  const fresh = !active.sceneReady;
  // Template first (incl. YPHub), then authored populate / hub seed — same order as Map Studio.
  if (fresh && destination.module !== "training" && !isGoblinAmbush(destination)) {
    if (!active._fromTemplate) await loadStartingTemplate(destination, active);
    await populateScene(destination, active);
    await prepareUndermountainSentries(active,destination);
  }
  await applyBakedWalls(destination, active);
  if (destination.module === "YPHub") {
    seedYpHubScene(destination, active);

  }
  // Fresh scenes default fog on (hub + expeditions). Saved per-map overrides stay.
  applySceneFogDefault(destination, active);
  ensureElevationDefaults(active, destination);
  runAdventureHooks('ready',active,destination);
}

function ensureScene(entry = map, state = battle) {
  // A delve is furnished when its room is made; nothing is added to it afterwards.
  if (entry.module === "training" || entry.module === CUSTOM || entry.module === "Bout" || isDelve(entry)) return Promise.resolve();
  // Already-ready hub: fill any missing NPCs/props without reloading the template.
  if (entry.module === "YPHub" && state.sceneReady) {
    seedYpHubScene(entry, state);
    return Promise.resolve();
  }
  if (state.sceneReady) runAdventureHooks('ready',state,entry);
  if (isGoblinAmbush(entry) && state.sceneReady) {
    seedGoblinAmbush(entry, state);
    const notice = checkGoblinAmbush(state, entry, state.actors.find((actor) => actor.side === "party"));
    if (notice?.toast) presentAmbushResult(notice);
  }
  const needsLocalDefaults = !table && !state.round && !state.movement && !state.classReaction &&
    isDungeonOpening(entry) && state.sceneReady && entry.roomContentVersion &&
    !(state.wdmmPopulationVersion>=entry.roomContentVersion);
  if (state.sceneReady && !needsLocalDefaults &&
      (state.wallData || entry.wallData || entry.module === "YPHub" || isGoblinAmbush(entry))) return Promise.resolve();
  if (sceneJobs.has(state)) return sceneJobs.get(state);
  const fresh = !state.sceneReady;
  const loading = (async () => {
    // Seed Map Studio walls/fog/grid/actors before baked walls so studio edits win.
    // Do not hub-seed before the template — premature seed NPCs were kept over studio moves.
    if (fresh && !state._fromTemplate) await loadStartingTemplate(entry, state);
    const [baked] = await Promise.all([applyBakedWalls(entry, state), fresh ? populateScene(entry, state) : null]);
    const defaultsAdded = needsLocalDefaults && await populateUndermountainLevel(entry, state);
    if (fresh) await prepareUndermountainSentries(state,entry);
    if (fresh && isDungeonOpening(entry) && state.templateArtworkId && !table && battle === state && map === entry && !customArtwork) loadArtwork(entry);
    if (entry.module === "YPHub") {
      seedYpHubScene(entry, state);

      // Do not block tavern entry on every-floor wall prefetch — stairs load scenery on demand.
    }
    // Fresh scenes default fog on (hub + expeditions). Saved template overrides stay.
    applySceneFogDefault(entry, state);
    ensureElevationDefaults(state, entry);
    runAdventureHooks('ready',state,entry);
    if (isGoblinAmbush(entry)) seedGoblinAmbush(entry, state);
    if (baked && map === entry && battle === state) rememberVision(state, entry);
    if ((baked || fresh || defaultsAdded) && !table && battle===state && map.key===entry.key) saveBattle(entry,state);
  })().catch(() => {
    if (map === entry && battle === state) status = "Some starting tokens could not be read. Reopen the map to retry.";
  }).finally(() => {
    sceneJobs.delete(state);
    if (map === entry && battle === state) redraw();
  });
  sceneJobs.set(state, loading);
  return loading;
}

function wallAimRule() {
  if (category !== 'spell' || !spellSquare || spellEnd) return null;
  const actor = selectedActor();
  const choice = combatChoice === '' ? null : choices(actor)[Number(combatChoice)];
  const effect = choice?.usable && choice.mode === 'spell' ? supportedSpell(choice.data.reference || choice.data.key) : null;
  if (!effect?.custom) return null;
  const spellDef = formRule(effect.definition, allowsWallRing(effect.definition) ? spellWallForm : undefined);
  return spellDef && needsEndpoint(spellDef) ? spellDef : null;
}

function sampleBoardFog() {
  if (context?.game && playersScreen()) return fogActive() ? screenFog() : null;
  if (context?.game && fogActive()) return movingFog.sample(healthPresentation.visionBoard(battle,displayedActor),
    map, table ? controller : null, table?.id, tokenMotion);
  movingFog.reset();
  return null;
}

const moveCache = createTacticalCache();
const aimCache = createTacticalCache();
const tacticalOverlays = createTacticalOverlays();
let tacticalPoint, touchAim, tacticalAim, tacticalMove, tacticalFrame, tacticalScope = '', pingPoint;
let intentTimer, intentAt = -Infinity, sentIntent, pendingIntent;
const percentOdds = new Intl.NumberFormat(undefined,{style:'percent',maximumFractionDigits:4});

function tacticalViewer() {
  const actor=viewerSceneActor();
  if (!actor || !onViewerFloor(actor) || table && battle.controllers?.[actor.id]!==controller) return null;
  return {roomId:table?.id ?? 'local',sceneKey:map.key,partyId:actorPartyId(actor),actorId:actor.id};
}

function clearAllyAim() {
  clearTimeout(intentTimer);
  pendingIntent=null;
  if (sentIntent) table?.live?.send({type:'intent',mode:'clear'});
  sentIntent=null;
}

function clearTacticalInput() {
  clearAllyAim();
  clearTimeout(explorationPreview);
  tacticalPoint=touchAim=tacticalAim=tacticalMove=pingPoint=null;
  if (cursor?.movement || cursor?.aim) cursor=null;
  pathPreview=null;
}

function syncTacticalScope() {
  const viewer=context?.game && !wallEditor.active ? tacticalViewer() : null;
  const key=JSON.stringify([tacticalScopeKey(viewer),viewer?.actorId]);
  if (tacticalScope!==key) {
    clearAllyAim();
    tacticalOverlays.clear();
    pingPoint=null;
    tacticalScope=key;
  }
  tacticalOverlays.scope(viewer);
  if (table?.live?.connected && table.tacticalActor!==(viewer?.actorId ?? null)) {
    table.tacticalActor=viewer?.actorId ?? null;
    table.live.send({type:'tactical-view',actorId:table.tacticalActor});
  }
  return viewer;
}

function publishAllyAim(mode, tiles) {
  const actor=selectedActor();
  const scope=table?.relayScope;
  if (!scope?.aimTurn || scope.actorId!==actor?.id || table.writing || !table.live?.connected ||
      !canTakeTurn(battle,actor) || !tiles?.length || tiles.length>256) {
    clearAllyAim();
    return;
  }
  const message={type:'intent',mode,actorId:actor.id,revision:table.revision,
    [mode==='move' ? 'path' : 'cells']:tiles};
  const key=JSON.stringify(message);
  if (key===sentIntent) {
    clearTimeout(intentTimer);
    pendingIntent=null;
    return;
  }
  if (key===pendingIntent) return;
  pendingIntent=key;
  clearTimeout(intentTimer);
  const send=()=>{
    if (pendingIntent!==key) return;
    pendingIntent=null;
    if (table?.revision===message.revision && table.live?.send(message)) {
      sentIntent=key;
      intentAt=performance.now();
    }
  };
  const delay=125-(performance.now()-intentAt);
  if (delay>0) intentTimer=setTimeout(send,delay);
  else send();
}

function scheduleTacticalPaint() {
  if (tacticalFrame || !context?.game || !root()) return;
  tacticalFrame=requestAnimationFrame(()=>{
    tacticalFrame=0;
    if (!context?.game || !root()) return;
    const animated=tacticalOverlays.activePings();
    paintAnimationFrame();
    if (animated) scheduleTacticalPaint();
  });
}

const weatherLabel = chosen => chosen === "off" ? "Off" : PIXEL_WEATHER[chosen]?.[0] ??
  "As the map (" + (PIXEL_WEATHER[battle?.weather]?.[0] ?? "none") + ")";
const emotes = emoteWheel({onPick: sendEmote});
let lastEmote = 0;
function showEmote(actorId,emote) {
  const entry = EMOTES.find(([name]) => name === emote);
  if (entry) speechBubbles.emote(actorId, emoteArt(entry[2], {animate: true}), entry[1]);
}
/** Over your own character's head, for everyone who can see them. */
function sendEmote(emote) {
  const actor = viewerSceneActor();
  if (!actor || performance.now() - lastEmote < 1200) return;
  lastEmote = performance.now();
  // Up here at once; the room only has to carry it to everyone else.
  showEmote(actor.id, emote);
  const viewer = table ? syncTacticalScope() : null;
  if (viewer) table.live?.send({type: 'emote', emote, actorId: viewer.actorId, revision: table.revision});
}

function sendTacticalPing(kind,point) {
  if (!pingNames[kind] || !point) return;
  const viewer=syncTacticalScope();
  if (!viewer || !currentTacticalSight(viewer).has(keyAt(point.x,point.y))) return;
  if (table) table.live?.send({type:'ping',kind,x:point.x,y:point.y,actorId:viewer.actorId,revision:table.revision});
  else {
    const colors={move:'#86d8ba',target:'#f0cb79',alert:'#f29883'};
    tacticalOverlays.receive({...viewer,type:'ping',kind,x:point.x,y:point.y,color:colors[kind]});
    scheduleTacticalPaint();
  }
}

function currentTacticalSight(viewer=tacticalViewer(), fog) {
  if (playersScreen()) return displayVision();
  const vision=viewerVision(battle,map,table ? controller : null,viewer?.partyId).visible;
  // Animated fog can lag behind committed LOS during a token slide.
  if (!fog || fog.visible===vision) return vision;
  return new Set([...vision].filter(cell=>fog.visible.has(cell)));
}

function tacticalEnemies(visible,sight) {
  return new Set(battle.actors.filter(actor=>visible?.has(actor.id) && onViewerFloor(actor) &&
    !actor.dead && !condition(actor,'Hidden') && actor.x!=null && touchesArea(actor,sight)).map(actor=>actor.id));
}

function tacticalTarget(cell, visible, sight) {
  const candidates=tacticalEnemies(visible,sight);
  const met=cell && pickedAt(cell.x,cell.y)?.actor;
  const here=cell ? battle.actors.filter(actor=>candidates.has(actor.id) && occupies(actor) && containsCell(actor,cell.x,cell.y)) : [];
  return here.find(actor=>actor.id===met) ?? here[0];
}

function spellAimFootprint(actor,effect,square,end,rank) {
  if (!square || !effect || effect.teleport) return null;
  if (effect.custom) {
    const definition=formRule(effect.definition,allowsWallRing(effect.definition)?spellWallForm:undefined);
    if (needsEndpoint(definition) && !end) return null;
    const chosen=aimPoints(),placed=chosen.some(point=>point.x===square.x && point.y===square.y);
    const points=definition.points ? placed || chosen.length>=definition.points.count ? chosen : [...chosen,square] : undefined;
    return customSpellCells(sizedRule(definition,rank || effect.level),actor,square,map,{end,hotSide:spellHotSide,points});
  }
  return effect.area || effect.cone ? spellCells(battle,actor,square,effect,map,rank || effect.level) : null;
}

function evaluateBoardAim(visible,sight) {
  if (wallEditor.active || !context?.game || dmAiming()) return null;
  const point=tacticalPoint ?? touchAim, actor=selectedActor();
  const hover=tacticalTarget(point,visible,sight);
  const enemy=hover && isCombatFoe(actor,hover) ? hover : null;
  const base=enemy ? {enemy,rows:[]} : null;
  if (!canControl(actor) || !['spell','weapon','custom'].includes(category)) return base;
  const {choice,target:selected}=combatSelection(actor,visible);
  if (!choice?.usable) return base;
  const form=root()?.querySelector('#combat-form');
  const spell=choice.mode==='spell' ? choice.data : null;
  const effect=spell ? supportedSpell(spell.reference || spell.key,battle.spellRules) : null;
  const rank=slotRank(form?.querySelector('#cast-slot')?.value || castSlot);
  const weapon=choice.mode==='weapon' ? choice.data : choice.mode==='custom' ? {
    bonus:customWeapon.bonus==='' ? null : Number(customWeapon.bonus), damage:customWeapon.damage,
    normalRange:Number(customWeapon.normalRange)||undefined, reach:Number(customWeapon.reach)||5,
  } : effect?.custom && effect.definition.weaponAttack ? classWeapons(actor,battle)
    .filter(entry=>!entry.normalRange && Number.isFinite(entry.bonus))[Number(form?.querySelector('#spell-weapon')?.value)||0] : null;
  const aimed=Boolean(effect?.area || effect?.cone);
  const wall=wallAimRule();
  const pointed=point && aimedSquare(point.x,point.y,pickedAt(point.x,point.y));
  const square=wall ? spellSquare : pointed ?? spellSquare;
  const end=spellEnd ?? (wall ? pointed : null);
  const field = id => form?.querySelector('#'+id)?.value;
  const selectedPoints=aimPoints();
  const points=effect?.definition?.points && square &&
    !selectedPoints.some(entry=>entry.x===square.x&&entry.y===square.y) && selectedPoints.length<effect.definition.points.count
    ? [...selectedPoints,square] : selectedPoints;
  const options={weapon,effect,spell,rank,cover,mode:rollMode,area:aimed,square,points,
    focusedAim:Number(field('focused-aim'))||0,maneuver,metamagic:field('spell-metamagic')||metamagic,
    heightenedTarget,carefulTargets,transmuteType,seekingExtra:seekAttack,empoweredExtra:empowerDamage};
  const key=JSON.stringify([actor.id,category,choice.name,point?.x,point?.y,square?.x,square?.y,square?.onDeck,square?.altitudeFt,end?.x,end?.y,
    selected?.id,spellWallForm,spellHotSide,aimPoints(),options]);
  return aimCache.read([battle,map,sight],key,()=>{
    const endTiming=perfBegin('tacticalAim');
    try {
      const scope=tacticalEnemies(visible,sight);
      const footprint=aimed && square && square.x>=0 && square.y>=0 && square.x<map.cols && square.y<map.rows
        ? spellAimFootprint(actor,effect,square,end,rank) : null;
      const targets=aimed ? footprint ? battle.actors.filter(target=>scope.has(target.id) &&
        isCombatFoe(actor,target) && touchesArea(target,footprint)) : [] : [hover ?? (!point ? selected : null)]
          .filter(target=>target && scope.has(target.id) && isCombatFoe(actor,target));
      const rows=targets.map(target=>({target,odds:aimTactics(battle,map,actor,target,{...options,visible:scope})}));
      return {enemy:enemy ?? rows[0]?.target,rows,footprint,hovering:Boolean(point),square};
    } finally { endTiming(); }
  });
}

function tacticalChance(odds) {
  const damage=odds?.damage;
  const amount=damage ? ' · '+(damage.min===damage.max ? damage.max : damage.min+'–'+damage.max)+' dmg' : '';
  if (odds?.hitChance!=null) return percentOdds.format(odds.hitChance)+' to hit'+amount;
  if (odds?.saveFailChance!=null) return percentOdds.format(odds.saveFailChance)+' save failure'+amount;
  return '';
}

function targetChance(id) {
  return tacticalChance(tacticalAim?.rows.find(({target})=>target.id===id)?.odds);
}

function updateTacticalReadout() {
  const element=root();
  const readout=element?.querySelector('.tactical-readout');
  if (!readout) return;
  const enemy=tacticalAim?.enemy;
  const rows=tacticalAim?.rows ?? [];
  const showDetails=enemy && (touchAim || !tacticalPoint || rows.length);
  const conditions=showDetails && (touchAim || !tacticalPoint) ? activeConditionNames(displayedActor(enemy)) : [];
  const content=showDetails ? '<strong>'+escape(enemy.name)+'</strong>'+renderConditionIcons(conditions) : '';
  const odds=rows.map(({target,odds})=>{
    if (!odds) return '';
    const chance=tacticalChance(odds);
    const name=rows.length>1 || !showDetails || enemy?.id!==target.id ? '<span>'+escape(target.name)+'</span>' : '';
    return '<div class="tactical-pills">'+name+(chance ? '<strong>'+escape(chance)+'</strong>' : '')+
      odds.pills.map(value=>'<span>'+escape(value)+'</span>').join('')+'</div>';
  }).join('');
  const selected=selectedActor();
  const hoverLight=enemy&&selected&&sceneLighting(battle,map).mode==='authored'?perceivedLight(battle,map,selected,enemy):null;
  const light=tacticalMove?.light??(rows.length ? null : hoverLight);
  const lightPill=light==='dim'?'<div class="tactical-pills"><span>Dim light · sight Perception disadvantage</span></div>':
    light==='dark'?'<div class="tactical-pills"><span>Darkness</span></div>':'';
  const rendered=content+odds+lightPill;
  if (readout.tacticalContent!==rendered) {
    readout.tacticalContent=rendered;
    readout.innerHTML=rendered;
  }
  readout.hidden=!rendered;
  element.querySelector('[data-play="tactical-inspect"]').hidden=!enemy || !touchAim;
  const confirm=element.querySelector('[data-play="tactical-confirm"]');
  confirm.hidden=!(touchAim?.confirm || pendingSquare && compactPlayUi());
  confirm.textContent=pendingSquare ? 'Move here' : 'Confirm';
  element.querySelector('.tactical-ping-menu').hidden=!pingPoint;
}

function updateBoardTactics(visible,sight) {
  tacticalAim=evaluateBoardAim(visible,sight);
  updateTacticalReadout();
  if (tacticalAim?.hovering && tacticalAim.footprint?.size) {
    const points=[...tacticalAim.footprint].filter(key=>sight.has(key)).map(key=>key.split(':').map(Number));
    publishAllyAim('aoe',points);
  } else if (tacticalMove?.path.length) {
    publishAllyAim('move',tacticalMove.path.filter(cell=>sight.has(keyAt(cell.x,cell.y))).map(({x,y})=>[x,y]));
  } else clearAllyAim();
}

function paintBoard(fog) {
  if (animationPaintFrame) {
    cancelAnimationFrame(animationPaintFrame);
    animationPaintFrame=0;
  }
  const element = root();
  if (!element || !camera || !context) return;
  perfCount("paint");
  const endPaint = perfBegin("paint");
  prepareHealth();
  if(fog===undefined)fog=sampleBoardFog();
  const placement = dmPlacement(), placing = dmAiming();
  if (cursor?.movement && waitingTurn()) { cursor = null; pathPreview = tacticalMove = null; previewMessage = ""; updateMovementPreviewMessage(); }
  const actor = selectedActor();
  const choice = combatChoice === "" ? null : choices(actor)[Number(combatChoice)];
  const effect = choice?.usable && choice.mode === "spell" ? supportedSpell(choice.data.reference || choice.data.key) : null;
  const firstRank = choice?.data?.level && Object.keys(actor.slots).find((rank) =>
    Number(rank) >= choice.data.level && actor.slots[rank].current > 0);
  const spellDef=effect?.custom?formRule(effect.definition,allowsWallRing(effect.definition)?spellWallForm:undefined):null;
  const aimingWall = spellDef && needsEndpoint(spellDef) && spellSquare && !spellEnd;
  const aimEnd = spellEnd ?? (aimingWall && cursor && Number.isFinite(cursor.x) ? {x: cursor.x, y: cursor.y} : undefined);
  const flaskAim=category==='flask'&&spellSquare&&actor ?
    new Set(flaskCells(battle,flasksHeld(actor,battle).find(flask=>flask.kind===flaskChoice)?.kind??flasksHeld(actor,battle)[0]?.kind,spellSquare,map)) : null;
  const footprint=placing?null:flaskAim??meteorFootprint(actor,cursor)??spellAimFootprint(actor,effect,spellSquare,aimEnd,
    slotRank(castSlot || firstRank || actor?.resources?.pactMagic?.slotLevel || effect?.level))
    ?? (spellSquare && !aimingWall ? new Set([keyAt(spellSquare.x,spellSquare.y)]) : null);
  const vision = fog ?? (context?.game ? viewerVision(battle, map, table ? controller : null) : null);
  const sight = vision?.visible;
  const visible = visibleTokens(sight, { includeDefeated: true });
  const viewer=context.game ? syncTacticalScope() : null;
  const tacticalSight=context.game ? currentTacticalSight(viewer,fog) : null;
  if (context.game && cursor?.movement && actor && (cursor.tacticalSight!==tacticalSight || cursor.previewBattle!==battle)) {
    refreshMovementPreview(cursor,tacticalSight);
  }
  if (context.game) { updateMovementPreviewMessage(); updateBoardTactics(visible,tacticalSight); }
  const selectedTarget = placing ? undefined : context?.game && category === "weapon" && canControl(actor)
    ? combatSelection(actor, visible).target?.id : targetId;
  const tokenImages = collectArtwork(visible);
  if (placement?.figure) {
    const picture = tokenImages.get(placement.of) || drawnTokenArtwork(placement.figure) || monsterArtwork(placement.figure, map, repaintCreatureArt);
    if (picture) tokenImages.set(placement.figure.id, picture);
  }
  boardPortraits = tokenImages;
  paintTokenPreviews(tokenImages);
  const alignmentOpen = element.querySelector("#grid-settings")?.open;
  const liveAlignment = alignmentOpen ? (gridDraft ?? map.printedGrid) : null;
  const drawingMap = liveAlignment ? { ...map, ...gridGeometry(map, liveAlignment) } : map;
  const liveArtFit = alignmentOpen ? (artFitDraft ?? battle.artworkFit) : battle.artworkFit;
  const leapCells=context.game && !placing && category==='jump' && canControl(actor)
    ? moveCache.read([battle,map,tacticalSight],JSON.stringify(['leap',actor.id,actor.x,actor.y]),()=>jumpLandingCells(battle,actor,map)) : null;
  const previewCursor=placing || cursor?.movement && (tool!=="move" || !["move","interact","jump"].includes(category) || bodyPlacement) ? null : cursor;
  const coneParty=context.game && usesAdventureStealth(map) ? viewer?.partyId : null;
  const options = {
    room: context.game && tool !== "room" ? null : room, selected: actor?.id, target: selectedTarget, hovered: context.game ? tokenHover.hovered : undefined, cursor:previewCursor, art,
    roofArt: roofArt || null,
    roofOpacity: 0.42,
    roofCutaway,
    tokenPositions: context.game ? tokenMotion.positions : null, movementLabels: context.game ? tokenMotion.labels : null, leapCells,
    hasSummonAnimation: context.game ? combatCues.hasSummonAnimation : undefined,
    path: pathPreview, visible, fog, boardEffects:context.game?boardEffects:null, movementTactics:tacticalMove, tacticalSight, tacticalOverlay:context.game ? tacticalOverlays : null,
    sightCones: coneParty ? scopedSightCones(battle,map,{
      roomId:table?.id ?? "local",sceneKey:map.key,partyId:coneParty,
      visible:tacticalSight,visibleActors:tacticalEnemies(visible,tacticalSight),
    }) : [],
    wallEditor: wallEditor.active ? wallEditor : null,
    showDoorHints: context.game && !artworkLoading,
    doorPicking: category === "use-feature",
    openFootlocker: lockerOpen ? 'locker:'+lockerOpen : null,
    ownFootlocker: context.game && canControl(actor) ? 'locker:'+actor.id : null,
    // Hide 5etools room outlines while artwork is loading — show a loader instead of the schematic.
    footprint:tacticalAim?.footprint ?? footprint, committedFootprint:footprint, placement, showRegions: !artworkLoading && (alignmentOpen || !context.game || !art || tool === "room"),
    markers: (() => {
      const shown = visibleMarkers(sight).filter((marker) => marker.type !== "spawn");
      const ids = new Set(shown.map((marker) => marker.id));
      // Spawn flags are authoring chrome — only paint them while placing/editing spawns.
      if (tool === "spawn") {
        for (const spawn of spawnMarkers(battle)) if (!ids.has(spawn.id)) {
          ids.add(spawn.id);
          shown.push(spawn);
        }
      }
      for (const pip of boardFeatureMarkers(sight)) {
        if (ids.has(pip.id)) {
          const existing = shown.find((marker) => marker.id === pip.id);
          if (existing) {
            if (pip.hinted) existing.hinted = true;
            if (pip.kind) existing.kind = pip.kind;
            if (pip.adventureKind) existing.adventureKind = pip.adventureKind;
            if (pip.state) existing.state = pip.state;
            if (pip.looted != null) existing.looted = pip.looted;
          }
          // Kennel hitch stays rope-only — never promote it back to rock art or a crate pip.
          if (existing && (existing.id === "LMoP|1ab|021|chain-pole" || existing.visual === "rock" || existing.type === "rock" || existing.visual === "pole" || existing.type === "pole")) {
            existing.type = "rock";
            existing.visual = "rock";
            existing.hidden = true;
            delete existing.image;
          }
          continue;
        }
        // Skip a fresh kennel hitch pip — ropes are drawn from the feature/marker separately.
        if (pip.id === "LMoP|1ab|021|chain-pole") continue;
        ids.add(pip.id);
        shown.push(pip);
      }
      return shown;
    })(), tokenImages, overlay: artworkLoading ? "none" : alignmentOpen ? "printed" : battle.gridOverlay ?? "artwork",
    partyId: viewer?.partyId ?? null,
  };
  // Stable string key — a fresh object every paint defeated the layered board cache and
  // forced full artwork/fog/marker redraws on every token-motion frame (huge on giant maps).
  // Vision positions stay OUT of this key; fog is redrawn on the token overlay instead.
  const fit = liveArtFit ?? null;
  const fogSettingsKey = options.fog?.settings
    ? [options.fog.settings.opacity, options.fog.settings.exploredOpacity, options.fog.settings.softness, options.fog.settings.remember ? 1 : 0].join(",")
    : "";
  const foggedZoneCells = fog && (battle.spellZones ?? []).map(zone => zone.cells.filter(key => {
    if (fog.visible.has(key)) return true;
    const [x,y] = key.split(":").map(Number);
    return hasExplored(fog.memory,x,y);
  }).join(",")).join("|");
  options.backgroundKey = [
    map.key,
    options.overlay,
    options.showRegions ? 1 : 0,
    options.room?.id ?? "",
    options.fog ? "fog:" + fogSettingsKey : "nofog",
    foggedZoneCells || "",
    battle.wallRevision ?? 0,
    fit ? [fit.scale, fit.offsetX, fit.offsetY].join(",") : "",
    Object.keys(battle.terrain || {}).length,
    surfacesAt(battle).map(surface => surface.kind + surface.cells.join()).join(),
    (battle.spellZones || []).map((zone) => `${zone.id || zone.name || ""}:${zone.square ? `${zone.square.x},${zone.square.y}` : ""}:${zone.cells?.length ?? 0}`).join(","),
    options.markers.map(boardMarkerPaintKey).join("|"),
    options.wallEditor ? "walls" : "",
    sceneViewSignature,
    roofCutaway ? "cutaway" : roofArt ? "roof" : "noroof",
  ].join("/");
  const paintState = {
    ...battle,
    artworkFit: liveArtFit,
    actors: battle.actors.filter(onViewerFloor).map(entry=>displayedActor(entry,{snapshot:true}))
      // At the table nobody but the DM reads a monster's numbers.
      .map(entry=>tableOn(battle) && !amDm() && entry.side!=="party" ? {...entry,healthHidden:true} : entry),
  };
  animatedBoard = { camera, drawingMap, state: paintState, options };
  if (context.game) combatCues.zoneView(sight, visible);
  if (context.game) combatCues.pixelSight(visible, new Set((options.markers ?? []).map(marker => marker.id)));
  camera.scene?.(drawingMap, paintState, options);
  camera.paint((canvas, view) => drawGrid(canvas, view, drawingMap, paintState, view.decal && hasDungeonView(drawingMap)
    ? {...options,art:null,roofArt:null,roofCutaway:false}
    : options));
  syncMapLoadingOverlay();
  const frame = element.querySelector('.board-frame')?.parentElement;
  if (frame) {
    let bar = frame.querySelector('.wall-editor-host');
    if (wallEditor.active) {
      const created = !bar;
      if (!bar) { bar = document.createElement('div'); bar.className = 'wall-editor-host'; frame.append(bar); }
      if (created || !wallEditorHover) bar.innerHTML = wallEditor.toolbar();
    } else bar?.remove();
  }
  tokenHover.sync({
    map: drawingMap,
    battle: { ...paintState, actors: paintState.actors.map(actor => tokenMotion.positions.has(actor.id) && context.game ? { ...actor, ...tokenMotion.positions.get(actor.id) } : actor) },
    visible,
    markers: options.markers,
    wallData: getWallData(drawingMap, battle),
    fog: fogActive(),
    sight: fogActive() ? sight : null,
    listener: selectedActor(),
    actorDetails: actor => {
      const foe=isCombatFoe(selectedActor(),actor);
      if ((foe || actor.side!=='party') && (condition(actor,'Hidden') || !visible?.has(actor.id) ||
        !onViewerFloor(actor) || !tacticalSight || !touchesArea(actor,tacticalSight))) return null;
      return {chance:foe ? targetChance(actor.id) : '',conditions:activeConditionNames(actor)};
    },
    revealSecret: hostRole(),
    strikeHint: (gx, gy) => {
      const hit = structureClick(gx, gy);
      if (!hit) return null;
      const near = structureDistance(hit.actor, hit.structure) <= hit.reach + 1e-6;
      return { id: hit.structure.id, text: structureSummary(hit.structure) + ' — click to ' + (hit.spell ? 'cast at it' : 'attack it') + (near ? '' : ' · approaches') };
    },
    combat: Boolean(battle.round),
    surface: element.querySelector('#play-grid'),
    gesturing: () => camera?.gesturing(),
  });
  speechBubbles.sync({
    map: drawingMap,
    battle,
    surface: element.querySelector("#play-grid"),
    // Party chatter always shows; NPC/hostiles only when a local viewer can see them (fog + walls).
    canShow(actor) {
      if (!actor || actor.x == null) return false;
      // Off-floor NPCs/party must not keep chatting on this client's scene.
      if (!onViewerFloor(actor)) return false;
      if (actor.side === "party") return true;
      if (fog && !touchesArea(actor, fog.visible)) return false;
      const viewers = visionActors(battle, table ? controller : null, drawingMap);
      if (!viewers.length) return !sight;
      return viewers.some((viewer) => canSee(battle, viewer, actor, drawingMap));
    },
  });
  talkMarkers.sync({
    map: drawingMap,
    surface: element.querySelector("#play-grid"),
    marks: (context.game ? talkMarks : []).filter(mark => {
      // The tavern is common ground; elsewhere never point at someone the party cannot see.
      if (isYpHub(map) || !fog) return true;
      if (!mark.actor || !touchesArea(mark.actor, fog.visible)) return false;
      return visionActors(battle, table ? controller : null, drawingMap).some(viewer => canSee(battle, viewer, mark.actor, drawingMap));
    }),
  });
  combatCues.aimPreview(aimingWall && aimEnd ? {
    square: spellSquare,
    end: aimEnd,
    name: spellDef.name,
    rule: spellDef,
    cells: footprint ? [...footprint] : [],
  } : null);
  syncAimCursor(element.querySelector("#play-grid"));
  tableScreen.place();
  endPaint();
}

/** When an action needs a map click, show that action’s glyph as the cursor. */
function syncAimCursor(surface) {
  if (!surface) return;
  const doorCursor = surface.dataset.doorCursor;
  if (doorCursor) {
    surface.style.cursor = iconCursor(doorCursor, { size: 26, hotspot: 13 });
    surface.dataset.aimCursor = doorCursor;
    return;
  }
  const clickAim = {
    interact: "hand",
    investigate: "search",
    "use-feature": "hand",
    search: "search",
  };
  let glyph = clickAim[category] || null;
  // Move uses the default board cursor — footprints on the pointer felt too heavy.
  if (!glyph && hotbarSelection && category !== "move") {
    try {
      const entry = hotbarEntries(selectedActor()).find((item) => item.id === hotbarSelection);
      if (entry && entry.mode !== "move" && !entry.instant && !entry.inspect) glyph = entry.symbol || null;
    } catch { /* hotbar not ready during early paint */ }
  }
  if (glyph) {
    surface.style.cursor = iconCursor(glyph);
    surface.dataset.aimCursor = glyph;
  } else {
    surface.style.removeProperty("cursor");
    delete surface.dataset.aimCursor;
  }
}

function currentSquareFt() {
  if (battle.gridSquareFt === 10 || battle.gridSquareFt === 5) return battle.gridSquareFt;
  return defaultSquareFeet(map.sourceGrid);
}

function setAlignment(alignment) {
  if (!map.sourceGrid) return false;
  const geometry = gridGeometry(map, alignment, currentSquareFt());
  if (!fitsCurrentGrid(geometry, battle)) return false;
  Object.assign(map, geometry);
  projectEnvironmentZones(battle,map);
  return true;
}

function alignmentDescription() {
  return battle.gridManual ? "Saved alignment" : detectedGrid ? "Fitted to artwork" : "Adventure alignment";
}

function alignmentBaseline() {
  return detectedGrid ?? map.sourceGrid;
}

function scaleFromAlignment(alignment) {
  const baseline = alignmentBaseline();
  if (!baseline?.width || !alignment?.width) return 100;
  return Math.round((alignment.width / baseline.width) * 1000) / 10;
}

function alignmentFromScale(scalePct, current = gridDraft ?? map.printedGrid ?? map.sourceGrid) {
  const baseline = alignmentBaseline();
  const factor = scalePct / 100;
  return {
    width: baseline.width * factor,
    height: baseline.height * factor,
    x: current?.x ?? baseline.x,
    y: current?.y ?? baseline.y,
  };
}

function updateAlignmentFields() {
  const description = root()?.querySelector("#grid-align-source");
  if (description) description.textContent = alignmentDescription();
  const alignment = gridDraft ?? map.printedGrid;
  for (const field of gridFields) {
    const element = root()?.querySelector("#grid-align-" + field);
    if (element && alignment) element.value = formatPixels(alignment[field]);
  }
  const scale = root()?.querySelector("#grid-align-scale");
  if (scale && alignment) scale.value = formatPixels(scaleFromAlignment(alignment));
}

function previewAlignment(alignment, { from } = {}) {
  const feedback = root()?.querySelector("#grid-align-feedback");
  if (alignment && fitsCurrentGrid(gridGeometry(map, alignment), battle)) {
    gridDraft = alignment;
    if (feedback) feedback.textContent = "Previewing the adjusted guides. Save when the orange lines match the printed squares.";
    if (from !== "fields") {
      for (const name of gridFields) {
        const element = root()?.querySelector("#grid-align-" + name);
        if (element) element.value = formatPixels(alignment[name]);
      }
    }
    if (from !== "scale") {
      const scale = root()?.querySelector("#grid-align-scale");
      if (scale) scale.value = formatPixels(scaleFromAlignment(alignment));
    }
    paintBoard();
    return true;
  }
  if (feedback) feedback.textContent = "Enter positive spacing and keep saved pieces inside the grid.";
  paintBoard();
  return false;
}

function currentArtworkFit() {
  return normalizeArtworkFit(artFitDraft ?? battle.artworkFit);
}

function alignImage(image) {
  if (!map.sourceGrid) return;
  detectedGrid = null;
  try { detectedGrid = alignArtwork(image, map, currentSquareFt(), currentArtworkFit()); } catch { }
  if (!battle.gridManual && !gridDraft) {
    if (!setAlignment(detectedGrid ?? map.sourceGrid)) detectedGrid = null;
    updateAlignmentFields();
  }
}

function previewArtworkFit(fit) {
  const next = normalizeArtworkFit(fit);
  if (!(next.scale > 0)) {
    const feedback = root()?.querySelector("#art-fit-feedback");
    if (feedback) feedback.textContent = "Enter a positive image scale.";
    return false;
  }
  artFitDraft = next;
  const feedback = root()?.querySelector("#art-fit-feedback");
  if (feedback) feedback.textContent = "Previewing image placement. Rooms and monsters stay put — move the picture under them, then save.";
  const scale = root()?.querySelector("#art-fit-scale");
  const x = root()?.querySelector("#art-fit-x");
  const y = root()?.querySelector("#art-fit-y");
  if (scale && document.activeElement !== scale) scale.value = formatPixels(next.scale * 100);
  if (x && document.activeElement !== x) x.value = formatPixels(next.x);
  if (y && document.activeElement !== y) y.value = formatPixels(next.y);
  paintBoard();
  return true;
}

function readArtworkFit() {
  const scale = root()?.querySelector("#art-fit-scale")?.valueAsNumber;
  const x = root()?.querySelector("#art-fit-x")?.valueAsNumber;
  const y = root()?.querySelector("#art-fit-y")?.valueAsNumber;
  if (![scale, x, y].every(Number.isFinite) || !(scale > 0)) return null;
  return normalizeArtworkFit({ x, y, scale: scale / 100 });
}

function mapLoadingHost() {
  // Prefer the non-scrolling stage so pan/zoom never leaves the loader behind.
  return root()?.querySelector(".game-stage")
    ?? root()?.querySelector(".board-frame")?.parentElement
    ?? root()?.querySelector(".board-frame");
}

function syncMapLoadingOverlay() {
  const host = mapLoadingHost();
  if (!host) return;
  // Drop any loader stuck inside the scrollable board from an older mount.
  root()?.querySelector(".board-frame > .map-loading")?.remove();
  let overlay = host.querySelector(":scope > .map-loading");
  if (!artworkLoading || host.querySelector(".iso-pixel")) {
    overlay?.remove();
    return;
  }
  if (overlay) return;
  overlay = document.createElement("div");
  overlay.className = "map-loading";
  overlay.setAttribute("role", "status");
  overlay.setAttribute("aria-live", "polite");
  overlay.innerHTML = doorMarkup("Charting the map", "Unfurling the expedition…");
  host.append(overlay);
}

function updateArtwork() {
  const note = root()?.querySelector("#map-art-note");
  const picker = root()?.querySelector('[data-play="art"]');
  if (note) note.textContent = artworkNote;
  if (picker) picker.textContent = art ? "Change map image" : "Choose map image";
  // A planned map waits flat for its picture, then stands up.
  if (context?.game && dungeonView && camera && paintedCameraKey !== map.key && canPaint(map) && paintingOf(map)) {
    screenNeedsFullRedraw = true;
    redraw();
  }
  syncMapLoadingOverlay();
  paintBoard();
  syncArrival();
}

async function loadArtwork(entry, file, sharedURL) {
  // A floor drawn from its own plan has no picture to fetch.
  if ((entry ?? map).pixel) return;
  // Hub outdoor / roof-composite art is owned by syncViewerArtwork. A parallel floor
  // fetch (join, map switch, room-maps) would finish later and wipe the roof on the next paint.
  if (!file && !sharedURL && isYpHub(entry ?? map)) {
    const viewer = viewerSceneActor();
    if (viewer && occupies(viewer) && ypViewerViewMode(battle, entry ?? map, viewer).mode === "roofCutaway") {
      void syncViewerArtwork();
      return;
    }
  }
  artworkRequest?.abort();
  const request = new AbortController();
  artworkRequest = request;
  const current = () => artworkRequest === request && map.key === entry.key;
  // When a DM map has a paired player variant, prefer the clean player artwork
  // so players see the map without room numbers, trap markers, or DM annotations.
  // The DM can toggle to view DM notes via table tools if desired.
  const useDm = Boolean(battle?.showDmArtwork);
  const preferredAsset = (useDm ? entry.asset : (entry.playerAsset ?? entry.asset)) ?? entry.asset;
  const fallbackAsset = preferredAsset === entry.playerAsset ? entry.asset : (entry.playerAsset ?? null);
  const displayAsset = preferredAsset;
  const studioURL = isDungeonOpening(entry) && templateArtworkUrl(entry.module,entry.key,battle.templateArtworkId);
  if (!displayAsset && !file && !sharedURL && !studioURL) {
    art = null;
    customArtwork = null;
    artworkLoading = false;
    artworkNote = "Showing the schematic. Choose a map image to add artwork.";
    updateArtwork();
    return;
  }
  // Keep the previous frame on screen until the replacement is ready (no schematic flash).
  const previousArt = art;
  customArtwork = file || null;
  artworkLoading = true;
  artworkNote = "Loading map artwork…";
  updateArtwork();
  const timeout = setTimeout(() => request.abort(), 12000);
  try {
    let image, wdmmPreview=false, studioArtwork=false, archiveAsset=displayAsset;
    if (sharedURL) {
      const response = await fetch(sharedURL, { signal: request.signal });
      if (response.ok) image = await decodeMapImage(await response.blob(), entry);
    } else if (file) {
      image = await decodeMapImage(file, entry);
    } else {
      if (studioURL) {
        image=await fetch(studioURL,{signal:request.signal}).then(async response=>response.ok
          ? decodeMapImage(await response.blob(),entry) : null).catch(()=>null);
        studioArtwork=Boolean(image);
      }
      if (!image && current()) {
        image=await loadUndermountainArtwork(entry,decodeMapImage,{signal:request.signal,onTile:loaded=>{
          if (art===loaded && current()) scheduleBoardPaint();
        }});
        wdmmPreview=Boolean(image);
      }
      if (!image && typeof displayAsset === "string" && displayAsset.startsWith("/assets/")) {
        // Hub assets are shared via hubArtCache — do not abort the fetch with this request's
        // signal or a floor-switch abort poisons the cache and leaves a black board.
        image = await cachedHubImage(displayAsset, async () => {
          const response = await fetch(displayAsset);
          if (!response.ok) return null;
          return decodeMapImage(await response.blob(), entry);
        }).catch(() => null);
      }
      let embedded = image ? null : await mapImage(displayAsset).catch(() => null);
      if (!current()) return;
      if (!image && embedded) image = await decodeMapImage(embedded, entry).catch(() => null);
      if (!image && current()) {
        const hosted = await hostedMapImage(displayAsset, request.signal);
        if (hosted) image = await decodeMapImage(hosted, entry).catch(() => null);
      }
      // Resilient fallback: if the preferred variant fails to load, fall back to the alternate
      if (!image && fallbackAsset && fallbackAsset !== displayAsset && current()) {
        archiveAsset = fallbackAsset;
        if (typeof fallbackAsset === "string" && fallbackAsset.startsWith("/assets/")) {
          image = await cachedHubImage(fallbackAsset, async () => {
            const response = await fetch(fallbackAsset);
            if (!response.ok) return null;
            return decodeMapImage(await response.blob(), entry);
          }).catch(() => null);
        }
        const fbEmbedded = image ? null : await mapImage(fallbackAsset).catch(() => null);
        if (fbEmbedded) image = await decodeMapImage(fbEmbedded, entry).catch(() => null);
        if (!image && current()) {
          const fbHosted = await hostedMapImage(fallbackAsset, request.signal);
          if (fbHosted) image = await decodeMapImage(fbHosted, entry).catch(() => null);
        }
      }
    }
    if (!current()) return;
    if (image) {
      if (!wdmmPreview && !studioArtwork && !file && !sharedURL) alignUndermountainFallback(entry,image,archiveAsset);
      art = image;
      artKeys.set(image, entry.key);
      customArtwork = file;
      if (!table) alignImage(image);
      artworkNote = sharedURL ? "Shared map artwork." : file ? "Using your map image." : (entry.playerAsset && !useDm) ? "Player map artwork (hidden DM notes)" + (entry.artist ? " by " + entry.artist : "") + "." : (entry.playerAsset && useDm) ? "DM map artwork with annotations" + (entry.artist ? " by " + entry.artist : "") + "." : entry.artist ? "Map artwork by " + entry.artist + "." : displayAsset?.startsWith?.("/assets/") ? "Hub map artwork loaded." : "Map artwork loaded from 5etools.";
      if (wdmmPreview) artworkNote="Map artwork by Tych Maps.";
      if (studioArtwork) artworkNote="Map Studio artwork.";
      if (file && map.sourceGrid && !table) {
        calibrateGrid = true;
        if ((battle.gridOverlay ?? "artwork") === "artwork") battle.gridOverlay = "printed";
        artworkNote = "Using your map image. Move the picture under the rooms (image scale / shift), then save placement. Grid guides are optional.";
      }
    } else if (!previousArt) {
      art = null;
      customArtwork = null;
      artworkNote = "Map artwork is unavailable. Showing the schematic.";
    } else {
      artworkNote = "Map artwork is unavailable. Keeping the previous view.";
    }
  } catch (error) {
    if (!current()) return;
    if (!previousArt) {
      art = null;
      customArtwork = null;
    }
    artworkNote = file
      ? (error instanceof Error && error.message.includes("aspect ratio") ? error.message : "The map image could not be read.")
      : previousArt ? "Map artwork is unavailable. Keeping the previous view." : "Map artwork is unavailable. Showing the schematic.";
  } finally {
    clearTimeout(timeout);
    if (current()) {
      artworkLoading = false;
      if (calibrateGrid) redraw();
      else updateArtwork();
    }
  }
}

async function decodeHubAsset(url, signal) {
  if (!url) return null;
  try {
    if (typeof url === "string" && (url.startsWith("/assets/") || url.startsWith("/api/"))) {
      return await cachedHubImage(url, async () => {
        const response = await fetch(url, { signal });
        if (!response.ok) return null;
        return decodeMapImage(await response.blob(), null);
      });
    }
    const embedded = await mapImage(url).catch(() => null);
    if (embedded) return decodeMapImage(embedded, map).catch(() => null);
  } catch { /* aborted / missing */ }
  return null;
}

/** Outdoor roof cutaway / floor art for the local viewer's actor. */
async function syncViewerArtwork() {
  const actor = viewerSceneActor();
  if (!isYpHub(map) || map.pixel) {
    if (map.pixel) { artworkRequest?.abort(); art = null; artworkNote = ""; sceneViewSignature = ""; }
    roofArt = null; roofCutaway = false;
    return;
  }
  // Even mid-transition (no token yet), still load this floor's art — otherwise cellar/2nd
  // paint as a black fog void until something else triggers a reload.
  if (!actor || !occupies(actor)) {
    roofArt = null; roofCutaway = false;
    const plain = "plain:" + map.key;
    if (sceneViewSignature !== plain || !art) {
      sceneViewSignature = plain;
      await loadArtwork(map);
    }
    return;
  }
  const view = ypViewerViewMode(battle, map, actor);
  const templateArt = templateArtworkUrl(map.module,map.key,battle.templateArtworkId);
  // Mode/floor only — never key on x,y or every step reloads art and busts the board cache.
  const signature = [view.mode, view.baseMapKey, view.roofAsset || "", actor.sceneKey || map.key,templateArt || ""].join("|");
  if (signature === sceneViewSignature && art) return;
  const previousParts = sceneViewSignature.split("|");
  const previousMode = previousParts[0];
  const previousBase = previousParts[1];
  const previousTemplate = previousParts[4];
  sceneViewSignature = signature;
  if (view.mode === "interior") {
    roofArt = null; roofCutaway = false;
    // Reload whenever the floor art underlay changes — not only when leaving roof cutaway.
    // Otherwise 1st→cellar / 2nd→3rd keeps the previous painting under the new fog (strange lock-in).
    if (!art || previousMode === "roofCutaway" || previousMode === "roofOnly" || previousMode === "roofOverInterior"
        || previousBase !== view.baseMapKey || previousTemplate !== (templateArt || "")) {
      await loadArtwork(map,null,templateArt);
      if (templateArt && !art) await loadArtwork(map);
    } else updateArtwork();
    return;
  }
  // Outdoor: interior underlay + roof punched by current vision on the live overlay.
  artworkRequest?.abort();
  const request = new AbortController();
  artworkRequest = request;
  artworkLoading = true;
  artworkNote = art ? "Updating map artwork…" : "Loading map artwork…";
  updateArtwork();
  try {
    const base = ypMapByKey(view.baseMapKey) ?? map;
    const [baseImage, overlay] = await Promise.all([
      decodeHubAsset(templateArt || base.asset || base.key, request.signal),
      decodeHubAsset(view.roofAsset, request.signal),
    ]);
    if (artworkRequest !== request) return;
    if (baseImage) art = baseImage;
    roofArt = overlay;
    roofCutaway = Boolean(overlay);
    artworkNote = baseImage
      ? (overlay ? "Rooftop cutaway — look through windows and open doors." : "Hub map artwork loaded.")
      : "Map artwork is unavailable. Showing the schematic.";
    prefetchHubArtwork();
  } finally {
    if (artworkRequest === request) {
      artworkLoading = false;
      updateArtwork();
    }
  }
}

/**
 * Switch this client's map scene UI to the floor of `actor` without forcing other clients.
 * Hydrates floor scenery from world.maps when the room focus currentMap differs.
 */
async function adoptViewerFloor(state, actor, { resetCamera = true } = {}) {
  const available = moduleMapsOrBuiltin(state.currentMap?.module || moduleId) ?? maps;
  const destination = viewerFloorMap(state, actor, available);
  if (!destination) return;

  const sameFloor = map?.key === destination.key;
  if (!sameFloor) {
    artworkRequest?.abort();
    artworkRequest = null;
    if (resetCamera) {
      camera?.destroy();
      camera = null;
      focusedGameMap = null;
    }
    tokenMotion.reset();
    resetCombatPresentation();
    speechBubbles.clear();
    talkMarkers.clear();
    tokenHover.clear();
    art = null;
    roofArt = null; roofCutaway = false;
    sceneViewSignature = "";
    customArtwork = null;
    detectedGrid = null;
    gridDraft = null;
    artFitDraft = null;
    calibrateGrid = false;
    map = structuredClone(destination);
    const scene = state.world?.maps?.[map.key];
    const squareFt = (map.key === state.currentMap.key ? state.battle.gridSquareFt : undefined) ?? scene?.environment?.gridSquareFt ?? null;
    if (map.sourceGrid) Object.assign(map,gridGeometry(map,scene?.alignment ?? map.sourceGrid,squareFt));
    moduleId = map.module;
    room = startingRegion(map);
    cursor = null;
    queuedMove = null;
    pathPreview = null;
    previewMessage = "";
    spellSquare = null;
    pendingSquare = null;
    resetActionSelection();
    tavernTalk = null;
    objectTarget = null; bodyPlacement = ""; featureTargetId = ""; interactionPosition = null;
    pendingInteract = null;
    selectedSpawnId = "";
    tool = "move";
    category = "move";
    // Show cached floor art immediately so a rejected save / slow fetch cannot strand a black void.
    art = cachedHubImageSync(map.asset || map.key);
  }
  // Full actor ledger + this floor's scenery (fog/walls/features). Clears foreign fog when off-focus.
  battle = clientFloorBattle(state, map);
  maps = roomMapChoices(state, available);
  if (table) table.state = state;
  else previewState = state;
  // A bout's arena is gone once it is over, so it is never the map to come back to.
  if (!state.bout) {
    preferredGame = { module: moduleId, map: map.key };
    try { localStorage.setItem(activeMapKey, JSON.stringify(preferredGame)); } catch { /* ignore */ }
  }
  // Await hub floor art so cellar/2nd/3rd never flash a black fog board before the webp lands.
  await syncViewerArtwork();
  if (!isYpHub(map) && !art && (map.asset || map.playerAsset)) await loadArtwork(map);
}

async function completeExpeditionTravel(result) {
  const nextMap = await resolveExpeditionMap(result.travel ?? result.travelExpedition);
  if (nextMap.module === "LMoP" && nextMap.id === "1ab" && (nextMap.regions?.length ?? 0) < 3) {
    throw new Error("Attach your 5etools archive so Cragmaw Hideout can load its rooms, creatures, and map art.");
  }
  const previous = table ? tableState() : commitRoomState(previewState ?? {}, map, battle);
  const moved = result.travelExpedition ? travelExpedition(previous, nextMap) : travelRoom(previous, nextMap);
  const destination = moved.currentMap;
  const active = roomBattle(moved, destination);
  const returningDelve=isDelve(map) && isYpHub(destination);
  if (returningDelve) {
    // Walking out of an unfinished delve gives it up: nothing found there comes along unbanked.
    const result = delveResult(active) ?? finishDelve(active,map,delveOutcome(active,map));
    if (result) for (const partyId of new Set(active.actors.filter(isPlayerCharacter).map(actorPartyId))) {
      const payout=active.story.delveRun?.payout;
      if(!saveDelveResult(active,partyId,result.id,result,payout))creditDelvePayout(active,partyId,payout);
    }
    if (active.story) delete active.story.delveRun;
  }
  // Going down a floor. Before the floor is furnished, so a hero who gets up is stood with the others.
  if (isDelve(map) && isDelve(destination) && destination.key !== map.key) stairsRest(active);
  await prepareExpeditionScene(destination, active);
  if (isGoblinAmbush(destination)) seedGoblinAmbush(destination, active);
  if (destination.module === "LMoP" && destination.id === "1ab") {
    const hostiles = active.actors.filter((actor) => actor.side === "hostile" || actor.side === "neutral");
    if (!hostiles.length) {
      throw new Error("Cragmaw Hideout did not load its creatures. Re-attach the 5etools archive and try again.");
    }
  }
  for (const member of active.actors.filter((entry) => entry.side === "party")) discoverStory(active, destination, member);
  rememberVision(active, destination);
  const state = commitRoomState(moved, destination, active, moved.alignment);
  adoptTravelMap(destination, active, state);
  if (table) rooms = rememberRoom(table.id, destination, state);
  if (!table) {
    if(returningDelve)reconcileControlledEconomy();
    saveBattle(map, battle);
  }
}

/** Reset camera/art/selection when hub stairs or expedition travel changes the active map. */
function adoptTravelMap(destination, active, state) {
  artworkRequest?.abort();
  artworkRequest = null;
  camera?.destroy();
  camera = null;
  focusedGameMap = null;
  tokenMotion.reset();
  resetCombatPresentation();
  speechBubbles.clear();
  tokenHover.clear();
  art = null;
  roofArt = null; roofCutaway = false;
  sceneViewSignature = "";
  customArtwork = null;
  detectedGrid = null;
  gridDraft = null;
  artFitDraft = null;
  calibrateGrid = false;
  map = structuredClone(destination);
  if (map.sourceGrid) Object.assign(map, gridGeometry(map, state.alignment ?? map.sourceGrid));
  battle = active;
  moduleId = map.module;
  room = startingRegion(map);
  cursor = null;
  queuedMove = null;
  pathPreview = null;
  previewMessage = "";
  spellSquare = null;
  pendingSquare = null;
  resetActionSelection();
  tool = "move";
  category = "move";
  maps = roomMapChoices(state, moduleMapsOrBuiltin(moduleId) ?? [destination]);
  if (table) table.state = state;
  else previewState = state;
  preferredGame = { module: moduleId, map: map.key };
  try { localStorage.setItem(activeMapKey, JSON.stringify(preferredGame)); } catch { }
  if (isYpHub(map)) void syncViewerArtwork();
  else loadArtwork(map);
}

function useMap(entry,{fresh=false}={}) {
  if(!table && previewState?.currentMap?.module===entry.module && previewState.currentMap.key!==entry.key && battle?.round){status='Finish combat before changing maps.';return;}
  tokenMotion.reset(); queuedMove = null;
  tokenHover.clear();
  artworkRequest?.abort();
  artworkRequest = null;
  camera?.destroy();
  camera = null;
  artworkNote = "";
  customArtwork = null;
  detectedGrid = null; gridDraft = null; artFitDraft = null;
  map = entry;moduleId=entry.module;setSpellRuleContext(loadSpellRules());
  const boardView=boardViewFor(entry.key);
  if(boardView){maps=[entry];previewState=null;}
  storyOpen = false;
  let saved;
  if(previewState?.currentMap?.module===entry.module){previewState=travelRoom(commitRoomState(previewState,previewState.currentMap,roomBattle(previewState),previewState.alignment),entry);saved=roomBattle(previewState,entry);}
  else if(!fresh && !previewState && battles[entry.key])saved=structuredClone(battles[entry.key]);
  else previewState=null;
  battle=saved ?? (boardView ? boardView.setup(newBattle()) : {...newBattle(),authoredLighting:true});battle.spellRules=loadSpellRules();
  if (isDungeonOpening(entry)) map = alignUndermountainGrid({...entry},battle.gridManual);
  battle.actors.forEach(applyHestiasFury);battle.actors.forEach(applyVernalbloom);battle.actors.forEach(actor=>applyThundersmith(actor));battle.actors.forEach(syncItemSpells);
  const migrated = map.sourceGrid && saved && !saved.alignedGrid;
  if (map.sourceGrid) {
    Object.assign(map, gridGeometry(map));
    migrateGridState(map, battle);
    if (battle.gridManual) setAlignment(battle.gridManual);
  }
  if (map.module === "training" && !saved && !boardView) battle.actors = trainingActors();
  const repaired = repairWallPlacement(map, battle);
  art = null; selectedId = ""; targetId = ""; combatChoice = ""; cursor = null;
  room = startingRegion(map);
  selectedCreature = 0; tool = context?.game ? "move" : "room"; status = "";
  pathPreview = null; previewMessage = ""; spellSquare = null; pendingSquare = null;
  saveBattle();
  if (map.module !== "training") {
    loadArtwork(map);
    ensureScene(map, battle);
  }
}

function repairWallPlacement(entry, state) {
  const walls = mapWalls(entry);
  if (state.round) return false;
  const taken = new Set(state.actors.filter(occupies).flatMap(a => actorCells(a).map(c => keyAt(c.x, c.y))));
  const rows = entry.floorRows ?? walls?.rows;
  const floor = rows ? Object.entries(rows).flatMap(([y, spans]) => spans.flatMap(([first, last]) =>
    Array.from({ length: last - first + 1 }, (_, i) => ({ x: first + i, y:Number(y) })))) : Array.from({ length: entry.cols * entry.rows }, (_, i) => ({ x: i % entry.cols, y: Math.floor(i / entry.cols) }));
  const allowed = (cell) => mapFloor(entry, cell.x, cell.y) && !taken.has(keyAt(cell.x, cell.y)) && !["wall","chasm","solid","deep"].includes(state.terrain[keyAt(cell.x, cell.y)]);
  let changed = false;
  for (const actor of state.actors.filter(occupies)) {
    // Sitting in a boat is no mistake, though nobody can stand on open water.
    if (canStand(state, actor, actor.x, actor.y, entry) || boatOf(state, actor)) continue;
    const origin = entry.regions.find((region) => areaKey(region) === actor.origin);
    const roomCells = origin ? regionCells(entry, origin).filter(allowed) : [];
    const cells = (roomCells.length ? roomCells : floor.filter(allowed)).filter(c => canStand(state, actor, c.x, c.y, entry));
    const distance = (cell) => Math.hypot(cell.x - actor.x, cell.y - actor.y);
    const [next] = cells.sort((a, b) => distance(a) - distance(b));
    if (!next) continue;
    taken.delete(keyAt(actor.x, actor.y));
    placeToken(state, actor, next.x, next.y, entry);
    taken.add(keyAt(next.x, next.y));
    changed = true;
  }
  return changed;
}

function selectedActor() {
  if (battle.classReaction) return battle.actors.find(actor => actor.id === battle.classReaction.actor) ?? currentActor(battle);
  const selected = battle.actors.find(({id})=>id===selectedId);
  if (context?.game && battle.round && canControl(selected) && exploringMovement(battle,selected)) return selected;
  const active = currentActor(battle);
  // On the DM's turns the players' screens stay on their own character.
  if (context?.game && active && active.side !== "party" && dmRun(battle) && !amDm()) {
    return (canControl(selected) ? selected : null) ??
      battle.actors.find(actor => actor.side === "party" && table && battle.controllers?.[actor.id] === controller) ?? selected;
  }
  if (context?.game && active?.side === "party") {
    const group = sharedTurnGroup(battle).filter(canControl), ready = group.filter(actor => !battle.sharedEnded?.[actor.id]);
    // On the other side's turn in a bout, your screen stays on your own fighter.
    if (!group.length && battle.boutId) {
      const own = canControl(selected) ? selected : battle.actors.find(actor => actor.side === "party" && battle.controllers?.[actor.id] === controller);
      if (own) return own;
    }
    return ready.find(({ id }) => id === selectedId) ?? ready[0] ?? group.find(({ id }) => id === selectedId) ?? group[0] ?? active;
  }
  return active ?? selected;
}
/** Whether this screen holds the DM's seat: it runs the monsters and sees everything. */
/** A window opened to show the players the board: it sees what they may see and can change nothing. */
const spectating = new URLSearchParams(globalThis.location?.search ?? "").get("screen") === "players";
const hostRole = () => !spectating && table?.role === "dm";
function amDm() { return !spectating && isDm(battle, controller, Boolean(table)); }
/** At a real table a player walks only on their turn and only as far as their speed. */
const walksFromSheet = () => tableOn(battle) && !amDm();
// Between their turns a player is only looking, so no walk is drawn under the pointer.
const waitingTurn = () => walksFromSheet() && !(battle.tracker?.round && battle.controllers?.[currentEntry(battle)?.id] === controller);
function canControl(actor) {
  if (spectating) return false;
  if (actor && actor.side !== "party" && amDm()) return !actor.surrendered && !actor.escaped;
  if (actor?.side !== "party") return false;
  // Befriended kennel wolves are AI allies — never player-controllable.
  if (actor.kennelAlly || companionInitiativeOwner(actor)) return false;
  const owner = table && battle.controllers?.[actor.summoner ?? actor.id];
  // Nor in a bout may you pick up a spare fighter on a side somebody else is playing.
  if (!owner && table && battle.boutId && battle.actors.some(other => other.side === "party" && actorPartyId(other) === actorPartyId(actor) &&
      battle.controllers?.[other.id] && battle.controllers[other.id] !== controller)) return false;
  return !owner || owner === controller;
}
function requireControl(actor) {
  if (actor?.side === "hostile" && !canControl(actor)) throw new Error((dmRun(battle) ? "The DM controls " : "The game controls ") + actor.name + ".");
  if (actor?.kennelAlly || companionInitiativeOwner(actor)) throw new Error(actor.name + " follows the party on their own.");
  if (!canControl(actor)) throw new Error("Wait for " + (actor?.name ?? "the active character") + " to act.");
}
function presentKennelResult(result) {
  if (!result) return;
  if (result.status) status = result.status;
  if (result.toast) storyToasts.show(result.toast, { force: true, duration: 10000 });
  if (result.engage) pullAlertedDen(battle, map);
}
function presentAdventureApproach(actor) {
  const [event]=runAdventureHooks('approach',battle,map,{actor});
  if (!event) return false;
  if (event.kind==='flood') presentFloodResult(event.result);
  if (event.status) status=event.status;
  return true;
}
function presentFloodResult(result) {
  if (!result) return;
  if (result.status) status = result.status;
  if (result.toast) storyToasts.show(result.toast, { force: true, duration: 11000 });
  if (result.lookout && result.spotted) {
    beginCombat(result.spotted, result.lookout, true);
  }
}
function presentLedgeResult(result) {
  if (!result) return;
  if (result.status) status = result.status;
  if (result.toast) storyToasts.show(result.toast, { force: true, duration: 9000 });
}
function presentAmbushResult(result) {
  if (!result) return;
  if (result.status) status = result.status;
  if (result.toast) storyToasts.show(result.toast, { force: true, duration: 11000 });
  // Ambush title only after the goblins spring — keep room header in sync.
  if (result.engage && isGoblinAmbush(map) && table?.state?.room) {
    const sprungTitle = map.title || "Triboar Trail — Goblin Ambush";
    table.state.room = { ...table.state.room, name: sprungTitle, updatedAt: Date.now() };
  }
}
function onlinePlayerIds(players) {
  const online = new Set((players ?? []).filter((player) => player.online).map((player) => player.id));
  // Never drop our own claims on a brief heartbeat glitch.
  online.add(controller);
  return online;
}
/** One shared-room client drives NPC/auto turns so dice and writes don't race. */
function autoCombatDriver(connection = table, currentBattle = battle) {
  if (!connection) return controller;
  const online = onlinePlayerIds(connection.players);
  const claimed = [...new Set(Object.values(currentBattle?.controllers || {}).filter((id) => id && online.has(id)))].sort();
  if (claimed.length) return claimed[0];
  return [...online].sort()[0] || controller;
}
function drivesAutoCombat(connection = table) {
  if (!connection) return true;
  if (!connection.online) return false;
  return autoCombatDriver(connection) === controller;
}
function queueRemoteTableState(connection, snapshot) {
  if (!connection || !(snapshot?.revision > connection.revision)) return;
  if (!connection.pendingRemote || snapshot.revision > connection.pendingRemote.revision) {
    connection.pendingRemote = snapshot;
  }
}

/** Prefer the newest committed snapshot the client already has over a stale 409 body. */
function newestCommittedSnapshot(connection, conflict) {
  return pickNewestSnapshot(
    conflict,
    connection?.pendingRemote,
    connection?.state != null ? { state: connection.state, revision: connection.revision } : null,
  );
}
function flushPendingTableState(connection) {
  if (table !== connection || connection.writing || camera?.gesturing()) return false;
  const pending = connection.pendingRemote;
  if (!pending || !(pending.revision > connection.revision)) {
    // A save acknowledgment can supersede and clear the snapshot before this flush.
    connection.pendingRemote = null;
    replayLivePatches(connection);
    return false;
  }
  connection.pendingRemote = null;
  connection.chromeDirty = false;
  applyTableState(connection, pending, { remote: true });
  tableMessage = "";
  connection.online = true;
  scheduleSoftRedraw();
  // A recovery snapshot may have waited here during a local save — finish patches now.
  replayLivePatches(connection);
  return true;
}

function renderDeferredChrome(connection) {
  if (table !== connection || connection.writing || camera?.gesturing() || !connection.chromeDirty) return false;
  connection.chromeDirty = false;
  scheduleSoftRedraw();
  return true;
}

let boardPaintFrame = 0;
function scheduleBoardPaint() {
  // A pending soft redraw repaints the board at its end; never queue both for one frame.
  if (boardPaintFrame || softRedrawFrame) return;
  if (animationPaintFrame) {
    cancelAnimationFrame(animationPaintFrame);
    animationPaintFrame=0;
  }
  boardPaintFrame = requestAnimationFrame(() => {
    boardPaintFrame = 0;
    if (root() && context?.game) paintBoard();
  });
}

let softRedrawFrame = 0;
/** Coalesce routine remote updates so a six-player burst paints at most once per frame. */
function scheduleSoftRedraw() {
  if (softRedrawFrame) return;
  // The soft redraw finishes with paintBoard(); drop any board-only frame it supersedes.
  if (boardPaintFrame) {
    cancelAnimationFrame(boardPaintFrame);
    boardPaintFrame = 0;
  }
  if (animationPaintFrame) {
    cancelAnimationFrame(animationPaintFrame);
    animationPaintFrame=0;
  }
  // Background tabs get no animation frames, so the nudge cannot wait for the repaint.
  turnNudge.update(turnWaiting());
  scheduleLootRolls();
  softRedrawFrame = requestAnimationFrame(() => {
    softRedrawFrame = 0;
    if (root() && context?.game) redraw({ soft: true });
  });
}

/** Token-only updates can land mid-pan; map or grid changes must wait for the gesture to end. */
function canApplyDuringGesture(snapshot) {
  const incoming = snapshot?.state?.currentMap;
  if (!incoming || incoming.key !== map.key || isYpHub(map)) return false;
  if (isDungeonOpening(map)) return map.layoutVersion===incoming.layoutVersion && map.roomContentVersion===incoming.roomContentVersion &&
    sameUndermountainGrid(map,incoming);
  const alignment = snapshot.state.world?.maps?.[map.key]?.alignment
    ?? (incoming.key === map.key ? snapshot.state.alignment : null);
  return JSON.stringify(map.printedGrid ?? null) === JSON.stringify(alignment ?? null);
}
function blockedClaimReleases(connection = table) {
  if (!connection) return new Map();
  return connection.claimReleaseBlocked ??= new Map();
}
/** Forget release failures once the owner is back online or the claim changed. */
function pruneClaimReleaseBlocks(connection, players) {
  const blocked = blockedClaimReleases(connection), online = onlinePlayerIds(players);
  for (const [actorId, owner] of blocked) {
    if (online.has(owner) || battle.controllers?.[actorId] !== owner) blocked.delete(actorId);
  }
}
/** Claims worth releasing: offline owner, same claim, and not already refused by the server. */
function offlineClaimReleases(connection, players) {
  if (!connection || !battle?.controllers || isDelve(map)) return [];
  const online = onlinePlayerIds(players), blocked = blockedClaimReleases(connection), releases = [];
  for (const actor of battle.actors.filter((entry) => entry.side === "party")) {
    const owner = battle.controllers[actor.id];
    if (!owner || online.has(owner) || blocked.get(actor.id) === owner) continue;
    const party=actorPartyId(actor);
    if(isYpHub(map)&&(battle.story?.delve?.[party]?.proposal||delvePlan(battle,party)))continue;
    releases.push({ actor, owner });
  }
  return releases;
}
function clearOfflineClaim(release) {
  if (!release || battle.controllers?.[release.actor.id] !== release.owner) return "";
  delete battle.controllers[release.actor.id];
  return release.actor.name;
}
/** Background cleanup after a poll. Handle one claim at a time so a protected
 *  claim (another signed-in account) cannot block other releases. The server is
 *  right to refuse those; remember it and stop retrying/showing the error. */
function releaseOfflineClaims(connection, players) {
  if (table !== connection || !connection || connection.writing || camera?.gesturing()) return;
  pruneClaimReleaseBlocks(connection, players);
  const [release] = offlineClaimReleases(connection, players);
  if (!release) return;
  void interact(() => {
    const released = clearOfflineClaim(release);
    if (released) {
      log(battle, released + " was released (player away). Claim them or wait for the turn to skip.");
    }
  }, { quietError: true, onError(error) {
    if (error?.status !== 403) return;
    blockedClaimReleases(connection).set(release.actor.id, release.owner);
  }});
}
function revealStory(previous) {
  if (storyVersion(battle) <= previous || battle.round && !isDelve(map)) return;
  // Don't yank the Story journal open — toast new passages so play keeps moving.
  // Loading into an already-filled journal seeds "seen" instead of replaying the trail.
  if (previous === 0 && (battle.story?.discoveries?.length ?? 0) > 1) {
    storyToasts.remember(battle,adventureViewerParty());
    return;
  }
  storyToasts.reveal(battle,adventureViewerParty());
}
function mapPoint(square) {
  const [x, y] = cellCenter(map, square);
  return { x: x / map.width, y: y / map.height };
}
function cameraToken() {
  const actor = selectedActor();
  return actor && occupies(actor) ? cameraActorPoint(actor) : null;
}
function cameraActorPoint(actor) {
  const halfSpan = (tokenSize(actor)-1)/2;
  return mapPoint({x:actor.x+halfSpan,y:actor.y+halfSpan});
}
function entryCameraPoint() {
  const selected = selectedActor();
  const present = actor => isPlayerCharacter(actor) && occupies(actor)
    && (!actor.sceneKey || actor.sceneKey === map.key);
  const party = battle.actors.filter(present);
  const owned = party.filter(actor => table && battle.controllers?.[actor.id] === controller);
  const actor = owned.find(actor => actor.id === selectedId) ?? owned[0]
    ?? party.find(actor => actor === selected) ?? party.find(actor => actor.id === selectedId) ?? party[0];
  return actor ? cameraActorPoint(actor) : cameraToken();
}
function actionButton(label, action, options = {}) {
  return `<button class="button ${options.primary ? "primary" : "outline"} small"
    type="button" data-play="${action}"${options.id ? ' data-id="' + escape(options.id) + '"' : ""}
    ${options.label ? ' aria-label="' + escape(options.label) + '"' : ""}
    ${options.disabled ? " disabled" : ""}>${escape(label)}</button>`;
}
function option(value, label, selected, details) {
  return choiceOption(value,label,{...details,selected});
}
function field(label, name, options, extra = "", picker = {}) {
  if (longChoiceList(options.length) || picker.sorts && options.length>1) {
    return choiceSelect(label,{id:name,className:'play-field',options:options.join(''),attrs:extra,...picker});
  }
  return `<label class="play-field"><span id="${name}-label">${label}</span><span class="select-field"><select id="${name}" aria-labelledby="${name}-label" ${extra}>${options.join("")}</select>${icon("down", 15)}</span></label>`;
}
function input(label, id, value, type = "text", extra = "") {
  return `<label class="play-field"><span>${label}</span><input id="${id}" type="${type}" value="${escape(value)}" ${extra}></label>`;
}
function choices(actor) {
  if (!actor) return [];
  const weapons = classWeapons(actor, battle, {strikes:true}).flatMap((weapon) => weapon.thrown && !weapon.bonusAttack ? [weapon, { ...weapon, ...weapon.thrown, name: weapon.name + " (thrown)" }] : [weapon]);
  const breath = battle.round && condition(actor, "Dragon’s Breath");
  const exhale = breath ?
    [{ mode: "spell", name: breath.label ?? "Exhale Dragon’s Breath", usable: true, data: { key: "exhale dragons breath", edition: "2014", name: breath.label ?? "Dragon’s Breath", level: 0 } }] : [];
  return [
    ...weapons.map((weapon) => ({
      mode: "weapon", name: weapon.name, data: weapon, usable: Number.isFinite(weapon.bonus) && Boolean(diceTerms(weapon.damage)),
    })),
    ...[...actor.spells,...replicaSpells(actor),...scrollSpells(actor,{includeIdentify:context?.game})].map((spell) => ({
      mode: "spell", name: spell.castUsage?.replica ? spell.name+' · '+spell.grantedBy : spell.label ?? spell.name, data: spell,
      usable: spell.prepared !== false && spellHasAutomation(spell,battle.spellRules),
      manual: spell.prepared !== false && !spell.customUse && Boolean(spell.reference) &&
        spell.edition === "2014" && (["action", "bonus", "reaction"].includes(spell.timing) ||
          spell.importedWorkbook && spell.castSeconds>0),
    })),
    ...exhale,
    ...(actor.potions ?? []).map(potion => ({ mode: "potion", name: potion.name + " (" + potion.quantity + ")", data: potion, usable: potion.quantity > 0 })),
    { mode: "custom", name: "Custom strike", usable: true },
  ];
}

function combatSelection(actor, visible) {
  const list = choices(actor);
  const weapons = context.game && category === "weapon";
  const firstWeapon = weapons && combatChoice === "" ? list.findIndex((entry) => entry.mode === "weapon" && entry.usable) : -1;
  const index = firstWeapon >= 0 ? String(firstWeapon) : combatChoice;
  const choice = index === "" ? null : list[Number(index)];
  const rule=choice?.mode==="spell" && supportedSpell(choice.data.reference || choice.data.key)?.definition;
  const revival=rule?.effects?.find(block=>block.kind==="revive")?.revive;
  if (revival) visible=visibleTokens(undefined,{includeDefeated:true});
  const targets = battle.actors.filter(entry => onViewerFloor(entry) && (!visible || visible.has(entry.id)) &&
    (revival ? resurrectionTarget(battle,entry,map,revival.within) : occupies(entry)));
  let target = targets.find((entry) => entry.id === targetId);
  if (!target && weapons && choice && actorIsUp(actor) && occupies(actor)) {
    const weapon = choice.data;
    const range = weapon?.normalRange ? weapon.longRange || weapon.normalRange : weapon?.reach || 5;
    const foes = targets.filter((entry) => isCombatFoe(actor, entry) && actorIsUp(entry))
      .sort((a, b) => {
        const rivalBias = (isAttackablePc(actor, a) && !sameParty(actor, a) ? 0 : 1) - (isAttackablePc(actor, b) && !sameParty(actor, b) ? 0 : 1);
        return (a.side === "hostile" ? 0 : 1) - (b.side === "hostile" ? 0 : 1) || rivalBias || distanceFt(actor, a) - distanceFt(actor, b);
      });
    // A companion may be chosen, but is never picked for you outside a duel: the next swing after a kill must not find them.
    target = foes.find((enemy) => (enemy.side === "hostile" || isPvpCombat(battle) || !sameParty(actor, enemy)) &&
      distanceFt(actor, enemy) <= range && lineClear(battle, actor, enemy, map)) ?? foes.find(entry => entry.side === "hostile") ?? null;
  }
  return { list, index, choice, targets, target };
}

function hotbarEntries(actor = selectedActor()) {
  if (!actor) return [];
  const sheet = importedCharacter(actor) ?? battle.sheets?.[actor.id];
  const entries = buildActionBar(actor, battle, choices(actor), { canAct: canControl(actor), features: sheet?.rulesDetails?.classDetails?.features ?? [], filter: hotbarFilter, map });
  if (table?.writing) for (const entry of entries) if (!entry.inspect) entry.reason = 'Saving your previous action…';
  return entries;
}

function hotbarUtilities(actor) {
  const lit=activeHandLight(actor,battle);
  // Torches and lanterns stay usable even on legacy-bright maps — lighting still consumes the item
  // and carries into authored darkness. Vision only follows hand lights when the scene is authored.
  const lights=lit
    ? actionButton('Set down '+lit.name,'manage-light',{id:'drop'})+actionButton('Extinguish','manage-light',{id:'extinguish'})
    : (canLightTorch(actor)?actionButton('Light torch','manage-light',{id:'torch'}):'')+
      (canLightLantern(actor)?actionButton('Light lantern','manage-light',{id:'lantern'}):'');
  const skills = Object.entries(actor?.skillBonuses ?? {}).filter(([, bonus]) => Number.isFinite(bonus));
  const barbs=actor?.reactions?.find(entry=>entry.reference===silveryBarbsRef);
  const allies=barbs ? battle.actors.filter(ally=>ally.id!==actor.id && sameParty(actor,ally) && actorIsUp(ally)) : [];
  return `<div class="hotbar-utilities">
    ${lights?`<div class="play-action-row">${lights}</div>`: ''}
    ${barbs && allies.length ? `<form id="silvery-barbs-beneficiary" class="play-form">
      ${field('Silvery Barbs advantage','barbs-ally',[option(actor.id,'Self',!allies.some(ally=>ally.id===barbs.beneficiaryId)),
        ...allies.map(ally=>option(ally.id,ally.name,ally.id===barbs.beneficiaryId))])}
      <button class="button outline small" type="submit">Set recipient</button>
    </form>` : ''}
    ${!battle.round ? '<div class="play-action-row">' + actionButton('Rest · '+shortRestsLeft(battle,actorPartyId(actor))+' short rests left', 'game-rest') + '</div>' : ''}
    ${skills.length ? `<form id="class-skill-form" class="play-form">${field('Skill check', 'class-skill', skills.map(([name]) => option(name, name)))}<button class="button outline small" type="submit">Roll check</button></form>` : ''}</div>`;
}

function restScope(actor) {
  return JSON.stringify([table?.id,map.key,actor?.id,actor?.x,actor?.y,battle.round,battle.rest?.tableChoices?.[map.key]]);
}

function restChoicesFor(actor) {
  const scope=restScope(actor);
  if (restDraft?.scope!==scope) restDraft={scope,watchId:'',confirmed:false,spendRation:false};
  return restDraft;
}

function currentCampChoices(panel) {
  const draft=restChoicesFor(selectedActor());
  return panel?.querySelector('[data-camp]')?.dataset.camp===draft.scope ? draft : null;
}

function updateRestButtons(panel) {
  if (!panel) return;
  const confirmed=panel.querySelector('#rest-confirm')?.checked ?? true;
  if (restPending) panel.setAttribute('aria-busy','true');
  else panel.removeAttribute('aria-busy');
  for (const button of panel.querySelectorAll('[data-rest-available]')) {
    button.disabled=restPending || button.dataset.restAvailable==='false' || !confirmed;
  }
}

async function attemptRest(long,panel) {
  if (restPending) return;
  const connection=table;
  const choices=currentCampChoices(panel);
  if (!choices) { redraw({soft:true}); return; }
  const request={...choices};
  restPending=true;
  updateRestButtons(root()?.querySelector('.rest-flyout'));
  try {
    let outcome;
    const saved=await interact(async()=>{
      const leader=selectedActor();
      if (connection!==table || restScope(leader)!==request.scope) throw Error('The camp changed. Review the rest options again.');
      requireControl(leader);
      if (leader.side!=='party') throw Error('Select a party member to rest.');
      const {watchId,spendRation,confirmed}=request;
      outcome=await takeDungeonRest(battle,map,long,{leaderId:leader.id,watchId:watchId||undefined,spendRation,confirmed});
      const label=long?'Long rest':'Short rest';
      if (outcome.completed) status=label+' complete.'+(long?'':' Spend hit dice to heal.')+
        (outcome.waitingSpotted?' Your watch spotted creatures waiting outside Tiny Hut.':'');
      else status=label+' interrupted. '+(interruptedCamp(battle,map,leader)
        ? 'Resume at this camp after the encounter.' : 'Start a new rest after the encounter.');
    },{remaining:0});
    if (saved && restDraft?.scope===request.scope) Object.assign(restDraft,{confirmed:false,spendRation:false});
    if (saved && outcome && !outcome.completed && battle.round && table===connection) {
      restOpen=false;
      redraw({soft:true});
    }
  } finally {
    restPending=false;
    if (root() && restOpen && table===connection) redraw({soft:true});
  }
}
/** The character looking into their chest, or null once it no longer applies. */
function lockerHolder(actor) {
  if (lockerOpen && !(context?.game && actor?.id===lockerOpen && canControl(actor) && !battle.round && actorIsUp(actor) &&
      !incapacitated(actor) && footlockerReach(battle,map,actor))) lockerOpen = null;
  return lockerOpen ? actor : null;
}
function openFootlocker() {
  const actor=selectedActor();
  if (!canControl(actor) || battle.round || !footlockerReach(battle,map,actor)) return;
  lockerOpen=actor.id;
  shopOpen=restOpen=partyOpen=storyOpen=toolsOpen=tableOpen=actionsSheetOpen=false;
  tavernTalk=null; status='';
  redraw({soft:true});
  root()?.querySelector('[data-play="locker-close"]')?.focus({preventScroll:true});
}
function closeFootlocker() {
  lockerOpen=null;
  redraw({soft:true});
}
/** A click on a chest of your own: walk up to it if need be, then open it. */
function footlockerClick(x,y) {
  const chest=context.game && !battle.round && footlockerAt(battle,map,x,y);
  if (!chest) return null;
  const owner=battle.actors.find(actor=>actor.id===chest.actorId), standing=tokenAt(x,y,pickedAt(x,y));
  if (!canControl(owner) || standing && standing.id!==owner.id) return null;
  return {name:'your chest',inReach:actor=>actor.id===owner.id && footlockerReach(battle,map,actor),
    start:openFootlocker,owner};
}
async function moveFootlockerItem({to,id,coin,quantity}) {
  const actorId=lockerOpen;
  if (!actorId || table?.writing) return;
  const moved=await interact(()=>{
    const actor=battle.actors.find(entry=>entry.id===actorId);
    requireControl(actor);
    status=moveStash(battle,map,actor,{to,key:id,coin,quantity});
  });
  if (moved) publishRoomItems(actorId);
}
function closeQuartermaster() {
  shopOpen = false;
  redraw({soft:true});
  root()?.querySelector('[data-play="tavern-choice"][data-id="quartermaster"]')?.focus({preventScroll:true});
}
async function buyFromQuartermaster(kind, id, quantity) {
 const actor=selectedActor(), connection=table, floor=map.key;
 if(shopBusy || connection?.writing || !canControl(actor) || !(townShop ? atTownShop(actor) : tavernContact(battle,map,actor,tavernTalk?.place))) return;
 const characterId=importedCharacter(actor)?.id;
 const receiptId=crypto.randomUUID();
 const command={kind,offerId:kind==='buy'?id:undefined,key:kind==='sell'?id:undefined,quantity,characterId,receiptId};
 shopBusy=true;
 redraw({soft:true});
 try{
  let receipt;
  if(accountState().user){
   if(!characterId)throw Error('Save this character to your account before shopping.');
   receipt=await commitQuartermasterTrade(command);
  }
  const stillHere=()=>table===connection&&map.key===floor&&battle.actors.some(entry=>entry.id===actor.id&&canControl(entry));
  if(!stillHere())return;
  const saved=await interact(()=>{
   const current=battle.actors.find(entry=>entry.id===actor.id);
   const trade=receipt??tradeWithQuartermaster(current,command,receiptId);
   if(receipt){
    const committed=receipt.account.workspace.characters.find(character=>character.id===characterId);
    applyShopReceipt(current,receipt,committed,receipt.revision);
   }else applyEconomy(current,trade.economy);
   const sale=trade.kind==='sell';
   log(battle,current.name+(sale?' sells ':' buys ')+trade.quantity+' × '+trade.item+
    (sale?' for '+(coinText(trade.coins)||coinValueText(trade.proceeds)):'')+'.');
   status=trade.recovered?'Recovered the previous trade.':battle.log.at(-1);
  },{retryMove:stillHere});
  if(saved)shopQuantities.delete(kind+':'+id);
 }catch(error){status=error.message;}
 finally{shopBusy=false;if(table===connection)redraw({soft:true});}
}
function levelOfferFor(actor){
 const record=importedCharacter(actor);
 const rested=actor.campRecovery?.sceneKey===map.key && actor.campRecovery?.partyId===actorPartyId(actor);
 return Boolean(record && actorIsUp(actor) && canControl(actor) && !battle.round &&
  levelUpOffered(record,{tavern:isYpHub(map)&&!isWild(map),rested}));
}
function restTimeLabel(seconds) {
  const minutes=Math.ceil(seconds/60),hours=Math.floor(minutes/60),remainder=minutes%60;
  return [hours ? `${hours} ${hours===1?'hour':'hours'}` : '',remainder ? `${remainder} min` : ''].filter(Boolean).join(' ');
}

function restPanel(){
 const choices=restTableChoices(map),policy=restPolicy(map,battle),actor=selectedActor(),site=sceneRestStatus(battle,map,actor);
 const draft=restChoicesFor(actor);
 const permission=!actor||actor.side!=='party'||!canControl(actor)?'Select a party member you control.':'';
 const waiting=!site.safe&&choices.loading?'Loading encounter tables…':'';
 const selection=!site.safe&&choices.policies.length&&!policy?'Choose the encounter table for this camp.':'';
 const busy=restPending?'Resolving the rest…':table?.writing?'Saving the party action…':'';
 const needsConfirm=site.policy==='securedRequired'&&!site.safe&&!site.shelter;
 if (!needsConfirm) draft.confirmed=false;
 const blocked=permission||site.blocked||waiting||selection||busy;
 const camp=interruptedCamp(battle,map,actor);
 const party=actor?campMembers(battle,map,actor):[];
 const watchers=party.filter(canWatch);
 const ritual=tinyHutRitual(actor);
 const rations=actor?rationCount(actor):0;
 if (draft.watchId && !watchers.some(member=>member.id===draft.watchId)) draft.watchId='';
 if (!rations) draft.spendRation=false;
 const doors=site.doors??[];
 const finds=(actor?.items??[]).filter(item=>item.unidentified||item.attunement);
 const campReady=actor?.campRecovery?.sceneKey===map.key && actor.campRecovery.partyId===actorPartyId(actor);
 const canIdentify=Boolean(actor && identifyMethod(actor));
 const restsLeft=shortRestsLeft(battle,actorPartyId(actor));
 const choice=(long)=>{
  const label=long?'Long rest':'Short rest';
  const {resuming,duration,checks}=restTiming(battle,map,actor,long,{site,policy:site.safe?null:policy});
  const time=duration ? restTimeLabel(duration)+(resuming?' left':'') : 'Ready to finish';
  const action=resuming ? `${duration?'Resume':'Finish'} ${label.toLowerCase()}` : label;
  const unavailable=restBlocked(battle,long,{map,leader:actor,site});
  const available=!(blocked||unavailable);
  return `<section class="rest-choice"><div class="rest-choice-heading"><h3>${label}</h3><span>${time}</span></div>
    <p>${long?'Recover HP, spell slots, class resources and half your hit dice. Restores both short rests.':'Spend hit dice to heal, and recover short-rest resources.'}</p>
    ${!long?`<small>${restsLeft} of 2 short rests left</small>`:''}
    ${unavailable?`<small>${escape(unavailable)}</small>`:checks?`<small>${checks} possible encounter ${checks===1?'check':'checks'}</small>`:''}
    <button type="button" class="game-button rest-start" data-play="${long?'long-rest':'short-rest'}" data-rest-available="${available}"${!available||needsConfirm&&!draft.confirmed?' disabled':''}>${action}</button></section>`;
 };
 const report=permission||waiting||selection||busy||status;
 return `<header class="rest-panel-heading"><h2>Rest the party</h2><button type="button" class="game-button" data-play="game-rest" aria-label="Close rest panel">${icon('close',16)}</button></header>
 <div class="rest-panel-body" data-camp="${escape(draft.scope)}">
   ${camp?`<section class="rest-site" data-interrupted><h3>${camp.long?'Long':'Short'} rest interrupted</h3>
     <p>${camp.remaining?restTimeLabel(camp.remaining)+' left. ':'The rest is ready to finish. '}Recovery applies when the rest finishes.</p>
     ${!camp.atCamp?`<p>Return to camp at column ${camp.x+1}, row ${camp.y+1} to resume. Resting here starts a new camp.</p>`:''}
   </section>`:''}
   <section class="rest-site"${needsConfirm?' data-unsecured':''}>
     <h3>${site.blocked?'Rest unavailable':site.shelter?'Sheltered camp':site.safe?'Safe camp':needsConfirm?'Unsecured camp':'Camp conditions'}</h3>
     <p id="rest-site-note">${escape(site.blocked||(needsConfirm&&policy?.delve?restRiskSummary(policy):site.reason||restRiskSummary(policy)))}</p>
     ${site.shelter?`<p>Tiny Hut lasts ${escape(restTimeLabel(site.shelter.expires-(battle.elapsed??0)))} more.</p>`:''}
     ${policy&&!site.safe&&(site.shelter||needsConfirm&&!policy.delve)?`<details class="rest-risk-details"><summary>Encounter rules</summary><p>${escape(restRiskSummary(policy,{shelter:Boolean(site.shelter)}))}${policy.minArea?` Applies from area ${escape(policy.minArea)} onward.`:''}</p></details>`:''}
     ${needsConfirm?`<label class="rest-check rest-confirmation" for="rest-confirm"><input id="rest-confirm" type="checkbox" aria-describedby="rest-site-note"${draft.confirmed?' checked':''}><span>Confirm unsecured rest</span></label>`:''}
     ${ritual&&!site.blocked&&!battle.round&&!permission&&canWatch(actor)?`<div class="play-action-row">${actionButton('Cast Tiny Hut as a ritual · 11 min','rest-tiny-hut',{disabled:Boolean(busy)})}</div>${site.shelter?'':'<p>Gather within 10 ft of the caster before casting.</p>'}`:''}
   </section>
   ${!site.safe&&choices.policies.length&&(choices.policies.length>1||!policy)?field('Encounter table','rest-table',[
     ...(!policy?[option('','Choose a table',true)]:[]),...choices.policies.map(p=>option(p.id,p.caption,p.id===policy?.id)),
   ]):''}
   ${doors.length?`<section class="rest-prep"><h3>Secure the camp</h3><p>${isDelve(map)?'Barricade the doors to this room to rest safely.':'Barricade every adjacent door to rest safely.'}</p><div class="play-action-row">${doors.map(door=>actionButton((battle.rest?.barricades?.[map.key+':'+actorPartyId(actor)]??[]).includes(door.id)?'Unbar '+(door.label||'door'):'Barricade '+(door.label||'door'),'rest-barricade',{id:door.id,disabled:restPending})).join('')}</div></section>`:''}
   ${watchers.length||rations?`<div class="rest-prep">${watchers.length?field('Keep watch','rest-watch',[option('','No watch',!draft.watchId),...watchers.map(member=>option(member.id,member.name,member.id===draft.watchId))]):''}
   ${rations?`<label class="rest-check" for="rest-ration"><input id="rest-ration" type="checkbox"${draft.spendRation?' checked':''}><span>Spend one ration <small>${rations} carried</small></span></label>`:''}</div>`:''}
   ${actor?.side==='party'?hitDicePanel(actor):''}
   ${actor?.side==='party'&&!battle.round?ringPanel(actor,restPending):''}
   <div class="rest-choices">${choice(false)}${choice(true)}</div>
   ${actor?.side==='party'?survivalPanel(actor,draft,Boolean(permission)||restPending,site):''}
   ${(campReady||canIdentify)&&finds.length?`<section class="rest-prep"><h3>Attunement · ${finds.filter(item=>item.attunedBy===actor.id).length}/3</h3><div class="play-action-row">${finds.map(item=>item.unidentified?actionButton('Identify '+itemIdentity(item),'magic-item',{id:inventoryKey(item)+':identify'}):campReady&&item.attunement&&item.attunedBy!==actor.id?actionButton('Attune '+item.name,'magic-item',{id:inventoryKey(item)+':attune'}):campReady&&item.attunedBy===actor.id?actionButton('End '+item.name,'magic-item',{id:inventoryKey(item)+':unattune'}):'').join('')}</div></section>`:''}
   <p class="rest-feedback" role="status">${escape(report)}</p>
 </div>`;
}

function ringPanel(actor,locked) {
 if(!attunedWondrous(actor,'ring-of-spell-storing'))return '';
 const held=(attunedWondrous(actor,'ring-of-spell-storing').stored??[]).map(entry=>({entry,uses:actor.resources?.[ringPool(ringEntryId(entry))]?.current??entry.uses??1})).filter(({uses})=>uses>0);
 return `<section class="rest-prep"><h3>Ring of Spell Storing · ${ringLoad(actor)}/${RING_LEVELS} levels</h3>
  <p>${held.length?held.map(({entry,uses})=>escape(entry.name)+(uses>1?' ×'+uses:'')).join(', '):'The ring is empty.'}</p>
  <div class="play-action-row">${ringOptions(actor).map(({spell,rank})=>actionButton('Store '+spell.name+' · level '+rank+' slot','ring-store',{id:spell.reference,disabled:locked||!canControl(actor)})).join('')}</div></section>`;
}

function hitDicePanel(leader) {
 const resting=battle.actors.filter(member=>member.side==='party'&&actorPartyId(member)===actorPartyId(leader)&&hitDiceOpen(battle,member));
 if(!resting.length)return '';
 return `<section class="rest-prep"><h3>Spend hit dice</h3>${resting.map(member=>{
  const con=member.ability?.con??0,locked=!canControl(member)||restPending||member.hp>=member.maxHp;
  return `<p><strong>${escape(member.name)}</strong> · ${member.hp} / ${member.maxHp} HP · each die ${con<0?'−':'+'}${Math.abs(con)}${member.hitDiceReady.song?' · Song of Rest':''}</p>
   <div class="play-action-row">${hitDicePool(member).map(pool=>actionButton('Spend d'+pool.die+' · '+pool.left+' of '+pool.max+' left','hit-die',{id:member.id+'|'+pool.die,disabled:locked||!pool.left})).join('')}</div>`;
 }).join('')}</section>`;
}

function survivalPanel(actor,draft,locked,site) {
 const level=exhaustionLevel(actor),capacity=carryCapacity(actor);
 const camped=site.safe||!site.blocked&&site.policy!=='securedRequired';
 const chosen=downtimeActivities.some(entry=>entry.id===draft.downtime)?draft.downtime:downtimeActivities[0].id;
 return `<section class="rest-prep"><h3>Condition and load</h3>
   <p>Hit dice ${hitDicePool(actor).map(pool=>pool.left+' of '+pool.max+' d'+pool.die).join(', ')}</p>
   <p>Exhaustion ${level} of 6${capacity==null?'':` · carrying ${carriedWeight(actor)} of ${capacity} lb${overloaded(actor)?' (overloaded: speed 5 ft)':''}`}</p>
   <div class="play-action-row">${actionButton('Add exhaustion','exhaustion',{id:'1',disabled:locked||level>=6})}${actionButton('Remove exhaustion','exhaustion',{id:'-1',disabled:locked||!level})}</div></section>
  <section class="rest-prep"><h3>Downtime</h3>
   ${camped?field('Spend the days on','rest-downtime',downtimeActivities.map(entry=>option(entry.id,entry.name+' · '+entry.days()+(entry.days()===1?' day':' days'),entry.id===chosen)))+
     `<div class="play-action-row">${actionButton('Spend the days','downtime',{id:chosen,disabled:locked||!actorIsUp(actor)})}</div>`
    :'<p>Downtime needs somewhere safe to stay.</p>'}</section>`;
}

let roomInspirationTimeout;
let roomInspirationTimerId;
const pendingRoomInspiration = () => battle.playerInspiration?.mapKey===map?.key ?
  battle.playerInspiration : battle.enemyInspiration;
function scheduleRoomInspirationTimeout() {
  const pending = pendingRoomInspiration();
  if (battle.pausedAt) {
    clearTimeout(roomInspirationTimeout);
    roomInspirationTimerId = undefined;
    return;
  }
  if (pending?.id === roomInspirationTimerId) return;
  clearTimeout(roomInspirationTimeout);
  roomInspirationTimerId = pending?.id;
  if (!pending) return;
  const retry = () => {
    if (pendingRoomInspiration()?.id !== pending.id || !context?.game) return;
    if (table?.writing || !battle.playerInspiration && !drivesAutoCombat()) {
      roomInspirationTimeout = setTimeout(retry,500);
      return;
    }
    void interact(() => {},{resolveRoll:true}).then(()=>{
      if (context?.game && pendingRoomInspiration()?.id===pending.id) {
        roomInspirationTimeout=setTimeout(retry,1000);
      }
    });
  };
  roomInspirationTimeout = setTimeout(retry,Math.max(0,pending.deadline-Date.now()));
}

function roomInspirationPanel() {
  const pending = pendingRoomInspiration();
  if (!pending) return "";
  const {offer} = pending;
  const recipient = battle.actors.find(actor=>actor.id===offer.actorId);
  const mine = canControl(recipient) && (!table || battle.controllers?.[recipient.id]===controller);
  const empowered = offer.kind === "empowered";
  const question = empowered ? "Choose which damage dice to reroll." :
    `You rolled ${offer.kept} on the d20. Add your d${offer.faces} before resolving the roll?`;
  return `<div class="play-form" role="status"><strong>${empowered ? "Empowered Spell" : "Bardic Inspiration"}</strong>
    <p>${mine ? question : `Waiting for ${escape(recipient?.name ?? "the player")} to choose.`}</p>
    ${mine ? `<div class="play-action-row">${actionButton(empowered ? "Keep damage" : "Keep roll","room-inspiration-keep",{id:pending.id})}
      ${actionButton(empowered ? "Choose dice" : "Add d"+offer.faces,"room-inspiration-use",{id:pending.id,primary:true})}</div>` : ""}
    </div>`;
}

function gameOptions(actor) {
  const dominateSelected = () => {
    if (!(context.game && category === 'dominate' && actor && canControl(actor) && actorIsUp(actor) && !incapacitated(actor) && !battle.classReaction && !battle.movement)) return '';
    const entry = hotbarEntries(actor).find(item => item.id === hotbarSelection);
    if (entry?.mode !== 'dominate') return '';
    return `<div class="hotbar-selected-heading"><span>${icon(entry.symbol, 23)}<strong>${escape(entry.name)}</strong></span>
      <button type="button" class="game-button" data-play="hotbar-cancel" aria-label="Cancel selected action">${icon('close', 15)}</button></div>` +
      dominateOptions(actor);
  };
  if (!actor || !canControl(actor) || !actorIsUp(actor) || incapacitated(actor) || battle.classReaction || battle.movement ||
    battle.round && !canTakeTurn(battle, actor)) return dominateSelected() || playOptions(actor);
  if (hotbarTools) return '<div class="hotbar-selected-heading"><strong>Checks' + (!battle.round ? ' & resting' : '') + '</strong>' + actionButton('Close', 'hotbar-cancel') + '</div>' + hotbarUtilities(actor);
  const entry = hotbarEntries(actor).find(entry => entry.id === hotbarSelection);
  if (!entry || entry.mode === 'move') return pendingSquare ? '<div class="play-action-row">' + actionButton('Move here', 'commit-move', { primary: true }) + actionButton('Cancel', 'hotbar-cancel') + '</div>' : '';
  const heading=`<div class="hotbar-selected-heading"><span>${icon(entry.symbol, 23)}<strong>${escape(entry.name)}</strong></span>
    <button type="button" class="game-button" data-play="hotbar-cancel" aria-label="Cancel selected action">${icon('close', 15)}</button></div>`;
  if (entry.data?.castUsage?.identify) {
    const targets=actor.items.filter(item=>item.unidentified && inventoryQuantity(item)>0);
    return heading + '<p>Choose an item to identify.</p><div class="play-action-row">' + targets.map(item=>
      actionButton(itemIdentity(item),'identify-from-scroll',{id:inventoryKey(item),disabled:Boolean(entry.reason)})).join('') + '</div>';
  }
  return heading + playOptions(actor);
}

function playOptions(actor) {
  if (!actor || (!battle.round && !context.game)) return "";
  if (battle.classReaction) {
    const monk = battle.actors.find(actor => actor.id === battle.classReaction.actor);
    if (!canControl(monk)) return '<p>Waiting for ' + escape(monk.name) + '’s Deflect Missiles reaction.</p>';
    const visible = visibleTokens();
    const targets = battle.actors.filter(target => target.id !== monk.id && actorIsUp(target) && occupies(target) && (!visible || visible.has(target.id)) && distanceFt(monk, target) <= 60)
      .sort((a, b) => Number(b.id === battle.classReaction.source) - Number(a.id === battle.classReaction.source));
    return `<form id="deflect-form" class="play-form"><strong>${escape(monk.name)} · Deflect Missiles</strong>
      <p>Damage reduced to zero. Return the missile as part of this reaction for 1 Ki (range 20/60 ft).</p>
      ${field("Return missile target", "deflect-target", targets.map(target => option(target.id, target.name)))}
      <label><input type="checkbox" name="deflect-fits" required> The missile fits in one hand</label>
      <div class="play-action-row"><button class="button primary small" type="submit"${!targets.length ? ' disabled' : ''}>Return missile · 1 Ki</button>
      ${actionButton("Finish reaction", "finish-deflect")}</div></form>`;
  }
  const reaction = opportunity(battle);
  if (reaction?.foe.side === "hostile") return "<p>The game is resolving " + escape(reaction.foe.name) + "’s reaction.</p>";
  if (reaction && !canControl(reaction.foe)) return "<p>Waiting for " + escape(reaction.foe.name) + "’s reaction.</p>";
  if (reaction) return `<form id="reaction-form" class="play-form">
    <div class="combat-reaction-heading">${icon('sword',16)}<strong>Opportunity attack</strong></div>
    <p>${escape(reaction.actor.name)} is leaving ${escape(reaction.foe.name)}’s reach.</p>
    ${field("Choose an attack", "reaction-attack", reaction.attacks.map((attack, index) => option(index, attack.name)))}
    <div class="play-action-row"><button class="button primary small" type="submit">Roll reaction</button>${actionButton("Pass", "pass-reaction")}</div>
  </form>`;
  if (actor.side === "hostile" && !canControl(actor)) return dmRun(battle)
    ? "<p>The DM is taking a turn.</p>" : "<p>The game is running " + escape(actor.name) + "’s turn.</p>";
  if (!canControl(actor)) return "<p>Waiting for " + escape(actor.name) + ".</p>";
  // Telepathic Dominate commands are free and usable while conscious, including off-turn.
  if (context.game && category === "dominate" && actorIsUp(actor) && !incapacitated(actor)) return dominateOptions(actor);
  if (battle.round && !canTakeTurn(battle, actor)) return '<div class="play-action-row">' +
    (pendingSquare ? actionButton("Move here", "commit-move", { primary: true }) : "") +
    (exploringMovement(battle,actor) ? "<p>Exploring freely. Move closer to join the fight.</p>" : "<p>Waiting for this character’s next turn.</p>") + "</div>";
  if (actor.hp === 0) return battle.round && actor.resolveDeath
    ? `<p>${actor.stable ? "Stable at 0 HP" : "Unconscious · " + actor.successes + " successes, " + actor.failures + " failures"}</p>
      ${actor.stable || turnView(battle, actor).deathRolled ? "" : actionButton("Roll death save", "death", { primary: true })}` : "";
  if (incapacitated(actor)) return "<p>" + (["Asleep", "Confused", "Stunned", "Petrified", "Paralyzed"].find(name => condition(actor, name)) ?? "Incapacitated") + "</p>";
  if (context.game && category === 'interact') return worldInteractionPanel(actor);
  if (context.game && (category === 'investigate' || category === 'use-feature')) return featureExplorationPanel(actor, category);
  if(context.game&&category==='spell-zone-choice'){
    const entry=hotbarEntries(actor).find(entry=>entry.id===hotbarSelection),castReason=entry&&entryReason(actor,battle,{...entry,controlZone:null},canControl(actor)),controlReason=entryReason(actor,battle,{mode:'common',timing:'bonus',actionId:'control-spell-zone'},canControl(actor));
    return '<div class="item-action-choices">'+actionButton('Control sphere · Bonus action','sphere-control',{disabled:Boolean(controlReason)})+actionButton('Cast again · Action','sphere-recast',{disabled:Boolean(castReason)})+'</div><p>Control the active sphere without another spell slot, or cast a replacement.</p>';
  }
  if(context.game&&category==='spell-zone')return '<p>Choose a destination or creature to ram. Uses a bonus action, with no additional spell slot.</p>';
  if(context.game&&category==='recall-familiar')return '<p>Choose an open space within 30 feet.</p>';
  if(context.game&&category==='familiar-help')return '<p>Choose an enemy within 5 feet.</p>';
  if(context.game&&category==='flask'){
    const held=flasksHeld(actor,battle),chosen=held.find(flask=>flask.kind===flaskChoice)??held[0];
    if(!chosen)return '<p>Nothing left to throw.</p>';
    return '<div class="item-action-choices">'+held.map(flask=>actionButton(flask.label+' ×'+flask.quantity,'flask-pick',{id:flask.kind,primary:flask===chosen})).join('')+'</div>'+
      '<p>'+escape(chosen.hint)+'</p>'+(spellSquare?'<div class="play-action-row">'+actionButton('Throw here','flask-throw',{primary:true})+'</div>':'');
  }
  if(context.game&&category==='maneuver'){
    // One action, with its variants chosen here: how to shove, or which weapon to hold.
    const entry=hotbarEntries(actor).find(entry=>entry.id===hotbarSelection),options=entry?.options??[];
    const picks=options.length?'<div class="item-action-choices">'+options.map(option=>actionButton(option.label,'maneuver-pick',{id:option.id,primary:entry.aimed&&pendingManeuver===option.id})).join('')+'</div>':'';
    return picks+'<p>'+(options.length&&!entry.aimed?'Choose which attack to hold.':pendingManeuver==='mount'?'Choose a mount beside you.':pendingManeuver.startsWith('talk')?'Choose a creature within 30 feet to talk to.':'Choose a creature within 5 feet.')+'</p>';
  }
  if(context.game&&category==='sustain-spell'){
    const action=spellSustainActions[actor.concentration?.sustain?.mode];
    const gaze=actor.concentration?.sustain?.mode==='eyebite' ? field("Gaze","sustain-gaze",
      GAZES.map(({id,label})=>option(id,label,id===actor.concentration.sustain.choice))) : "";
    const sustain=actor.concentration?.sustain;
    if(sustain?.mode==='meteors') {
      const wanted=Math.min(meteorVolley,sustain.meteors);
      return field("Meteors this throw","sustain-meteors",[2,1].filter(count=>count<=sustain.meteors).map(count=>option(String(count),count===1?'One':'Two',count===wanted)))+
        '<p>'+sustain.meteors+' circling you. '+(meteorsFree(battle,sustain)?'This throw comes with the casting.':'A bonus action.')+' '+
        (markedMeteor(actor)?'Choose where the second lands.':action.prompt)+'</p>';
    }
    return gaze+'<p>'+(action?.prompt ?? 'Choose a point on the map.')+'</p>';
  }
  if(context.game&&category==='zone-beam')return '<p>Choose a creature you can see within 60 feet of the wall. Uses your action for a ranged spell attack.</p>';
  if (context.game && category === "feature") return featureOptions(actor);
  if (context.game && category === "dominate") return dominateOptions(actor);
  const { list, index, choice, targets, target } = combatSelection(actor, visibleTokens());
  const effect = choice?.mode === "spell" && choice.usable ? supportedSpell(choice.data.reference || choice.data.key) : null;
  const pickArea = effect?.area || effect?.cone || effect?.teleport;
  const pickTarget = choice && (choice.mode !== "potion" || potionUse === 'throw') && !effect?.self && !pickArea;
  const asleep = battle.round && battle.actors.find((target) => occupies(target) && target.side === actor.side &&
    (condition(target, "Asleep") || condition(target, "Hypnotic Pattern")) && distanceFt(actor, target) <= 5);
  const moveActions = battle.round ? ["dash", "dodge", "disengage"].map((act) =>
    actionButton(act.charAt(0).toUpperCase() + act.slice(1), act, { disabled: Boolean(turnView(battle, actor).action) })).join("") +
    (actor.nimbleEscape || hasFeature(actor, "Cunning Action") ? actionButton("Disengage (bonus)", "bonus-disengage", { disabled: turnView(battle, actor).bonusUsed }) : "") +
    (actor.prone ? actionButton("Stand up", "stand") : "") +
    (asleep && !turnView(battle, actor).action ? actionButton("Wake " + asleep.name, "wake", { id: asleep.id }) : "") : "";
  if (context.game && category === "move") return '<div class="play-action-row">' +
    (pendingSquare ? actionButton("Move here", "commit-move", { primary: true }) : "") + moveActions + '</div>';
  const legalChoices = list.map((entry, index) => ({ entry, index })).filter(({ entry }) => !context.game ||
    entry.mode === category || (category === "weapon" && entry.mode === "custom"));
  if (!legalChoices.length) return `<p>${category === "spell" ? "This character has no listed spells." : "This character has no usable items."}</p>`;
  const usage = choice?.mode === "spell" && choice.data.castUsage;
  const featurePool = usage?.resource && actor.resources?.[usage.resource];
  const pact = actor.resources?.pactMagic;
  const eligibleRank = rank => choice.data.stormPower==="silencer" ? Number(rank)===2 : Number(rank)>=choice.data.level;
  const slotOptions = usage?.replica
    ? replicaSpellRanks(actor,choice.data).map(({rank,cost})=>[String(rank),{replica:true,cost}]) :
    choice?.mode === "spell" && choice.data.level
    ? [...(usage && (usage.atWill || usage.scroll || featurePool?.current >= (usage.cost ?? 1)) ? [["0", { feature: true, current: usage.scroll ? heldScroll(actor,usage.scroll)?.quantity ?? 1 : featurePool?.current }]] : []),
    ...(usage?.itemOnly || usage?.wish ? [] : Object.entries(actor.slots).filter(([level, pool]) => eligibleRank(level) && pool.current > 0)),
    ...(!usage?.itemOnly && !usage?.wish && pact?.current > 0 && eligibleRank(pact.slotLevel) ? [["pact:" + pact.slotLevel, pact]] : [])]
    : [];
  const selectedRank = slotRank(castSlot || slotOptions[0]?.[0] || 0);
  const rank = selectedRank || (usage ? choice.data.level : 0);
  const optionsForMetamagic = metamagicChoices(actor,choice?.mode === "spell" ? choice.data : null,effect?.definition ?? effect,rank,turnView(battle,actor));
  const primaryMetamagic = optionsForMetamagic.filter(({id})=>id!=="empowered"&&id!=="seeking");
  const auxiliary = effect ? metamagic === "twinned" ? 1 : spellTargetCount(effect, actor.level, rank) - 1 : 0;
  const filter=effect?.definition?.targets;
  const spellTargets = targets.filter(entry=>{
    const type=entry.creatureType ?? 'humanoid';
    if (effect?.humanoid && type!=='humanoid' || filter?.types?.length && !filter.types.includes(type)) return false;
    if (effect?.breath || filter?.side==='ally') return entry.side===actor.side && (filter?.self!==false || entry!==actor);
    return filter?.side!=='enemy' || entry.side!==actor.side && entry.side!=='neutral';
  });
  const spellCluster=filter?.cluster;
  const clusterTargets=(index)=>spellTargets.filter(entry=>{
    if (filter?.chain) return Boolean(target && entry!==target && distanceFt(target,entry)<=filter.chain &&
      lineClear(battle,target,entry,map) && ![...extraTargets].some(([slot,id])=>slot!==index && slot<auxiliary && id===entry.id));
    if (!spellCluster) return true;
    const assigned=[target,...[...extraTargets].filter(([slot])=>slot!==index && slot<auxiliary)
      .map(([,id])=>spellTargets.find(candidate=>candidate.id===id))].filter(Boolean);
    return assigned.every(other=>other!==entry && distanceFt(entry,other)<=spellCluster);
  });
  const profile=effect?.definition?.effects.find(block=>block.kind==='summon')?.summon?.profile;
  const forms=summonForms(profile);
  const equipment=effect?.definition?.sustain==='heat-metal' ? heatMetalEquipment(target,battle) : [];
  const cure=effect?.definition?.effects.find(block=>block.cureChoice)?.cureChoice;
  const curable=cure && target ? [...new Set(curableConditions(target,cure).map(entry=>entry.name))] : [];
  const splash=effect?.definition?.effects.find(block=>block.splash?.single)?.splash;
  const chaotic=effect?.definition?.effects.some(block=>block.chaos);
  const secondary=target && (splash || chaotic) ? targets.filter(entry=>entry!==target &&
    distanceFt(target,entry)<=(splash?.radius ?? 30) && lineClear(battle,target,entry,map) &&
    (!splash || canSee(battle,actor,entry,map))) : [];
  const sneak=choice?.mode==='weapon'&&actor.classRules?.sneakDice&&target?sneakAttackStatus(battle,actor,target,choice.data,{mode:rollMode,map}):null;
  const maneuvers = choice?.mode === "weapon" && !choice.data.spellAttack ? weaponManeuvers(actor) : [];
  const missingWeaponTarget = context.game && category === "weapon" && pickTarget && !target;
  return `<form class="play-form" id="combat-form">
    ${choice?.mode === 'potion' && choice.data.formula ? `<div class="item-action-choices" role="group" aria-label="Potion use"><button type="button" data-play="potion-use" data-id="drink" aria-pressed="${potionUse === 'drink'}">Drink</button><button type="button" data-play="potion-use" data-id="throw" aria-pressed="${potionUse === 'throw'}">Throw · 30 ft</button></div>` : ''}
    ${context.game ? '' : field("Action", "combat-choice", [
    option("", "Choose " + (context.game ? { weapon: "a weapon", spell: "a spell", potion: "an item" }[category] : "an action"), index === ""),
    ...legalChoices.map(({ entry, index: position }) => option(String(position), entry.name + (entry.data?.prepared === false ? " · unprepared" : entry.usable ? "" : " · manual"), index === String(position)))])}
    ${effect?.custom&&allowsWallRing(effect.definition)?field('Wall form','spell-wall-form',[['wall','Wall'],['ring','Ring']].map(([value,label])=>option(value,label,value===spellWallForm))):''}
    ${effect?.custom&&effect.definition.effects.some(block=>block.area==='hotSide')&&['wall','ring'].includes(formRule(effect.definition,allowsWallRing(effect.definition)?spellWallForm:undefined).shape)?field('Damaging side','spell-hot-side',(formRule(effect.definition,allowsWallRing(effect.definition)?spellWallForm:undefined).shape==='ring'?[['inside','Inside'],['outside','Outside']]:[['left','Left of drawn wall'],['right','Right of drawn wall']]).map(([value,label])=>option(value,label,value===spellHotSide))):''}
    ${primaryMetamagic.length ? field("Metamagic","spell-metamagic",[option("","None",!metamagic),
      ...primaryMetamagic.map(({id,name,cost})=>option(id,name+" · "+cost+" SP",id===metamagic || id==="quickened"&&!metamagic&&Boolean(turnView(battle,actor).action)))]) : ""}
    ${optionsForMetamagic.some(({id})=>id==="empowered") ?
      `<label><input id="metamagic-empower" type="checkbox"${empowerDamage?" checked":""}> Empowered Spell · choose damage dice (1 SP)</label>` : ""}
    ${optionsForMetamagic.some(({id})=>id==="seeking") ?
      `<label><input id="metamagic-seek" type="checkbox"${seekAttack?" checked":""}> Seeking Spell · reroll a miss (2 SP)</label>` : ""}
    ${metamagic === "transmuted" ? field("New damage type","metamagic-type",transmutableTypes.map(type=>option(type,type,transmuteType===type))) : ""}
    ${metamagic === "heightened" && pickArea ? field("Heightened save","metamagic-heightened",[option("","Choose creature",!heightenedTarget),
      ...targets.map(entry=>option(entry.id,entry.name,heightenedTarget===entry.id))]) : ""}
    ${metamagic === "careful" ? carefullyTargeted(actor,targets) : ""}
    ${effect?.custom&&effect.definition.weaponAttack?field('Melee weapon','spell-weapon',classWeapons(actor,battle).filter(weapon=>!weapon.normalRange&&Number.isFinite(weapon.bonus)).map((weapon,index)=>option(String(index),weapon.name,true))||[option('','No melee weapon')]):''}
    ${forms.length ? field(profile==='familiar'?"Animal form":"Environment","summon-form",
      forms.map(name=>option(name,name.charAt(0).toUpperCase()+name.slice(1)))) : ""}
    ${profile==='familiar' ? field("Spirit type","summon-type",["fey","celestial","fiend"].map(name=>option(name,name))) : ""}
    ${pickArea ? `<p class="game-spell-note">${effect.custom&&effect.definition.points ? aimPoints().length+" of "+effect.definition.points.count+" squares chosen. Tap the map to add or remove one, then press Cast spell." : spellSquare ? "Selected square " + (spellSquare.x + 1) + ", " + (spellSquare.y + 1) + (spellEnd ? " → " + (spellEnd.x + 1) + ", " + (spellEnd.y + 1) : "") :
      effect.custom&&needsEndpoint(formRule(effect.definition,allowsWallRing(effect.definition)?spellWallForm:undefined))?(effect.definition.shape==='wall' ? 'Choose a start point, then the wall endpoint.' : 'Choose the creature’s square, then its destination.'):effect.custom&&directional(formRule(effect.definition,allowsWallRing(effect.definition)?spellWallForm:undefined))||effect.cone?'Choose the direction of the effect on the map.':effect.teleport ? "Choose an unoccupied destination on the map." :
        "Choose a point on the map. The square can be empty."}</p>` : ""}
    ${choice?.data?.stormWeapon && actor.thundersmith?.upgrades.includes("elemental") ? field("Thundermonger element","storm-element",
      [option("","Weapon default"),...stormElements.map(type=>option(type,type+(type==="radiant"?" · holy water":"")))]) : ""}
    ${choice?.data?.stormPower==="jump" ? field("Bring an ally","storm-jump-passenger",[option("","Travel alone"),
      ...targets.filter(entry=>entry!==actor && sameParty(actor,entry) && canControl(entry) && distanceFt(actor,entry)<=5 && sizeRank(entry)<=sizeRank(actor))
        .map(entry=>option(entry.id,entry.name))]) : ""}
    ${guessable(effect) ? "<p>Tap a creature, or a square where you think one is.</p>" : ""}
    ${pickTarget ? field("Target", "target-select", [option("", "Choose target", !target),
        ...spellTargets.map((entry) => {
          const tag = entry.side === 'party' && actor && !sameParty(actor, entry) ? ' · ' + (battle.parties?.find(party => battle.boutId && party.id === actorPartyId(entry))?.name ?? partyLabel(actorPartyId(entry))) :
            entry.side === 'party' && actor && entry.id !== actor.id ? ' · PC' : entry.side === 'hostile' ? '' : '';
          return option(entry.id, entry.name + tag, entry.id === target?.id);
        })]) : ""}
    ${sneak?`<p class="game-spell-note">${sneak.eligible?'+'+sneak.dice+'d6 Sneak Attack on hit':'Sneak Attack: '+escape(sneak.reason)}</p>`:''}
    ${auxiliary ? `<div class="play-field-row">${Array.from({ length: auxiliary }, (_, index) =>
          field((effect.beams ? "Beam " : effect.missiles ? "Dart " : "Target ") + (index + 2), "extra-target-" + index,
            [option("", effect.beams || effect.missiles ? "Same as first target" : "Optional", !extraTargets.get(index)),
            ...clusterTargets(index).map((entry) => option(entry.id, entry.name, entry.id === extraTargets.get(index)))])).join("")}</div>` : ""}
    ${effect?.definition?.effects.some(block=>block.special==='disguise') ? field("Look like","spell-disguise",
      DISGUISES.map(({id,label})=>option(id,label))) : ""}
    ${effect?.definition?.effects.some(block=>block.special==='resize') ? field("Size","spell-resize",
      [option("enlarge","Enlarge",!target||target.side===actor.side),option("reduce","Reduce",Boolean(target)&&target.side!==actor.side)]) : ""}
    ${effect?.definition?.effects.some(block=>block.special==='eyebite') ? field("Gaze","spell-eyebite",
      GAZES.map(({id,label})=>option(id,label))) : ""}
    ${effect?.definition?.sustain==='phantasmal-force' ? field("Illusion","spell-illusion",
      [option("hazard","Damaging hazard"),option("harmless","Harmless illusion")]) : ""}
    ${effect?.definition?.effects.some(block=>block.special==='polymorph') ? field("Beast form","spell-beast",
      beastForms(target).map(entry=>{
        const {value,label,...details}=beastChoiceOption(entry);
        return option(value,label,value===beastChoice,details);
      }),'size="5"',{sorts:beastChoiceSorts,placeholder:'Search name, CR, size, or movement'}) : ""}
    ${effect?.definition?.effects.some(block=>block.special==='wish') ? field("Wish for","spell-wish",
      wishChoices().map(([id,label])=>option(id,label,id===wishSpellChoice))) : ""}
    ${equipment.length ? field("Metal object","spell-equipment",equipment.map(item=>option(item.id,item.name))) : ""}
    ${curable.length ? field("Condition to end","spell-cure-condition",
      curable.map(name=>option(name,name,name===cureSpellCondition))) : ""}
    ${secondary.length ? field(splash ? "Secondary creature" : "Preferred first bounce","spell-secondary",
      [option("",splash ? "No secondary target" : "Closest enemy",!secondarySpellTarget),
      ...secondary.map(entry=>option(entry.id,entry.name,entry.id===secondarySpellTarget))]) : ""}
    ${chaotic ? field("Preferred damage type","spell-chaos-type",[option("","First eligible roll",!chaosSpellType),
      ...chaosTypes.map(type=>option(type,type,type===chaosSpellType))]) : ""}
    ${choice?.mode === "spell" && choice.data.level ? field(usage?.scroll ? "Spell scroll" : usage?.replica || usage?.resource && usage.itemOnly ? "Charges" : "Spell slot", "cast-slot", slotOptions.length ?
              slotOptions.map(([level, pool]) => option(level, pool.replica ? pool.cost+(pool.cost===1 ? " charge" : " charges")+" · level "+level :
                pool.feature ? (choice.data.grantedBy ?? "Feature") + " · " + (usage.atWill ? "at will" :
                  usage.resource===frostCharges ? `${usage.cost} ${usage.cost===1?'charge':'charges'} · ${pool.current} left` :
                  usage.cost ? usage.cost + " " + featurePool.name + " · " + pool.current + " left" : pool.current + " left") :
                (pool.slotLevel ? "Pact Magic · level " + pool.slotLevel : "Level " + level) + " · " + pool.current + " left", level === castSlot)) : [option("", "No available slot or feature use")]) : ""}
    ${effect?.breath ? field("Damage type", "breath-type", breathTypes.map((type) =>
                  option(type, type.charAt(0).toUpperCase() + type.slice(1), type === breathType))) : ""}
    ${choice?.mode === "custom" ? `<div class="play-field-row">
      ${input("Attack bonus", "custom-bonus", customWeapon.bonus, "number", 'required step="1"')}
      ${input("Damage dice", "custom-damage", customWeapon.damage, "text", 'required placeholder="1d8+3"')}
      ${input("Reach (ft)", "custom-reach", customWeapon.reach, "number", 'min="5" placeholder="5"')}
      ${input("Ranged limit (ft)", "custom-range", customWeapon.normalRange, "number", 'min="5" placeholder="Melee"')}
    </div>` : ""}
    ${choice?.mode === "weapon" && !choice.data.normalRange && hasFeature(actor, "Stunning Strike") ?
      '<label class="game-spell-note"><input id="stunning-strike" type="checkbox"' + (actor.stunArmed && actor.resources?.ki?.current > 0 ? ' checked' : '') + '> Stunning Strike on hit (1 Ki)</label>' : ""}
    ${choice?.mode === "weapon" && isVernalbloomWeapon(choice.data) && verdantCharges(actor) > 0 ?
      '<label class="game-spell-note"><input id="verdant-shot" type="checkbox"' + (actor.verdantArmed ? ' checked' : '') + '> Verdant Shot on hit (1 charge · ' + verdantCharges(actor) + ' left)</label>' : ""}
    ${maneuvers.length ? field("Maneuver","attack-maneuver",[option("","None",!maneuver),
      ...maneuvers.map(({id,name})=>option(id,name+" · 1 superiority die",id===maneuver))]) : ""}
    ${choice?.mode === "weapon" && hasFeature(actor, "Focused Aim") ? field("Focused Aim on a miss", "focused-aim",
        [option("0", "Do not spend Ki", true), ...[1, 2, 3].map(cost => option(cost, "Spend up to " + cost + " Ki to turn a miss into a hit"))]) : ""}
    ${choice && choice.mode !== "potion" && !effect?.self && !effect?.teleport && !effect?.aid && !effect?.breath && !effect?.exhale ? `${context.game ? '<details class="hotbar-roll-options"><summary>Roll options</summary>' : ''}<div class="play-field-row">
      ${field("Roll", "roll-mode", [option("", "Normal", !rollMode), option("advantage", "Advantage", rollMode === "advantage"), option("disadvantage", "Disadvantage", rollMode === "disadvantage")])}
      ${field("Cover", "cover", [option("", "Automatic", !cover), option("0", "None", cover === "0"), option("2", "Half (+2)", cover === "2"), option("5", "Three-quarters (+5)", cover === "5"), option("full", "Total", cover === "full")])}
    </div>${context.game ? '</details>' : ''}` : ""}
    ${effect?.temporary && actor.tempHp ? '<label class="game-spell-note"><input id="keep-temp" type="checkbox"> Keep current temporary HP</label>' : ""}
    ${choice?.mode === "spell" && choice.data.note ? `<p class="game-spell-note">${escape(choice.data.note)}</p>` : ""}
    ${choice?.mode === "spell" && choice.data.reference ? `<button type="button" class="spell-link" data-action="spell" data-id="${escape(choice.data.reference)}">Spell library</button>` : ""}
    ${choice && !choice.usable ? `<p class="play-hint">${choice.data?.prepared === false ? "This spell is unprepared." :
      choice.data?.customUse ? "This spell uses a custom rule or item charge from the sheet." : "This spell’s effect needs a table ruling."}</p>` : ""}
    <div class="play-action-row">${choice?.usable || choice?.manual ? `<button class="button primary small" type="submit"
      ${missingWeaponTarget || context.game && hotbarEntries(actor).find(entry => entry.id === hotbarSelection)?.reason || choice.mode === "spell" && choice.data.level && !slotOptions.length ? "disabled" : ""}>${effect?.exhale ? "Exhale" :
        choice.mode === "spell" ? (choice.usable ? "Cast spell" : "Record manual cast") : choice.mode === "potion" ? "Use item" : "Roll attack"}</button>` : ""}
      ${!context.game ? moveActions : ""}
      ${actor.concentration?.bolt && battle.round && !turnView(battle, actor).action ? actionButton("Sustain Witch Bolt", "witch-bolt") : ""}
    </div>
  </form>`;
}

function carefullyTargeted(actor,targets) {
  const label=`Protect up to ${Math.max(1,actor.ability.cha ?? 0)} creatures`;
  const id='metamagic-careful';
  const options=targets.map(entry=>option(entry.id,entry.name,carefulTargets.includes(entry.id))).join('');
  if(longChoiceList(targets.length))return choiceSelect(label,{id,options,attrs:'multiple size="4"',className:'play-field'});
  return `<label class="play-field" for="${id}">${label}<select id="${id}" multiple size="4">${options}</select></label>`;
}

function dominateOptions(actor) {
  const entry = hotbarEntries(actor).find((item) => item.id === hotbarSelection);
  const thrall = battle.actors.find((creature) => creature.id === entry?.thrallId);
  if (!thrall) return "<p>That creature is no longer dominated.</p>";
  const targets = battle.actors.filter((creature) => occupies(creature) && actorIsUp(creature) && creature.id !== thrall.id)
    .sort((a, b) => distanceFt(thrall, a) - distanceFt(thrall, b));
  const order = thrall.dominateOrder;
  const orderLabel = order ? (DOMINATE_ORDERS.find((item) => item.id === order.kind)?.label ?? order.kind) +
    (order.targetId ? " " + (battle.actors.find((creature) => creature.id === order.targetId)?.name ?? "") : "") : "";
  const actionUsed = battle.round && turnView(battle, actor).action;
  const offTurn = battle.round && !canTakeTurn(battle, actor);
  return `<form id="dominate-form" class="play-form">
    <p>${escape(thrall.name)} is dominated.${thrall.dominateControl?.from === actor.id ? " Total control is active." : ""}${order ? " Standing order: " + escape(orderLabel.trim()) + "." : " No standing order."}</p>
    ${field("Command", "dominate-order", DOMINATE_ORDERS.map((item) => option(item.id, item.label + (item.needsTarget ? "" : " · no target"), item.id === (order?.kind || "attack"))))}
    ${field("Target", "dominate-target", [option("", "Choose target", true), ...targets.map((creature) => option(creature.id, creature.name))])}
    <p class="game-spell-note">Telepathic commands are free and can be issued any time you are conscious. Total control spends your action and lasts until the end of your next turn.</p>
    <div class="play-action-row">
      <button class="button primary small" type="submit" name="dominate-intent" value="command">Issue command</button>
      <button class="button outline small" type="submit" name="dominate-intent" value="control"${actionUsed || offTurn || !battle.round ? " disabled" : ""}>Total control</button>
    </div>
  </form>`;
}

function featureOptions(actor) {
  const resources = Object.values(actor.resources ?? {}).map((pool) => "<span>" + escape(pool.name) + " " + (pool.unlimited ? "unlimited" : pool.current + " / " + pool.maximum) + "</span>").join("");
  const skills = Object.entries(actor.skillBonuses ?? {}).filter(([, bonus]) => Number.isFinite(bonus));
  const checks = skills.length ? `<form id="class-skill-form" class="play-form">${field("Skill check", "class-skill",
    skills.map(([name]) => option(name, name)))}<button class="button outline small" type="submit">Roll check</button></form>` : "";
  const inspiration = actor.inspiration ? actionButton(actor.inspirationArmed ? "Cancel inspiration" : "Use inspiration on next roll", "arm-inspiration") : "";
  const cuttingWords = hasFeature(actor, "Cutting Words") ? actionButton(actor.cuttingWords ? "Cutting Words reactions on" : "Enable Cutting Words reactions", "cutting-words") : "";
  const freeHand = hasFeature(actor, "Deflect Missiles") ? actionButton("Free hand for catching missiles: " + (actor.freeHand ? "Yes" : "No"), "deflect-hand") : "";
  const reactionArm = reactionSpells(actor, battle.spellRules).map(({spell, rule}) => {
    const ref = rule.reference, armed = isArmed(actor, ref);
    return actionButton((armed ? "Armed · " : "Arm · ") + rule.name, armed ? "disarm-reaction" : "arm-reaction", {id: ref});
  }).join("");
  // Out of combat only abilities that work while exploring (Lay on Hands, Font of Magic, Arcane Recovery) get a form.
  const actions = classActions(actor, battle).filter((action) => battle.round || action.outOfCombat);
  if (!battle.round && !actions.length) return '<div class="feature-resource-row">' + resources + '</div><div class="play-action-row">' +
    actionButton("Rest · "+shortRestsLeft(battle,actorPartyId(actor))+" short rests left", "game-rest") +
    actionButton("Feature rules", "inspect", { id: actor.id }) + inspiration + cuttingWords + freeHand + reactionArm + "</div>" + checks;
  const entry = actions.find((action) => action.id === featureChoice) ?? actions[0];
  const visible = visibleTokens();
  const targets = battle.actors.filter((actor) => occupies(actor) && actorIsUp(actor) && (!visible || visible.has(actor.id)));
  const enemies = targets.filter((target) => target.side !== actor.side && target.side !== "neutral").sort((a, b) => distanceFt(actor, a) - distanceFt(actor, b));
  const wildTargets=entry?.roll || entry?.resource==='bolsteringMagic' ? wildMagicTargets(battle,actor,entry,map) : null;
  const targetList = wildTargets ?? (['artificer-drink','efa-drink'].includes(entry?.id) ? battle.actors.filter(target=>
    (!visible || visible.has(target.id) || target===actor) && canAdministerElixir(actor,target,entry.id==='efa-drink')) :
    entry?.id==='artificer-restore' ? battle.actors.filter(target=>
      !target.dead && occupies(target) && (!visible || visible.has(target.id) || target===actor) && distanceFt(actor,target)<=5) :
    entry?.id === "lay-on-hands" ? battle.actors.filter((target) =>
    (!visible || visible.has(target.id)) && !layOnHandsTarget(actor,target)) :
    entry?.id === "inspire" ? targets.filter((target) => inspirationTarget(actor,target)) :
    entry?.id === "touch-of-the-long-death" ? battle.actors.filter(target=>
      (!visible || visible.has(target.id)) && longDeathTarget(battle,actor,target,map)) :
    entry?.target === "creature" ? targets :
    entry?.target === "ally" ? targets.filter((target) => target.side === actor.side && target !== actor) :
    entry?.target === "ally-or-self" ? targets.filter((target) => target.side === actor.side && (target === actor || distanceFt(actor, target) <= 5)) :
      entry?.target === "party" ? targets.filter(target=>sameParty(actor,target)) : enemies);
  const stormControls = entry?.fields==="storm-ammo" ? field("Rounds","storm-rounds",
    [10,20,30,40,50].filter(rounds=>rounds<=actor.stormforge.restCraft).map(rounds=>option(rounds,rounds+" · "+rounds/10+" gp"))) :
    entry?.fields==="storm-forge" || entry?.fields==="storm-attune" ? field("Stormforged Weapon","storm-weapon",
      Object.entries(stormWeapons).filter(([id])=>entry.fields==="storm-forge" ? !actor.stormforge.owned.includes(id) :
        actor.stormforge.owned.includes(id) && actor.stormforge.attuned!==id).map(([id,weapon])=>option(id,weapon.name))) : "";
  const abilityControls = entry?.fields ? abilityFields(actor, battle, entry, map).map((control) => control.type === "select" ?
    field(control.label, control.id, control.options.length ? control.options.map((choice, index) => option(choice.value,choice.label,index===0,choice)) : [option("", "None available")],
      control.sorts && control.options.length>1 ? 'size="5"' : '',
      {key:`${actor.id}:${entry.id}:${control.id}`,sorts:control.sorts,placeholder:control.placeholder,retainValue:true}) :
    input(control.label, control.id, control.value, "number", 'min="' + control.min + '" max="' + control.max + '" step="1"')).join("") : "";
  const unarmed = strikeChoices(actor, entry);
  const used = entry?.timing === "bonus" && turnView(battle, actor).bonusUsed || entry?.timing === "action" && turnView(battle, actor).action ||
    entry?.resource && !actor.resources?.[entry.resource]?.unlimited && !(actor.resources?.[entry.resource]?.current >= entry.cost) || entry?.id === "ki-fueled" && !turnView(battle, actor).kiAction;
  return (context.game ? '' : '<div class="feature-resource-row">' + resources + "</div>") + (entry ? `<form id="class-action-form" class="play-form">
    ${context.game ? '<input type="hidden" id="feature-select" value="' + escape(entry.id) + '">' : field("Class ability", "feature-select", actions.map((action) => option(action.id, action.name +
    (action.resource ? " · " + action.cost + " " + actor.resources[action.resource].name : ""), action.id === entry.id)))}
    ${entry.target || entry.attack ? field("Target", "feature-target", targetList.map((target, index) =>
      option(target.id, target.name, index === 0))) : ""}
    ${entry.id==="hour-of-reaping" ? '<p>Each creature within 30 ft that can see you must make a Wisdom save. This includes allies.</p>' : ""}
    ${abilityControls}${stormControls}
    ${entry.point ? entry.roll ? '<p>'+escape(entry.description)+'</p>' : entry.id?.includes('spirit-totem') ? '<p>Choose a visible point for the spirit.</p>' :
      entry.id==="wild-companion" ? '<p>Choose a visible, unoccupied square within 10 ft.</p>' :
      entry.id==="lorehold-bind" ? '<p>Choose the square of a freestanding Medium statue within 10 ft.</p>' :
      '<p>Choose a surface or object on the map within 60 ft.</p>' : ""}
    ${entry.attack ? field(entry.weapons ? "Weapon" : entry.monkWeapon ? "Monk weapon or unarmed strike" : "Unarmed strike", "feature-unarmed", unarmed.map((weapon, index) => option(index, weapon.name, index === 0))) : ""}
    ${entry?.id === "flurry-strike" && hasFeature(actor,"Open Hand Technique") ? field("Open Hand Technique","feature-open-hand",[
      option("","None",true),option("prone","Knock prone · Dexterity save"),option("push","Push 15 ft · Strength save"),option("reactions","Prevent reactions")
    ]) : ""}
    ${entry.area ? `<fieldset class="feature-burst-targets"><legend>${entry.id==='watchers-will' ?
      "Choose up to "+Math.max(1,actor.ability.cha ?? 0)+" creatures within 30 ft" : entry.roll ? "Choose targets within 30 ft" : "Astral Arms targets within 10 ft"}</legend>${(wildTargets ?? targets).filter((target) =>
        (entry.roll || target !== actor) && distanceFt(actor, target) <= entry.area).map((target) => `<label><input type="checkbox" name="burst-target"
      value="${escape(target.id)}"${entry.id!=='watchers-will' && target.side === "hostile" ? " checked" : ""}> ${escape(target.name)}</label>`).join("")}</fieldset>` : ""}
    <button class="button primary small" type="submit"${used || entry.point || (entry.target || entry.attack) &&
      !["homunculus-order","lorehold-order"].includes(entry.id) && !targetList.length ? " disabled" : ""}>Use ability</button>
  </form>` : "<p>Open the character’s Actions tab to read its class features.</p>") +
    '<details class="hotbar-utilities"><summary>More class controls</summary><div class="play-action-row">' + (battle.round ? "" : actionButton("Rest · "+shortRestsLeft(battle,actorPartyId(actor))+" short rests left", "game-rest")) + actionButton("Feature rules", "inspect", { id: actor.id }) + inspiration + cuttingWords + freeHand + reactionArm + "</div>" + checks + '</details>';
}

function setupControls() {
  if (battle.round || sceneJobs.has(battle)) return "";
  const eligible = context.characters.filter((character) => !battle.actors.some((actor) => actor.id === "party:" + character.id));
  return `<div class="play-stack">
    ${eligible.length ? `<div class="play-inline">
      ${field("Party member", "play-party", [option("", "Choose character", !selectedParty),
  ...eligible.map((character) => option(character.id, character.name, character.id === selectedParty))])}
      ${spawnField("play-spawn", selectedSpawnId)}
      ${actionButton("Add token", "add-party", { disabled: !selectedParty })}
    </div>` : battle.actors.some((actor) => actor.side === "party") ? "" : '<p><a class="text-link" href="#characters">Import a party member</a> to place your character on the map.</p>'}
    ${hasArchive() ? `<form id="creature-form" class="play-inline">
      ${input("Monster name", "creature-name", "", "search", 'required placeholder="Goblin"')}
      ${input("Source", "creature-source", "MM", "text", 'required maxlength="24"')}
      ${field("Side", "creature-side", [option("hostile", "Hostile"), option("neutral", "Neutral"), option("party", "Friendly")])}
      <button class="button outline small" type="submit">Add monster</button>
    </form>` : ""}
  </div>`;
}

function sceneMarkers(region) {
  const markers = (battle.markers ?? []).filter((marker) => marker.origin === areaKey(region));
  const features = featuresInRegion({features:sceneFeatures()}, areaKey(region));
  if (!markers.length && !features.length) return "";
  return '<ul class="scene-markers">' + markers.map((marker) => `<li>
    ${actionButton(marker.name, "inspect-marker", { id: marker.id })}
    ${marker.hidden && !marker.revealed ? actionButton("Reveal", "reveal-marker", { id: marker.id }) : ""}
  </li>`).join("") + features.filter((feature) => !markers.some((marker) => marker.id === feature.id)).map((feature) => `<li>
    <span>${escape(feature.name)} · ${escape(feature.state)}</span>
    ${feature.state === "hidden" || feature.state === "hinted" ? actionButton("Reveal", "reveal-feature", { id: feature.id }) : ""}
  </li>`).join("") + "</ul>";
}

function roomPanel() {
  const roster = room ? roomRoster(map, room) : [];
  const homebrew = listHomebrew("monsters");
  const authored = map.module === "LMoP" && map.id === "1ab";
  const starting = battle.actors.filter((actor) => actor.origin === areaKey(room) && actor.side !== "party");
  const unavailable = battle.unplacedScene?.[areaKey(room)] ?? 0;
  return `<section class="play-panel">
    <h2>Room</h2>
    ${map.regions.length ? field("Map area", "play-room", [option("", "Choose a room", !room),
  ...map.regions.map((region) => {
    const id = areaKey(region);
    const instance = id === region.id ? "" : " (" + id.split(":").at(-1) + ")";
    return option(id, (region.entry?.name ?? region.id) + instance, id === areaKey(room));
  })]) : '<p>The archive has no tagged rooms for this map.</p>'}
    ${room ? `<div class="room-body">
       ${roomNotes[room.id] && authored ? `<p class="play-hint">${roomNotes[room.id]}</p>` : ""}
       ${starting.length ? `<p>${plural(starting.length, "room token")}${starting.some(({ dead }) => dead) ?
        " · " + starting.filter(({ dead }) => dead).length + " defeated" : ""}</p>` : ""}
       ${unavailable ? `<p>${plural(unavailable, "creature")} need more space for placement.</p>` : ""}
       ${authored && room.id === "021" && !battle.round && starting.some((actor) => actor.kennelWolf && actor.chained && !actor.dead)
        ? actionButton("Set wolves hostile", "release-wolves") : ""}
       ${!battle.round && !sceneJobs.has(battle) && roster.length ? `<div class="play-inline">
         ${field("Creature reference", "room-creature", roster.map((entry, index) => option(index, entry.nickname ?? entry.name, index === selectedCreature)))}
         ${actionButton("Add token", "add-room-monster")}
       </div>` : ""}
       ${!battle.round && !sceneJobs.has(battle) && homebrew.length ? `<div class="play-inline">
         ${field("Homebrew creature", "homebrew-creature", homebrew.map((entry, index) => option(index, entry.name, index === selectedHomebrew)))}
         ${actionButton("Add homebrew", "add-homebrew-monster")}
       </div>` : !battle.round && !homebrew.length ? '<p class="play-hint">Save creatures under Homebrew to place custom tokens here.</p>' : ""}
       ${sceneMarkers(room)}
       ${room.entry ? `<details><summary>Room entry</summary><div class="room-text">${formatEntries(room.entry.entries)}</div></details>` : ""}
    </div>` : '<p>Pick an area from the list or select a highlighted room on the grid.</p>'}
  </section>`;
}

function manualHP() {
  const actors = battle.actors.filter((actor) => !actor.dead);
  if (!actors.length) return "";
  return `<details class="manual-hp">
    <summary>Apply a manual ruling</summary>
    <form id="manual-hp-form" class="play-form">
      ${field("Token", "manual-target", actors.map((actor) => option(actor.id, actor.name, actor.id === targetId)))}
      <div class="play-field-row">
        ${field("Effect", "manual-effect", [option("damage", "Damage"), option("heal", "Healing")])}
        ${input("Amount", "manual-amount", "", "number", 'min="0" max="999" required')}
      </div>
      ${field("Damage type", "manual-type", ["untyped", "acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]
    .map((type) => option(type, type.charAt(0).toUpperCase() + type.slice(1))))}
      <button type="submit" class="button outline small">Apply effect</button>
    </form>
  </details><details class="manual-hp"><summary>Falling damage</summary><form id="fall-form" class="play-form">
    ${field("Falling character", "fall-target", actors.filter(canControl).map(actor => option(actor.id, actor.name, actor.id === selectedId)))}
    ${input("Fall height (ft)", "fall-height", Math.max(10, absoluteAltitude(battle, actors.find((a) => a.id === selectedId) || {}) || 10), "number", 'min="0" max="10000" step="5" required')}
    <label><input name="slow-fall" type="checkbox" checked> Use Slow Fall if available (reaction)</label>
    <button class="button outline small" type="submit">Resolve fall</button></form></details>`;
}

/** What the on-board fly control shows for this character, or nothing if they are not off the ground and cannot be. */
function flightState(actor) {
  if (!actor || !occupies(actor) || !actorIsUp(actor) || !canControl(actor)) return null;
  const flying = canFly(actor), height = altitudeOf(actor);
  if (!flying && height <= 0) return null;
  const room = ceilingOverActor(battle, map, actor) - groundUnder(battle, actor);
  return {id: actor.id, name: actor.name, height, ceiling: Number.isFinite(room) ? room : null, up: flying && height + 5 <= room};
}

/** The DM can lift a creature that has no way to fly: thrown, carried, or standing on something. */
function altitudeControls(actor) {
  if (!hostRole() || !actor || !occupies(actor) || canFly(actor) || !canControl(actor)) return "";
  const label = elevationLabel(battle, actor), ground = groundUnder(battle, actor);
  return `<div class="altitude-controls" role="group" aria-label="Altitude">
    <p class="party-help">${label ? escape(label) : "On the ground"}${ground ? ` · ledge ${ground} ft` : ""}</p>
    <div class="play-action-row">
      <button type="button" class="button outline small" data-play="altitude-up">+5 ft</button>
      <button type="button" class="button outline small" data-play="altitude-down">−5 ft</button>
      <button type="button" class="button outline small" data-play="altitude-land">Land</button>
    </div>
  </div>`;
}

function tokenPanel() {
  const ordered = battle.round ? battle.order.map((id) => battle.actors.find((record) => record.id === id)).filter(listedInOrder) : battle.actors;
  const actor = selectedActor();
  const canStart = !sceneJobs.has(battle) && canRollInitiative();
  return `<section class="play-panel token-panel">
    <div class="play-heading"><h2>${battle.round ? "Initiative" : "Tokens"}</h2>
      ${battle.round ? `<span class="tag">Round ${battle.round}</span>` : ""}
    </div>
    ${ordered.length ? `<div class="play-tokens">${ordered.map((entry, index) =>
    `<button type="button" class="play-token${entry.id === actor?.id ? " active-token" : ""}${entry.dead ? " defeated" : ""}"
        data-play="token" data-id="${escape(entry.id)}" aria-pressed="${entry.id === (battle.round ? targetId : selectedId)}">
        <span class="token-marker token-${entry.side}" aria-hidden="true">
          <span data-token-initial>${escape(entry.marker ?? entry.name.charAt(0).toUpperCase())}</span>
          <canvas data-creature-portrait="${escape(entry.id)}" hidden></canvas>
        </span>
        <span><strong>${escape(entry.name)}</strong><small>${entry.hp} / ${entry.maxHp} HP · AC ${entry.ac}
          ${entry.side === "hostile" ? " · Game controlled" : entry.side === "neutral" ? " · Neutral" : ""}${entry.tempHp ? " · +" + entry.tempHp + " temp" : ""}${elevationLabel(battle, entry) ? " · " + escape(elevationLabel(battle, entry)) : ""}${entry.prone ? " · Prone" : ""}${entry.dead ? " · Defeated" : ""}</small></span>
        ${battle.round ? `<span class="initiative-value" title="Initiative">${entry.initiativeRoll ?? index + 1}</span>` : ""}
      </button>`).join("")}</div>` : sceneJobs.has(battle) ? '<p role="status">Placing room tokens…</p>' : '<p>Add a party member or a creature from the room entries.</p>'}
    ${setupControls()}
    ${actor && !battle.round ? `<form class="token-settings" id="token-settings">
      <div class="play-field-row">
        ${input("Attacks per Attack action", "actor-swings", actor.swings, "number", 'min="1" max="8" required')}
        ${input("Current HP", "actor-hp", actor.hp, "number", 'min="0" max="' + actor.maxHp + '" required')}
        ${!actor.id.startsWith("party:") && actor.side !== "party" ? field("Disposition", "actor-side",
      [option("hostile", "Hostile", actor.side === "hostile"), option("neutral", "Neutral", actor.side === "neutral")]) : ""}
      </div>
      ${actor.spells.length ? `<div class="play-field-row">
        ${input("Spell save DC", "actor-spell-dc", actor.spellDC, "number", 'min="1" max="40"')}
        ${input("Spell attack bonus", "actor-spell-attack", actor.spellAttack, "number", 'min="-10" max="30"')}
        ${input("Spellcasting modifier", "actor-spell-ability", actor.spellAbility, "number", 'min="-10" max="15"')}
      </div>` : ""}
      ${Object.keys(actor.slots).length ? `<details><summary>Spell slots</summary><div class="play-field-row slot-fields">${Object.entries(actor.slots).map(([level, pool]) =>
        input("Level " + level + (pool.maximum != null ? " / " + pool.maximum : ""), "slot-" + level, pool.current ?? "", "number",
          'min="0" max="' + (pool.maximum ?? 20) + '"')).join("")}</div></details>` : ""}
      <div class="play-action-row"><button type="submit" class="button outline small">Save token</button>
        ${importedCharacter(actor) ? actionButton("Update token from sheet", "refresh-party-token") : ""}${actionButton("Remove token", "remove-token")}</div>
    </form>` : ""}
    ${battle.round && actor ? `<div class="turn-info">
      <h3>${escape(actor.name)}’s turn</h3>
      ${canControl(actor) ? `<p>${moveLeft(battle, actor)} ft left · ${turnView(battle, actor).action ? (turnView(battle, actor).action === "attack" && attacksLeft(battle,actor) ? attacksLeft(battle,actor) + " attacks left" : "Action used") : "Action ready"} · ${turnView(battle, actor).bonusUsed ? "Bonus action used" : "Bonus action ready"}</p>` : ""}
      ${playOptions(actor)}
    </div>` : ""}
    <div class="play-action-row">
      ${battle.round ? canControl(actor) ? actionButton("End turn", "end", { id:actor.id, primary:true,
        disabled:Boolean(battle.movement || battle.classReaction || !canEndTurn(battle,actor)) }) : ""
      : actionButton("Roll initiative", "start", { primary: true, disabled: !canStart })}
      ${battle.round && !(battle.boutId && !boutStuck()) ? actionButton("End initiative", "end-initiative", { disabled: Boolean(battle.movement) }) : ""}
      ${!battle.boutId && (battle.round || battle.actors.length) ? actionButton("Reset encounter", "reset") : ""}
    </div>
    ${manualHP()}
  </section>`;
}

function archivePanel() {
  return `<details class="play-archive"${!hasArchive() ? " open" : ""}>
    <summary>5etools archive <span>${archiveName() ? escape(archiveName()) : "Attach a ZIP to play adventure maps"}</span></summary>
    <div class="play-archive-body">
      <p>Open your 5etools ZIP in this browser to load adventure maps, room entries, and stat blocks.</p>
      <div class="play-action-row">
        ${actionButton(hasArchive() ? "Change ZIP" : "Choose 5etools ZIP", "archive-picker", { primary: !hasArchive(), disabled: pending })}
        ${context.localArchive ? actionButton("Use supplied archive", "archive-local", { disabled: pending }) : ""}
      </div>
      <input type="file" id="play-archive-file" accept=".zip,application/zip" hidden>
    </div>
  </details>`;
}

function formatPixels(value) {
  return String(Math.round(value * 100) / 100);
}

function gridSettings() {
  if (!map.sourceGrid) return "";
  const alignment = gridDraft ?? map.printedGrid;
  const artFit = currentArtworkFit();
  const squareFt = currentSquareFt();
  const fields = [
    ["Square width", "width", 'min="1"'], ["Square height", "height", 'min="1"'],
    ["Horizontal offset", "x", ""], ["Vertical offset", "y", ""],
  ];
  return `<details id="grid-settings" class="grid-settings">
    <summary>Map image placement &amp; grid</summary>
    <div class="grid-settings-body">
      <p class="play-hint">Rooms, monsters, and markers stay fixed. Move the uploaded picture underneath them.</p>
      <form id="art-fit-form" class="play-form">
        <div class="play-field-row">
          ${input("Image scale (%)", "art-fit-scale", formatPixels(artFit.scale * 100), "number", 'min="25" max="400" step="0.1"')}
          ${input("Shift right (px)", "art-fit-x", formatPixels(artFit.x), "number", 'step="any"')}
          ${input("Shift down (px)", "art-fit-y", formatPixels(artFit.y), "number", 'step="any"')}
        </div>
        <p id="art-fit-feedback" role="status" class="play-hint">${calibrateGrid || artFitDraft ? "Previewing image placement. Save when rooms sit on the right parts of the picture." : ""}</p>
        <div class="play-action-row">
          <button type="submit" class="button primary small">Save image placement</button>
          ${actionButton("Reset image placement", "reset-art-fit")}
        </div>
      </form>
      ${field("Grid display", "grid-overlay", Object.entries(gridModes).map(([mode, label]) =>
    option(mode, label, (battle.gridOverlay ?? "artwork") === mode)))}
      ${field("Printed square", "grid-square-ft", [
        option(5, "5 feet (1 tactical cell)", squareFt === 5),
        option(10, "10 feet (2×2 tactical cells)", squareFt === 10),
      ])}
      <p class="play-hint"><strong id="grid-align-source">${alignmentDescription()}</strong> · Optional: match orange guides to printed squares. Each printed square is ${squareFt} ft; movement still uses 5-foot cells.</p>
      <form id="grid-align-form" class="play-form">
        <div class="play-field-row grid-scale-row">
          ${input("Square scale (%)", "grid-align-scale", formatPixels(scaleFromAlignment(alignment)), "number", 'min="25" max="400" step="0.1"')}
        </div>
        <div class="play-field-row">${fields.map(([label, key, limit]) =>
      input(label + " (px)", "grid-align-" + key, formatPixels(alignment[key]), "number", limit + ' step="any" required')).join("")}</div>
        <p id="grid-align-feedback" role="status" class="play-hint">${gridDraft ? "Previewing the adjusted guides. Save when the orange lines match the printed squares." : ""}</p>
        <div class="play-action-row">
          <button type="submit" class="button primary small">Save grid alignment</button>
          ${actionButton("Reset grid to automatic", "reset-grid")}
        </div>
      </form>
    </div>
  </details>`;
}

function readAlignment() {
  const form = root().querySelector("#grid-align-form");
  const alignment = Object.fromEntries(gridFields.map((field) => [field, form.querySelector("#grid-align-" + field).valueAsNumber]));
  return gridFields.every((field) => Number.isFinite(alignment[field])) && alignment.width > 0 && alignment.height > 0 ? alignment : null;
}

/** The creatures a DM can place: the built-in ones, every book's when an archive is attached, then their own homebrew. */
async function loadBestiary() {
  const archived = hasArchive();
  if (dmBestiary && dmBestiaryArchived === archived) return dmBestiary;
  dmBestiaryArchived = archived;
  const everyBook = archived ? fetch(new URL("./monster-search.json", import.meta.url)).then(response => {
    if (!response.ok) throw new Error("The creature list could not be read.");
    return response.json();
  }) : Promise.resolve([]);
  dmBestiary = Promise.all([monsterStats(), everyBook]).then(([monsters, books]) => {
    const named = new Map(), add = (name, source, data) => named.set(source === "MM" ? name : name + " (" + source + ")", {name, source, data});
    for (const {name, source} of books) add(name, source);
    // A built-in stat block stands in for its archive entry.
    for (const data of Object.values(monsters)) add(data.name, data.source, data);
    // The DM's own creatures go by their names alone.
    for (const data of DM_CREATURES) named.set(data.name, {name:data.name, source:data.source, data});
    for (const entry of listHomebrew("monsters")) named.set(entry.name + " (homebrew)", {name:entry.name, source:"HB", data:monsterStatBlock(entry)});
    return named;
  }).catch(error => { dmBestiary = null; throw error; });
  return dmBestiary;
}

/** A crystal sanctuary offers its own dragons first, when the archive that holds them is attached. */
const CRYSTAL_DRAGONS = ["Crystal Dragon Wyrmling", "Young Crystal Dragon", "Adult Crystal Dragon", "Ancient Crystal Dragon", "Crystal Greatwyrm"];
/** The creature a typed name means. Without a book named, the Monster Manual's, then the newest reprint. */
function namedCreature(bestiary, typed) {
  const wanted = typed.toLowerCase(), all = [...bestiary];
  const exact = all.find(([label]) => label.toLowerCase() === wanted);
  if (exact) return exact[1];
  const same = all.map(([, entry]) => entry).filter(entry => entry.name.toLowerCase() === wanted);
  return same.find(entry => entry.source === "MM") ?? same.find(entry => entry.source === "MPMM") ?? same[0];
}

/** An archive's stat block. One written as a copy of another takes that one's numbers, under its own. */
async function archiveStats(name, source, depth = 0) {
  const record = await monsterRecord(name, source);
  if (!record?._copy || depth > 4) return record;
  const original = await archiveStats(record._copy.name, record._copy.source, depth + 1);
  if (!original) return record;
  // The original's token art goes by its name, so it is found from the copy later instead.
  const {hasToken, token, tokenHref, ...inherited} = original;
  return {...inherited, ...record};
}

async function dmPlace(x, y) {
  const typed = dmPick.trim();
  if (!typed) throw new Error("Choose a creature to place first.");
  const actor = await spawnCreature(x, y, typed, dmSide, dmUnseen);
  selectedId = actor.id;
  // The square is taken now: nothing is shown until the pointer moves on.
  cursor = null;
  status = actor.name + " placed" + (actor.unrevealed ? ", hidden from players." : ".");
}

/** The creatures stood on the map in the dungeon builder take their places as the room opens. */
/** What the builder laid out, set up in a new room: the height of the ground, the chests, the creatures. */
async function furnishBuilderRoom(characters, state = battle, board = map) {
  // Heights are read from the room's own walls, so it needs them before anything is stood on the ground.
  Object.assign(state, {wallData:structuredClone(board.wallData), wallRevision:1, worldLootVersion:1});
  if (board.pixel.chests.length) {
    // A fresh roll for every room: the same map run again holds different finds.
    const chests = chestMarkers({...board.pixel, seed:Math.floor(Math.random()*1e9)}, characters);
    for (const [i, marker] of chests.entries()) {
      if (board.pixel.chests[i].mimic) {
        try { marker.mimic = await builderMimic(marker.id, board); }
        catch (error) { log(state, "A mimic was left as a plain chest: " + error.message); }
      }
      (state.markers ??= []).push(marker);
    }
  }
  await placeBuilderCreatures(state, board);
  settleHeights(state);
}

/**
 * A painted map the room has not been to yet is furnished before the party arrives: walls, monsters, chests
 * and the square they come in by. Returns what could not be placed.
 */
async function furnishForVisit(room, board) {
  const scene = room.world?.maps?.[board.key];
  if (scene?.environment) {
    scene.environment.wallData ??= structuredClone(board.wallData);
    return [];
  }
  const fresh = {...newBattle(), authoredLighting:true, dm:room.battle.dm, spellRules:room.battle.spellRules};
  const [x, y] = board.pixel.start[0] ?? [0, 0];
  createSpawnMarker(fresh, {x, y, name:"Party arrival"});
  const heroes = new Set(room.battle.actors.filter(actor => actor.side === "party").map(actor => actor.id));
  await furnishBuilderRoom(context.characters.filter(record => heroes.has("party:" + record.id)), fresh, board);
  fresh.sceneReady = true;
  room.world ??= {version:1, maps:{}};
  room.world.maps[board.key] = {map:structuredClone(board), partyPositions:{}, alignment:null,
    environment:Object.fromEntries(sceneFields.filter(key => fresh[key] !== undefined).map(key => [key, fresh[key]]))};
  room.battle.actors = [...room.battle.actors, ...fresh.actors];
  return fresh.log.filter(line => /left off the map|left as a plain chest/.test(line));
}

async function builderMimic(chestId, board) {
  const found = namedCreature(await loadBestiary(), "Mimic");
  if (!found) throw new Error("No mimic in the bestiary.");
  const {name, source} = found;
  const actor = await creatureActor({name, source, data:found.data ?? await archiveStats(name, source), side:"hostile"});
  return Object.assign(actor, {id:"mimic-" + chestId, sceneKey:board.key});
}

async function placeBuilderCreatures(state, board) {
  const painted = savedDungeons().find(entry => "custom-" + entry.id === board.key);
  for (const { name, x, z, side, hidden, label } of painted?.monsters ?? []) {
    try { await spawnCreature(x, z, name, side, hidden && Boolean(state.dm), label, state, board); }
    catch (error) { log(state, name + " was left off the map: " + error.message); }
  }
}

async function spawnCreature(x, y, typed, side, unseen, label, state = battle, board = map) {
  const found = namedCreature(await loadBestiary(), typed);
  if (!found) throw new Error("No creature called " + typed + ". Pick one from the list." + (hasArchive() ? "" : " Other books’ creatures need your 5etools archive attached."));
  const {name, source} = found, data = found.data ?? await archiveStats(name, source);
  const count = state.actors.filter(entry => entry.statName?.toLowerCase() === name.toLowerCase()).length;
  const nickname = label || (count && name + " " + (count + 1));
  const actor = await creatureActor({name, source, data, side, ...(nickname && {nickname})});
  actor.side = side;
  if (unseen && side !== "party") actor.unrevealed = true;
  if (!canStand(state, actor, x, y, board)) throw new Error("There isn’t room for " + actor.name + " on that square.");
  placeToken(state, actor, x, y, board);
  actor.sceneKey = board.key;
  state.actors.push(actor);
  if (state.round && !actor.unrevealed && actor.side !== "neutral") joinInitiative(state, actor);
  return actor;
}

// The DM can still pick out a defeated creature, to give it hit points again.
const fallenAt = (x, y) => battle.actors.find(actor => actor.dead && !actor.id.startsWith("party:") && actor.x != null &&
  onViewerFloor(actor) && containsCell(actor, x, y));

const MARKING = ["note", "fog", "point", "measure", "area"];

function dmClick(x, y) {
  if (dmTool === "place") return interact(() => dmPlace(x, y));
  if (dmTool === "note") return tableScreen.newNote({x, y});
  if (dmTool === "point" || dmTool === "measure" || dmTool === "area" || dmTool === "fog") return void tableScreen.mapClick(dmTool, {x, y});
  const here = tokenAt(x, y, pickedAt(x, y), false) ?? (dmMoving ? undefined : fallenAt(x, y));
  if (here && here.id !== dmMoving) { dmMoving = selectedId = here.id; dmGoing = marchers(battle, map, here.id); dmPicked = {id:here.id, turn:turnMark()}; redraw(); return; }
  if (!dmMoving) return;
  const id = dmMoving, going = dmGoing.length > 1 ? dmGoing : null;
  return interact(() => {
    const actor = battle.actors.find(entry => entry.id === id);
    if (!actor) return;
    if (going) {
      const moved = marchTo(battle, map, going, {x, y});
      dmMoving = "";
      cursor = null;
      status = moved.length + " heroes moved.";
      return;
    }
    if (!canStand(battle, actor, x, y, map)) throw new Error("There isn’t room for " + actor.name + " on that square.");
    placeToken(battle, actor, x, y, map);
    dmMoving = "";
    cursor = null;
    status = actor.name + " moved.";
  });
}

/** While a DM tool is out, the pointer shows where a creature would go, not what the last action would do. */
const dmAiming = () => Boolean(dmTool && context?.game && !wallEditor.active && amDm());

/** The creature the pointer is carrying: the one being moved, or the one named in the Add box. */
function dmCarried() {
  if (dmTool === "move") return battle.actors.find(actor => actor.id === dmMoving) ?? null;
  const typed = dmPick.trim();
  if (!typed) return null;
  if (dmGhost?.typed !== typed) void buildGhost(dmGhost = {typed, actor:null});
  return dmGhost.actor;
}

async function buildGhost(wanted) {
  try {
    const found = namedCreature(await loadBestiary(), wanted.typed);
    if (!found) return;
    const {name, source} = found;
    wanted.actor = await creatureActor({name, source, data:found.data ?? await archiveStats(name, source), side:dmSide});
    if (dmGhost === wanted && cursor?.placing) paintBoard();
  } catch { /* The click that follows says what is wrong with it. */ }
}

/** The squares under the pointer, and a see-through figure where there is room for one. */
function dmPlacement() {
  if (!dmAiming() || MARKING.includes(dmTool)) {
    if (cursor?.placing) { cursor = null; previewMessage = ""; }
    return null;
  }
  // Whatever walk or spell was being previewed is put away.
  clearTimeout(explorationPreview);
  if (cursor && !cursor.placing) cursor = null;
  pathPreview = tacticalMove = null;
  previewMessage = "";
  if (!cursor || (dmTool === "move" && !dmMoving)) return null;
  const {x, y} = cursor, carried = dmCarried();
  const stood = {...(carried ?? {}), x, y};
  const cells = actorCells(stood).filter(cell => cell.x >= 0 && cell.y >= 0 && cell.x < map.cols && cell.y < map.rows);
  if (!carried) {
    previewMessage = "Choose a creature to place.";
    return {cells};
  }
  const fits = canStand(battle, carried, x, y, map);
  previewMessage = fits ? (dmTool === "move" ? "Move " : "Place ") + carried.name + " here" : "No room for " + carried.name + " here";
  const figure = fits ? {...stood, id:"dm-ghost", side:dmTool === "move" ? carried.side : dmSide, placing:true, unrevealed:false} : null;
  return {cells, fits, figure, of:carried.id};
}

const turnMark = () => battle.round + ":" + battle.order?.[battle.turn];

/** Saves a change from the score sheet, waiting its turn so that quick taps are never lost. */
let tableQueue = Promise.resolve();
function tableAct(run, onError) {
  const room = table;
  const job = async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      while (room === table && room?.writing) await new Promise(resolve => setTimeout(resolve, 40));
      if (room !== table) return false;
      let failure;
      const ok = await interact(() => run(battle), {cosmetic: true, quietError: true, onError: error => { failure = error; }});
      if (failure) { onError?.(failure.message); return false; }
      if (ok) return true;
    }
    onError?.("That could not be saved. Check the connection and try again.");
    return false;
  };
  return tableQueue = tableQueue.then(job, job);
}

function showOnBoard(id) {
  const actor = battle.actors.find(entry => entry.id === id);
  const trap = !actor && boardFeatureMarkers().find(marker => marker.id === id);
  if (actor && Number.isInteger(actor.x)) { selectedId = actor.id; dmMoving = ""; camera?.reveal(cameraActorPoint(actor)); redraw({soft:true}); }
  else if (trap) camera?.reveal(mapPoint({x: trap.x + .5, y: trap.y + .5}));
}

let faceOf = null, facesWanted = false;
function creatureFace(name) {
  if (!facesWanted) {
    facesWanted = true;
    void import("./dungeon-view.mjs").then(module => { faceOf = module.creatureThumb; syncTable(); }, () => { facesWanted = false; });
  }
  return faceOf?.(name) ?? null;
}

/** The DM's camera, as far as the players' view is concerned. */
/** A view that takes in a box of squares, for a screen wider than it is high. */
function framing({x0, y0, x1, y1}, azimuth) {
  const sin = Math.abs(Math.sin(azimuth)), cos = Math.abs(Math.cos(azimuth)), w = x1 - x0, h = y1 - y0;
  // The floor lies away from the eye, so its depth takes up about two thirds as much of the screen.
  return {x: (x0 + x1) / 2, y: (y0 + y1) / 2, across: Math.max(14, w * cos + h * sin, (w * sin + h * cos) * .67 * 16 / 9) * 1.04, azimuth};
}

function dmCamera() {
  const control = root()?.querySelector("#play-grid")?.pixelView, now = control?.get();
  if (!now) return null;
  return {
    mine: () => control.get(),
    // Where the frame is drawn while the screen follows along: on whoever is up, or else the party.
    suggest(view) {
      const up = battle.actors.find(actor => actor.id === currentEntry(battle)?.id && Number.isInteger(actor.x));
      const party = up ? [up] : battle.actors.filter(actor => actor.side === "party" && Number.isInteger(actor.x) && onViewerFloor(actor));
      // With nobody to go after, their screen takes in all that they know of.
      const known = !party.length && knownBounds(battle, map);
      if (known) return framing(known, now.azimuth);
      const middle = key => party.length ? party.reduce((sum, actor) => sum + actor[key] + .5, 0) / party.length : (key === "x" ? map.cols : map.rows) / 2;
      return {x: middle("x"), y: middle("y"), across: view.across ?? 30, azimuth: now.azimuth};
    },
    whole: () => framing({x0: 0, y0: 0, x1: map.cols, y1: map.rows}, now.azimuth),
  };
}

const tableScreen = createTableScreen({
  act: tableAct,
  find: showOnBoard,
  maps: dmMapChoices,
  goToMap,
  openSheet: id => playerSheet.show(id),
  sheetLink: playerSheetLink,
  move(id, going) {
    showOnBoard(id);
    resetActionSelection();
    dmTool = category = "move"; tool = "move"; dmMoving = id; dmGoing = going ?? marchers(battle, map, id);
    redraw({soft:true});
  },
  // The one clicked sets off without the rest.
  moveAlone() { dmGoing = [dmMoving]; redraw({soft:true}); },
  // Cancelling a move leaves the move tool out; finishing with any other tool goes back to it.
  cancel() { dmTool = "move"; dmMoving = ""; redraw({soft:true}); },
  async tool(name) {
    dmTool = dmTool === name ? "" : name; dmMoving = ""; tacticalPoint = touchAim = null;
    if (dmTool) { resetActionSelection(); category = tool = "move"; }
    redraw({soft:true});
    if (dmTool === "place") {
      try { await loadBestiary(); } catch (error) { status = error.message; }
      redraw({soft:true});
    }
  },
  async statBlock(id) {
    const actor = battle.actors.find(entry => entry.id === id);
    if (!actor?.statName) return "";
    const found = [...(await loadBestiary()).values()].find(entry => entry.name === actor.statName && entry.source === actor.source);
    // The archive's record has the whole text; the built-in ones keep only what the game plays.
    const data = (hasArchive() && await archiveStats(actor.statName, actor.source)) || found?.data;
    if (!data) throw new Error("Attach your 5etools archive to read " + actor.name + "’s stat block.");
    return statBlockHtml(data, actor.name);
  },
  openScreen() {
    if (!table) return;
    const url = location.pathname + "?screen=players" + sessionHash(table.id);
    if (!window.open(url, "wayfarer-players")) status = "Allow pop-ups, or open this address on the other screen: " + location.origin + url;
    // The screen needs to know what the players may see.
    if (!battle.tracker) void tableAct(ensureTracker);
    redraw({soft:true});
  },
  creatures: loadCreatureList,
  thumb: creatureFace,
  archive: hasArchive,
  first: () => map.pixel?.theme === "crystal" && hasArchive() ? CRYSTAL_DRAGONS.map(name => name + " (FTD)") : [],
  choose({pick, side, unseen, keep}) {
    if (pick !== undefined) dmPick = pick;
    if (side !== undefined) dmSide = side;
    if (unseen !== undefined) dmUnseen = unseen;
    dmGhost = null;
    // Picking a creature puts the placing tool in hand.
    if (!keep && dmTool !== "place") { dmTool = "place"; dmMoving = ""; tacticalPoint = touchAim = null; resetActionSelection(); category = tool = "move"; }
    redraw({soft:true});
    if (dmTool === "place") void loadBestiary().then(() => redraw({soft:true}), error => { status = error.message; redraw({soft:true}); });
  },
  /** What the game itself does, asked of it the same way its own buttons ask. */
  play(action, id, amount) {
    if (amount !== undefined) dmAmount = String(amount);
    const button = document.createElement("button");
    button.type = "button"; button.hidden = true; button.dataset.play = action;
    if (id !== undefined) button.dataset.id = id;
    root()?.append(button);
    button.click();
    button.remove();
  },
  camera: dmCamera,
  traps: () => map.module === CUSTOM ? unfoundTraps(battle, map).map((trap, i) => ({id: trap.id, label: trap.name + " " + (i + 1),
    shown: Boolean(battle.tracker.shownTraps?.includes(trap.id))})) : [],
  toggleTrap: id => tableAct(state => {
    const shown = state.tracker.shownTraps ?? [];
    state.tracker.shownTraps = shown.includes(id) ? shown.filter(entry => entry !== id) : [...shown, id];
    const trap = !shown.includes(id) && unfoundTraps(state, map).find(entry => entry.id === id);
    if (trap) uncoverSquare(state, map, {x: Math.floor(trap.x), y: Math.floor(trap.y)});
  }),
  addHero: (details, onError) => tableAct(state => {
    const actor = paperHero(details);
    const from = state.markers?.find(marker => marker.kind === "spawn") ?? (map.pixel?.start?.[0] ? {x: map.pixel.start[0][0], y: map.pixel.start[0][1]} : {x: 0, y: 0});
    // The nearest free square to where the party arrives.
    const free = Array.from({length: map.cols * map.rows}, (_, i) => ({x: i % map.cols, y: Math.floor(i / map.cols)}))
      .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
      .find(square => canStand(state, actor, square.x, square.y, map));
    if (!free) throw new Error("There is nowhere to stand.");
    placeToken(state, actor, free.x, free.y, map);
    actor.sceneKey = map.key;
    state.actors.push(actor);
    if (state.tracker.round) joinOrder(state, actor.id, tableRoll(actor));
  }, onError),
});

/** The address a player opens on their phone: this room, on their sheet. */
function playerSheetLink() {
  const base = location.protocol.startsWith("http") ? location.origin + location.pathname : "https://wayfarer-vtt.pages.dev/";
  const url = base + "?screen=sheet" + sessionHash(table.id);
  navigator.clipboard?.writeText(url).catch(() => {});
  return url;
}

/** Puts this player in a character's seat. */
async function takeSeat(id) {
  let failure = "";
  const ok = await tableAct(state => {
    const actor = state.actors.find(entry => entry.id === id && entry.side === "party");
    if (!actor || actor.dead) throw new Error("That character can’t be taken.");
    const owner = state.controllers?.[id];
    if (owner && owner !== controller) throw new Error("Another player claimed this character.");
    (state.controllers ??= {})[id] = controller;
    selectedId = id;
  }, message => { failure = message; });
  if (!ok) throw new Error(failure || "That could not be saved. Try again.");
  return id;
}

/** Brings one of this player's own characters into the room, as theirs. */
async function bringOwnCharacter(characterId) {
  const character = context.characters.find(entry => entry.id === characterId), connection = table;
  if (!character || !connection) throw new Error("That character isn’t in your library.");
  const actor = partyActor(character);
  if (actor.tokenImage) await uploadSessionToken(connection.id, actor.tokenImage);
  if (connection !== table) throw new Error("The room changed.");
  let failure = "";
  const ok = await tableAct(state => {
    add(actor, room ?? startingRegion(map));
    (state.sheets ??= {})[actor.id] = sharedSheet(character);
    (state.controllers ??= {})[actor.id] = controller;
  }, message => { failure = message; });
  if (!ok) throw new Error(failure || "That could not be saved. Try again.");
  return actor.id;
}

const playerSheet = createPlayerSheet({
  act: tableAct,
  claim: takeSeat,
  bring: bringOwnCharacter,
  available: () => context.characters.filter(record => !battle.actors.some(actor => actor.id === "party:" + record.id))
    .map(record => ({id: record.id, name: record.name, meta: [record.level && "Level " + record.level, record.species, record.characterClass].filter(Boolean).join(" · ")})),
  spell(spell) {
    const base = spell.reference ? spellByKey(spell.reference) : matchSpell(spell.name);
    const full = battle.reference?.spells?.[spell.reference] ?? (base && (cachedSpell(base) ?? base));
    return {facts: base ? spellFacts(base) : [],
      html: full?.entries?.length ? formatEntries(full.entries) + formatEntries(full.entriesHigherLevel ?? []) : ""};
  },
  about: item => item.unidentified ? "" : item.description ?? wondrousCatalog[item.wondrous]?.description ?? battle.reference?.items?.[ruleKey(item.name)] ?? "",
  feat: name => battle.reference?.feats?.[ruleKey(name)],
  fullSheet: id => document.dispatchEvent(new CustomEvent("wayfarer:inspect", {detail: currentRoomSheet(id)})),
  // Their own picture if they have one, else the figure that stands for them on the board.
  avatar(actor, letters) {
    const own = !actor.wildShape && partyTokenImage(actor);
    return own ? tokenPortrait(letters, own, table?.id)
      : `<span data-token-initial>${escape(letters)}</span><canvas data-creature-portrait="${escape(actor.id)}" hidden></canvas>`;
  },
  paint(host) {
    paintCharacterPortraits(host);
    paintTokenPreviews(boardPortraits, host);
  },
}, {open: new URLSearchParams(globalThis.location?.search ?? "").get("screen") === "sheet"});

// A DM's 5etools archive says what spells, feats and items do; the room carries the party's, so players can read them.
const tableTextTried = new Set();
let sharingTableText = false;
async function shareTableText() {
  if (sharingTableText || !table || !amDm() || !hasArchive()) return;
  const connection = table, party = battle.actors.filter(isPlayerCharacter);
  const missing = (kind, names) => [...new Set(names)].filter(name => name && !battle.reference?.[kind]?.[name] && !tableTextTried.has(connection.id + kind + name));
  const spells = missing("spells", party.flatMap(actor => (actor.spells ?? []).map(spell => spell.reference)));
  const feats = missing("feats", party.flatMap(actor => (actor.feats ?? []).map(ruleKey)));
  const items = missing("items", party.flatMap(actor => (actor.items ?? [])
    .filter(item => !item.unidentified && !item.description && !wondrousCatalog[item.wondrous]).map(item => ruleKey(item.name))));
  if (!spells.length && !feats.length && !items.length) return;
  sharingTableText = true;
  const found = [];
  try {
    for (const [kind, names] of [["spells", spells], ["feats", feats], ["items", items]])
      for (const name of names) tableTextTried.add(connection.id + kind + name);
    for (const reference of spells) {
      const base = spellByKey(reference), full = base && await fullSpell(base).catch(() => null);
      if (full?.entries?.length) found.push(["spells", reference, {entries: full.entries, ...(full.entriesHigherLevel && {entriesHigherLevel: full.entriesHigherLevel})}]);
    }
    const books = async (...files) => (await Promise.all(files.map(([file, list]) => readArchive(file).then(data => data?.[list] ?? []).catch(() => [])))).flat();
    for (const [kind, names, files] of [["feats", feats, [["feats.json", "feat"]]], ["items", items, [["items.json", "item"], ["items-base.json", "baseitem"]]]]) {
      if (!names.length) continue;
      const entries = await books(...files);
      for (const name of names) {
        const entry = entries.find(entry => entry.entries?.length && ruleKey(entry.name) === name);
        if (entry) found.push([kind, name, entry.entries]);
      }
    }
    if (table === connection && found.length) await tableAct(state => {
      const reference = (state.reference ??= {});
      // A room has only so much space, and the monsters come first.
      for (const [kind, name, text] of found) if (JSON.stringify(reference).length < 160000) (reference[kind] ??= {})[name] = text;
    });
  } finally { sharingTableText = false; }
}

/** The players' own sheets, in a room with a DM. */
function syncPlayerSheet() {
  if (!context?.game || !battle || !map || !table || spectating || !dmRun(battle)) return playerSheet.sync(null);
  const heroes = battle.actors.filter(actor => isPlayerCharacter(actor) && !actor.removedByHost).map(actor => {
    const local = !battle.sheets?.[actor.id] && importedCharacter(actor);
    return {actor, sheet: battle.sheets?.[actor.id] ?? (local ? sharedSheet(local) : null), ac: armorClass(actor, battle)};
  });
  playerSheet.sync({battle, map, heroes, mine: controller, dm: amDm()});
  void shareTableText();
}

let followed = "", tableRoom = "", enlarged = null, waiting = 0;
const later = () => { waiting ||= setTimeout(() => { waiting = 0; syncTable(); }, 500); };
/** The players' screen opens close enough to read from across the table; it can still be zoomed by hand. */
function enlargePlayersView() {
  if (enlarged === camera) return;
  const surface = root()?.querySelector("#play-grid"), bounds = surface?.getBoundingClientRect();
  if (!bounds?.width || camera.waiting?.()) return void later();
  enlarged = camera;
  const across = () => boardProjection(surface, map).scaleX * (map.cellWidth ?? map.size);
  for (let step = 0; step < 12 && across() < 44; step++) camera.control("in");
  followed = "";
}
/** Brings the sheet, the panel, the names and the players' camera up to date with the board. */
function syncTable() {
  syncPlayerSheet();
  const playing = Boolean(context?.game && battle && map);
  const on = playing && tableOn(battle), dm = playing && dmRun(battle) && amDm() && !spectating, watching = playing && onlooker();
  if (tableRoom && !on) { tableRoom = ""; dmTool = dmMoving = ""; }
  if (!on && !dm && !watching) {
    document.body.classList.remove("tm-players");
    followed = aimedAt = "";
    return tableScreen.sync(null);
  }
  const role = spectating ? "screen" : amDm() ? "dm" : "player";
  // At the table the DM's click moves a creature, as a hand moves a miniature.
  if (role === "dm" && on && tableRoom !== (table?.id ?? "local")) { tableRoom = table?.id ?? "local"; dmTool = "move"; }
  const sight = role !== "dm" && playersScreen() ? screenFog() : null;
  const turn = battle.round ? currentActor(battle) : null;
  // In a fight the selection follows whoever's turn it is; a creature picked out stays until that turn passes.
  const picked = battle.round && dmPicked?.turn === turnMark() ? dmPicked.id : selectedId;
  tableScreen.sync({battle, map, role, table: on, selectedId: role !== "dm" ? "" : on ? selectedId : picked, dmTool: role === "dm" ? dmTool : "",
    moving: role === "dm" ? dmMoving : "", going: role === "dm" && dmMoving ? dmGoing : [], visible: role === "dm" ? null : visibleTokens(), shared: Boolean(table),
    fogged: Boolean(sight),
    dark: Boolean(sight) && !sight.visible.size && !sight.memory.bytes.some(Boolean),
    mine: battle.actors.filter(actor => actor.side === "party" && battle.controllers?.[actor.id] === controller).map(actor => actor.id),
    pick: dmPick, side: dmSide, unseen: dmUnseen,
    game: role === "dm" && !on ? {
      turn: turn && canControl(turn) && !battle.controllers?.[turn.id] ? turn.name : "",
      abilities: turn && turn.side !== "party" && !battle.movement && !battle.classReaction ? dmAbilities(battle, map, turn).map(({id, name}) => ({id, name})) : [],
      fighting: Boolean(battle.round), canStart: canRollInitiative(), paced: pacedRolls(), typing: manualDice,
      busy: Boolean(table?.writing || battle.movement || battle.classReaction),
    } : null});
  if (role !== "dm") aimPlayersView(role);
  if (role === "player" && on) aimAtOwnHero();
  if (role === "dm" && on) aimAtTheParty();
}

let partyShown = "";
/** At the table the DM's board opens close on the party, once for each map, not on the whole dungeon at a speck. */
function aimAtTheParty() {
  const stamp = (table?.id ?? "local") + ":" + map.key;
  if (stamp === partyShown) return;
  const party = battle.actors.filter(actor => actor.side === "party" && Number.isInteger(actor.x) && (actor.sceneKey ?? map.key) === map.key);
  if (!party.length) return;
  const surface = root()?.querySelector("#play-grid");
  if (!surface?.clientWidth || !camera || camera.waiting?.()) return void later();
  if (!surface.pixelView) return;
  partyShown = stamp;
  const middle = key => party.reduce((sum, actor) => sum + actor[key] + .5, 0) / party.length;
  surface.pixelView.set({x: middle("x"), y: middle("y"), across: Math.max(16, Math.min(30, surface.clientWidth / 40))});
}

let turnShown = "", heroShown = "";
/**
 * A player's board opens on their own hero, close enough to tap a square, and goes back to them when their turn
 * comes round. The rest of the time it stays wherever they have dragged it.
 */
function aimAtOwnHero() {
  const own = battle.actors.filter(actor => actor.side === "party" && battle.controllers?.[actor.id] === controller &&
    Number.isInteger(actor.x) && (actor.sceneKey ?? map.key) === map.key);
  const up = battle.tracker?.round ? currentEntry(battle)?.id : null, turn = own.find(actor => actor.id === up), actor = turn ?? own[0];
  if (!turn) turnShown = "";
  if (!actor) return;
  const home = (table?.id ?? "local") + ":" + map.key, stamp = turn ? home + ":" + battle.tracker.round + ":" + up : "";
  if (turn ? stamp === turnShown : home === heroShown) return;
  const surface = root()?.querySelector("#play-grid"), width = surface?.clientWidth;
  if (!width || !camera || camera.waiting?.()) return void later();
  if (!surface.pixelView) return;
  heroShown = home;
  turnShown = stamp;
  // Wide enough for a whole move either way on a big screen; on a phone, big enough squares for a thumb.
  surface.pixelView.set({x: actor.x + .5, y: actor.y + .5, across: Math.max(9, Math.min(18, width / 55))});
}

let aimedAt = "", aimedCamera = null;
/** Points the shared screen, and anyone with no character, where the DM has aimed it or after whoever is up. */
function aimPlayersView(role) {
  const view = viewOf(battle), held = !view.follow && view.x !== undefined;
  // A player with a character of their own keeps their own camera; someone only looking on keeps theirs
  // until the DM takes it.
  if (role !== "screen" && (!held || !onlooker())) { aimedAt = ""; return; }
  // The board may still be drawing itself the first time round.
  if (!camera || camera.waiting?.()) return void later();
  const surface = root()?.querySelector("#play-grid");
  if (held) {
    const stamp = JSON.stringify([map.key, view, surface?.clientWidth, surface?.clientHeight]);
    if (stamp !== aimedAt || aimedCamera !== camera) {
      // A flat board has no camera to aim.
      if (!surface?.pixelView) return;
      surface.pixelView.set(view);
      aimedAt = stamp; aimedCamera = camera;
    }
    followed = "";
    return;
  }
  aimedAt = "";
  const turn = currentEntry(battle)?.id, party = battle.actors.filter(actor => actor.side === "party" && Number.isInteger(actor.x) &&
    (actor.sceneKey ?? map.key) === map.key);
  // With no hero on the map and nobody's turn to watch, a screen left where it started can show only rock.
  if (!party.length && !battle.actors.some(actor => actor.id === turn && visibleTokens()?.has(actor.id))) {
    const bounds = knownBounds(battle, map), now = surface?.pixelView?.get();
    const stamp = JSON.stringify(["known", map.key, bounds, surface?.clientWidth, surface?.clientHeight]);
    if (bounds && now && stamp !== followed) { surface.pixelView.set(framing(bounds, now.azimuth)); followed = stamp; }
    return;
  }
  enlargePlayersView();
  // The players' screen follows whoever is up, and otherwise the party as it walks.
  const stamp = JSON.stringify([turn, view.across, ...party.map(actor => [actor.id, actor.x, actor.y])]);
  if (stamp === followed) return;
  const before = followed ? JSON.parse(followed) : [null, undefined];
  followed = stamp;
  if (view.across !== before[1] && view.across) surface?.pixelView?.set({across: view.across});
  const actor = battle.actors.find(entry => entry.id === turn && visibleTokens()?.has(entry.id));
  if (actor && (turn !== before[0] || view.across !== before[1])) return void camera.control("token", cameraActorPoint(actor));
  const moved = party.find(member => !before.some(entry => entry?.[0] === member.id && entry[1] === member.x && entry[2] === member.y));
  if (moved) camera.reveal(cameraActorPoint(moved));
}
addEventListener("resize", () => { if (aimedAt) later(); });

/** Players are told when the DM is the one moving; the DM's own controls are in the panel at the side. */
function dmPanelHtml() {
  if (!context?.game || !dmRun(battle) || tableOn(battle) || amDm()) return "";
  const turn = battle.round ? currentActor(battle) : null;
  return turn && turn.side !== "party" ? renderDmNotice(visibleTokens()?.has(turn.id) ? turn.name : "a creature you can’t see") : "";
}

/** The maps a DM can walk everyone to, in book order. Only a shared room has anyone to move. */
function dmMapChoices() {
  if (!table || isDelve(map) || isYpHub(map) || battle.boutId || maps.length < 2) return [];
  return [...maps].sort((a, b) => a.title.localeCompare(b.title, undefined, {numeric:true}))
    .map(entry => ({key:entry.key, title:entry.title, current:entry.key === map.key}));
}

function goToMap(key) {
  const entry = maps.find(entry => entry.key === key);
  if (entry && amDm()) void changeRoomMap(entry);
}

function playPage() {
  if (context.hubEntry) return hubEntryPage();
  if(!context.newRoom)return roomList(rooms,{loading:roomsLoading,error:roomsError,deleting:deletingRoom})+joinPanel();
  if (roomDraft.adventure === "YPHub") roomDraft.adventure = "training";
  const isTraining=roomDraft.adventure==="training";
  const ready=map.module===roomDraft.adventure && (isBuiltinModule(roomDraft.adventure)||hasArchive());
  const adventures=context.adventures.filter(entry=>entry.maps?.some(item=>item.grid==="square"));
  const moduleOptions=[
    option("training","Wayfarer practice yard",isTraining),
    ...(savedDungeons().length || roomDraft.adventure===CUSTOM ? [option(CUSTOM,"Your own dungeons",roomDraft.adventure===CUSTOM)] : []),
    ...adventures.map(entry=>option(entry.id,entry.name,roomDraft.adventure===entry.id)),
  ];
  if(!isBuiltinModule(roomDraft.adventure)&&!adventures.some(entry=>entry.id===roomDraft.adventure))moduleOptions.push(option(roomDraft.adventure,roomDraft.adventure,true));
  const tools = [
    ["room", "Inspect room"],
    ["move", battle.round ? "Move token" : "Place token"],
    ["spawn", "Place spawn point"],
    ["difficult", "Difficult terrain"],
    ["clear", "Clear terrain"]
  ];
  return `<section id="room-setup" class="room-setup">
    <header class="play-header"><div><h1>New adventure room</h1><p>Start a campaign or practice table. Your party can also meet at a tavern.</p></div>
      <div class="play-header-actions"><a class="button outline small" href="#hub">Taverns</a><a class="text-link" href="#play">Back to rooms</a></div></header>
    ${roomCreationForm(moduleOptions,ready)}
    ${ready?`<details class="room-advanced"><summary>Advanced encounter setup</summary>
    <div class="room-advanced-body">
    <div class="play-action-row">
      ${actionButton(pending || sceneJobs.has(battle) ? "Preparing…" : "Preview encounter", "enter-game", { disabled: pending || sceneJobs.has(battle) })}
    </div>
    <label class="room-prepared"><input id="new-room-prepared" type="checkbox" ${roomDraft.prepared ? 'checked' : ''}> Use the prepared encounter, including its current party and progress</label>
    ${hasArchive()?archivePanel():""}
    <div class="play-layout">
      <div class="play-main">
        <section class="play-panel play-board-panel">
          <div class="play-heading board-title"><h2>${escape(map.title)}</h2>
            ${!isBuiltinModule(roomDraft.adventure) ? actionButton(art ? "Change map image" : "Choose map image", "art") : ""}
          </div>
          <input type="file" id="play-art" accept="image/png,image/jpeg,image/webp" hidden>
          ${mapViewport(map)}
          <div class="board-toolbar">
            ${field("Grid tool", "grid-tool", tools.map(([id, label]) => option(id, label, tool === id)))}
            ${mapControls(Boolean(cameraToken()))}
            ${mapHint()}
            <div class="board-key"><span><i></i> Party</span><span><i></i> Hostile</span><span><i></i> Difficult terrain</span><span><i class="map-marker-key"></i> Discovery</span><span><i class="map-spawn-key"></i> Spawn</span></div>
          </div>
          ${tool === "spawn" ? spawnToolPanel() : ""}
          ${!isBuiltinModule(roomDraft.adventure) ? `<p id="map-art-note" class="play-hint" role="status">${escape(artworkNote)}</p>` : ""}
          ${gridSettings()}
          <p class="play-status" role="status">${escape(status)}</p>
        </section>
      </div>
      <div class="play-rail">${tokenPanel()}${roomPanel()}</div>
    </div>
    </div></details>`:""}</section>`;
}

function openTavernTalk(place) {
  const actor = selectedActor();
  if (!canControl(actor) || !tavernContact(battle,map,actor,place)) return false;
  if (tavernTalk?.place === place && tavernTalk.actorId === actor.id && tavernTalk.roomId === table?.id &&
      tavernTalk.mapKey === map.key) return true;
  const contact = tavernContact(battle,map,actor,place);
  tavernTalk = {place,actorId:actor.id,mapKey:map.key,roomId:table?.id,tab:"blackjack",bet:"red",stake:1};
  if (contact?.name) log(battle, actor.name + " talks with " + contact.name + ".");
  redraw();
  return true;
}

/** What talking to this creature would start, or null when it has nothing to say. */
function conversationWith(npc) {
  if (!npc || battle.round) return null;
  if (isYpHub(map) && (npc.hubId === "durnan" || npc.hubPatron)) {
    return {name: npc.name,
      inReach: actor => hasTavernConversation(npc.hubId) ? Boolean(tavernContact(battle,map,actor,npc.hubId))
        : distanceFt(actor,npc) <= 10 && lineClear(battle,actor,npc,map,{vision:true}),
      start: () => npc.hubId === "durnan" ? greetDurnan()
        : hasTavernConversation(npc.hubId) ? openTavernTalk(npc.hubId) : pressPlay("hub-action","talk-patron:"+npc.hubId)};
  }
  const prompt = storyPrompts(battle,map,adventureViewerParty()).find(entry => entry.actor?.id === npc.id);
  if (!prompt) return null;
  if (prompt.action === "rescue-sildar") {
    return {name: npc.name, inReach: actor => canRescue(battle,map,actor), start: () => pressPlay("rescue-sildar",prompt.action)};
  }
  const graph = prompt.action.slice("parley:".length);
  return {name: npc.name, inReach: actor => nearbyParleys(battle,map,actor).includes(graph),
    start: () => pressPlay("hub-action",prompt.action)};
}

function talkableAt(x, y) {
  const npc = !battle.round && tokenAt(x,y,pickedAt(x,y),true);
  const talk = npc && conversationWith(npc);
  const visible = talk && visibleTokens();
  return talk && (!visible || visible.has(npc.id)) ? talk : null;
}

/** Through a character's eyes a click does things and never just walks: the feet are on the keys. */
const clicksAct = () => Boolean(context?.game && tool === 'move' && ['move', 'interact'].includes(category) && !bodyPlacement && !dmTool &&
  !wallEditor.active && hotbarSelection !== 'common:move' && matchMedia('(pointer: fine)').matches && root()?.querySelector('.board-frame.eyes'));

/** What a click through the eyes is for. True when it is seen to here; false leaves it to the board. */
function eyesClick(x, y) {
  if (!clicksAct()) return false;
  const actor = selectedActor();
  if (!actor || !canControl(actor) || !occupies(actor) || !actorIsUp(actor)) return false;
  const token = tokenAt(x, y, pickedAt(x, y), true);
  if (token && token.id !== actor.id) {
    // Strangers are talked to, fought or aimed at as ever. A companion is someone to deal with, not to walk to.
    if (token.side !== 'party' || battle.round) return false;
    void talkTo({ name: token.name, inReach: who => distanceFt(who, token) <= TRADE_REACH_FT, start: () => pressPlay('hotbar-select', 'common:interact') });
    return true;
  }
  if (token) return false;
  if (castClick(x, y) || !boatOf(battle, actor) && boatClick(x, y) || valeThingClick(x, y)) return true;
  if (chestClick(x, y) || smashClick(x, y) || kindleClick(x, y)) return false;
  const lying = visibleMarkers().some(marker => marker.type === 'treasure' && !marker.looted && marker.x === x && marker.y === y) ||
    battle.actors.some(body => (body.dead || body.hp === 0) && !body.carriedBy && !body.draggedBy && body.x != null &&
      body.id !== actor.id && !occupies(body) && containsCell(body, x, y));
  if (lying) { resetActionSelection(); category = 'interact'; return false; }
  // A door or a place is meant by its own square or the ones round it.
  const near = square => square && Math.max(Math.abs(square.x - x), Math.abs(square.y - y)) <= 1;
  if (!battle.round) {
    const mark = talkMarks.find(mark => !mark.actor && near(mark.square));
    if (mark) { pickTalkMark(mark); return true; }
    const place = hubPlaces(battle, map).find(place => near(place.square) && !place.actions.includes('sit:' + actor.hubSitting));
    if (place) {
      const offered = who => hubActions(battle, map, who, { hubSessionId: table?.id, parties: hubPartyIds() }).find(entry => place.actions.includes(entry.id));
      void talkTo({ name: place.name, inReach: who => Boolean(offered(who)), start: () => pressPlay('hub-action', offered(selectedActor()).id) });
      return true;
    }
  }
  playHint('eyes-click', 'First person', 'Walk with W A S D. A click talks, opens and uses things.');
  return true;
}

/** Walk over if needed, the same way a map click would, then start talking. */
async function talkTo(talk) {
  let actor = selectedActor();
  if (!canControl(actor) || !occupies(actor)) { status = "Select your character first."; redraw(); return; }
  if (!talk.inReach(actor)) {
    const spot = approachSpot(battle,actor,map,talk.inReach);
    if (!spot) { status = "There’s no way to reach " + talk.name + " from here."; redraw(); return; }
    const floor = map.key, connection = table, id = actor.id;
    resetActionSelection();
    category = "move";
    await interactCell(spot.x,spot.y,regionAt(map,...cellCenter(map,spot)) ?? null);
    actor = selectedActor();
    // A trap, an ambush or a closed door can cut the walk short.
    if (map.key !== floor || table !== connection || actor?.id !== id || !talk.inReach(actor)) return;
  }
  await talk.start();
}

/** Durnan says whatever the story is waiting on, then stays for questions. */
function greetDurnan() {
  const actor = selectedActor(), floor = map.key, connection = table;
  if (!canControl(actor) || !tavernContact(battle,map,actor,"durnan")) return;
  const quest = hubPartyQuest(battle,actorPartyId(actor));
  const step = !quest.metDurnan ? "talk-durnan" : quest.quest === "resolved" && !quest.homecoming ? "homecoming" : null;
  if (!step) { openTavernTalk("durnan"); return; }
  let said;
  return interact(() => {
    const result = runHubAction(step,battle,map,actor);
    said = result.speech?.lines.join(" ") ?? result.status;
    // The conversation shows these words, so don't repeat them in a story card.
    storyToasts.remember(battle,adventureViewerParty());
  },{cosmetic:true,remaining:0}).then(saved => {
    if (!saved || map.key !== floor || table !== connection || selectedActor()?.id !== actor.id) return;
    if (openTavernTalk("durnan")) { tavernTalk.said = said; redraw(); }
  });
}

function roomStoryPanel() {
  return storyPanel(battle,map,isYpHub(map) ? tavernJournal(battle,selectedActor()) : null,adventureViewerParty());
}

/** Track first-seen cards so only new deals and the dealer hole-card reveal animate. */
function trackBlackjackCards(talk, hand) {
  if (!talk) return null;
  if (!hand) {
    talk.blackjackId = null;
    talk.blackjackCards = null;
    talk.blackjackActive = false;
    talk.cardAnimation = null;
    return null;
  }
  if (talk.blackjackId !== hand.id) {
    talk.blackjackId = hand.id;
    talk.blackjackCards = new Set();
    talk.blackjackActive = blackjackActive(hand);
  }
  const seen = talk.blackjackCards ??= new Set();
  const dealt = [];
  const note = card => { if (!seen.has(card)) { seen.add(card); dealt.push(card); } };
  for (const card of hand.dealer ?? []) note(card);
  for (const entry of blackjackHands(hand)) for (const card of entry.cards ?? []) note(card);
  const active = blackjackActive(hand);
  const revealDealer = Boolean(talk.blackjackActive && !active && (hand.dealer?.length ?? 0) > 1);
  talk.blackjackActive = active;
  if (dealt.length || revealDealer) {
    talk.cardAnimation = {dealt,revealDealer};
    talk.cardFlash = !hand.outcome ? CARD_FLASH.plain : hand.outcome === "blackjack" ? CARD_FLASH.blackjack :
      {win: CARD_FLASH.win, push: CARD_FLASH.draw}[hand.outcome] ?? CARD_FLASH.lose;
    // One flick of the cards for each card laid down, in step with the deal animation.
    if (talk.cardSounds) {
      talk.cardSounds = false;
      const flicks = dealt.length + (revealDealer ? 1 : 0);
      for (let index = 0; index < flicks; index++) setTimeout(() => void playSound("card",{rate:.94+Math.random()*.14,volume:.8}),index*110);
    }
  }
  return talk.cardAnimation ?? null;
}

function delveBoardScope() {
  const state=table?.state;
  return state ? {actors:[
    ...battle.actors,
    ...state.battle.actors.filter(actor=>!battle.actors.some(local=>local.id===actor.id)),
  ],focus:state.currentMap?.key,shared:true,players:table.players,online:onlinePlayerIds(table.players),
    voting:delvePresentPlayers(table.players)} : undefined;
}

const GIVE_UP_DELVE = "Give up this delve and return to Driftwood? Gold and items found on this delve are lost. XP and current HP are kept.";
/** The ready check for a delve, put in front of every player in the party whoever started it. */
let delveSnoozed = "";
function delveExitView() {
  if (!isDelve(map)) return null;
  const receipt=delveReceipt(delveResult(battle));
  if (receipt) return {label:"Return to Driftwood",notice:receipt.title,ended:true};
  const canVote=actor=>isPlayerCharacter(actor) && actorIsUp(actor) &&
    (!table || battle.controllers?.[actor.id]===controller);
  const selected=selectedActor();
  const actor=canVote(selected) ? selected : battle.actors.find(canVote);
  if (!actor) return null;
  const online=table ? delvePresentPlayers(table.players) : undefined;
  const {status,votes,holder,waiting}=extractionStatus(battle,map,actor,online);
  const deeper=canDelveDeeper(battle,map) ? descentStatus(battle,map,actor,online) : null;
  const paid=delvePaid(status);
  return {actor,label:paid ? "Extract to Driftwood" : "Give up delve",status,voted:votes.includes(holder),
    notice:votes.length ? (status==="spoils" ? "Leave with the spoils? The boss below stays unbeaten." :
      paid ? "Extract to Driftwood?" : "Give up the delve? Its gold and items will be lost.") : "",
    waiting:[...waiting.values()].join(", "),
    deeper:deeper && {rest:STAIRS_REST,waiting:[...deeper.waiting.values()].join(", "),voted:deeper.votes.includes(deeper.holder),called:deeper.votes.length>0}};
}

function leaveDelve(cancel) {
  const view=delveExitView(), connection=table, sceneKey=map.key;
  if (!view || cancel && (!view.notice || view.ended)) return;
  if (!cancel && !view.notice && view.status==="withdrawn" &&
      !confirm(GIVE_UP_DELVE)) return;
  const canRetry=()=>{
    if (table!==connection || map.key!==sceneKey) return false;
    const current=delveExitView();
    if (!current) return false;
    return cancel ? Boolean(current.notice && current.status===view.status) : current.ended || current.status===view.status;
  };
  void interact(async () => {
    pendingHubReturn=false;
    if (!canRetry()) throw new Error("The delve has changed. Review the return option and try again.");
    if (cancel) {
      delete battle.story.delveRun.extraction;
      status="The party keeps delving.";
      return;
    }
    const current=delveExitView();
    const result=current.ended ? {travelExpedition:delveHome(map)} : runHubAction("delve-withdraw",battle,map,current.actor,{
      online:table ? delvePresentPlayers(table.players) : undefined,
    });
    if (result.status) status=result.status;
    if (!result.travelExpedition) return;
    if (table) pendingHubReturn=true;
    else await completeExpeditionTravel(result);
  },{cosmetic:true,retryMove:canRetry});
}

/** One hero's pick on the stairs at a time, the selected one first. */
function delveBoonCard() {
  if(!isDelve(map)||delveResult(battle))return null;
  const waiting=battle.actors.filter(actor=>isPlayerCharacter(actor)&&ownsForTravel(actor)&&boonPending(battle,map,actor));
  const actor=waiting.find(entry=>entry.id===selectedActor()?.id)??waiting[0];
  return actor?{actorId:actor.id,name:actor.name,offers:boonOffers(map,actor),left:waiting.length-1}:null;
}

// The reckoning after a delve. It opens once by itself; the delve board brings it back.
const SUMMARY_SEEN="wayfarer-delve-seen-v1";
const summaryDismissed=new Set(),summaryTaken=new Map();
let summaryAsked=false,summaryShowing="",summaryError="";
function summarySeen() {
  try { return new Set(JSON.parse(localStorage.getItem(SUMMARY_SEEN))??[]); } catch { return new Set(); }
}
function closeSummary(key) {
  summaryDismissed.add(key);
  summaryAsked=false;summaryShowing="";summaryError="";summaryTaken.clear();
  try { localStorage.setItem(SUMMARY_SEEN,JSON.stringify([...summarySeen().add(key)].slice(-30))); }
  catch { /* storage unavailable */ }
}
function delveSummaryModel() {
  if(!context?.game||!battle||!map||battle.round)return null;
  const options={mine:ownsForTravel,canLevel:actor=>Boolean(levelOfferFor(actor)),
    taken:actorId=>summaryTaken.get(actorId),error:summaryError};
  if(isDelve(map)) {
    const result=delveResult(battle);
    if(!result||pendingHubReturn||summaryDismissed.has(result.id+":delve"))return null;
    return summaryModel(battle,result,{...options,where:"delve"});
  }
  if(!isYpHub(map))return null;
  const parties=new Set(battle.actors.filter(actor=>isPlayerCharacter(actor)&&!actor.removedByHost&&ownsForTravel(actor)).map(actorPartyId));
  for(const partyId of parties) {
    const result=battle.story?.delve?.[partyId]?.lastResult;
    // Results saved before there was a reckoning to show have no depth, and stay quiet.
    if(result?.depth==null)continue;
    const model=summaryModel(battle,result,{...options,where:"hub",partyId});
    const key=result.id+":hub",prize=model.heroes.some(hero=>hero.prize?.mine),seen=summarySeen();
    // It opens by itself only for someone who had a character down there; the board can show anyone.
    const own=model.heroes.some(hero=>hero.mine);
    if(summaryAsked||summaryShowing===key||own&&!summaryDismissed.has(key)&&(prize||!seen.has(key)&&!seen.has(result.id+":delve"))) {
      summaryShowing=key;
      return model;
    }
  }
  return null;
}
let summaryArt=null;
function paintSummaryFace(canvas,actorId) {
  const art=(summaryArt??=collectArtwork()).get(actorId);
  if(!art)return false;
  if(canvas.dataset.artPath!==art.path) {
    canvas.width=96;canvas.height=96;
    drawMonsterArtwork(canvas.getContext("2d"),art,48,48,96);
    canvas.dataset.artPath=art.path;
  }
  return true;
}
function syncDelveSummary() {
  summaryArt=null;
  const model=delveSummaryModel();
  syncSummary(model,{
    face:paintSummaryFace,
    close:()=>{closeSummary(model.id+":"+model.where);redraw({soft:true});},
    home:()=>{closeSummary(model.id+":delve");redraw({soft:true});leaveDelve(false);},
    level:actorId=>{
      const actor=battle.actors.find(entry=>entry.id===actorId),record=actor&&importedCharacter(actor);
      if(record&&levelOfferFor(actor))document.dispatchEvent(new CustomEvent("wayfarer:request-level-up",{detail:{characterId:record.id}}));
    },
    prize:(actorId,place,index)=>void claimPrize(actorId,place,index),
  },Boolean(table?.writing));
}
async function claimPrize(actorId,place,index) {
  const connection=table,sceneKey=map.key;
  const hero=()=>battle.actors.find(entry=>entry.id===actorId);
  const waiting=()=>table===connection && map.key===sceneKey && hero() && ownsForTravel(hero()) &&
    pendingPrizes(battle,actorPartyId(hero()),actorId).some(entry=>entry.place===place);
  if(!waiting())return;
  summaryError="";
  let took="";
  const saved=await interact(()=>{
    if(!waiting())throw Error("That prize has already been taken.");
    const actor=hero(),prize=choosePrize(battle,actorPartyId(actor),actorId,place,index);
    took=prize.item.name+(prize.held?" · in hand":prize.worn?" · attuned and worn":" · in the pack");
    log(battle,actor.name+" takes "+prize.item.name+" from the hoard.");
    status=battle.log.at(-1);
  },{retryMove:waiting});
  if(saved)summaryTaken.set(actorId,took);
  else summaryError=status||"The prize could not be saved. Try again.";
  if(table===connection)redraw({soft:true});
}

function delveCallCard() {
  // The delve board already shows who is ready: at it, the same question in a card would only cover it.
  if (!isYpHub(map) || tavernTalk?.place === "delve-board" && tavernTalkModel(selectedActor())) return null;
  const chosen = selectedActor();
  const actor = chosen && ownsForTravel(chosen) ? chosen : battle.actors.find(other => other.side === "party" && ownsForTravel(other));
  const call = actor && delveCall(battle, actor, delveBoardScope());
  return call && call.key !== delveSnoozed ? call : null;
}

function tavernTalkModel(actor) {
  if (!tavernTalk || !canControl(actor) || actor?.id !== tavernTalk.actorId ||
      map.key !== tavernTalk.mapKey || table?.id !== tavernTalk.roomId) {
    tavernTalk = null;
    return null;
  }
  const conversation = tavernConversation(battle,map,actor,tavernTalk.place,tavernTalk.place==="delve-board"?delveBoardScope():undefined,tavernTalk.remembering);
  if (!conversation) {
    tavernTalk = null;
    return null;
  }
  if (!conversation.casino) {
    const choices=conversation.choices.filter(choice=>!accountState().user||!choice.id.startsWith('buy-'));
    if(tavernTalk.place==='obaya') {
      for(const item of actor.items??[])if(item.unidentified&&(item.quantity??1)>0){
        choices.push({id:'identify:'+inventoryKey(item),label:'Identify '+itemIdentity(item)});
      }
    }
    return {...conversation,text:conversation.remembering ? conversation.text : tavernTalk.said ?? conversation.text,choices,reply:tavernTalk.reply};
  }
  const state = tavernGameState(battle,actor);
  const elapsed = tavernTalk.spin?.id === state.roulette?.id && tavernTalk.spin
    ? performance.now()-tavernTalk.spin.started : null;
  return {...conversation,reply:tavernTalk.reply,games:{
    tab:state.blackjack && !state.blackjack.outcome ? "blackjack" : tavernTalk.tab,
    stake:tavernTalk.stake,bet:tavernTalk.bet,state,elapsed,balance:tavernWallet(actor),pending:tavernTalk.pendingSpin,
    pendingAction:tavernTalk.pendingGame,
    animations:trackBlackjackCards(tavernTalk,state.blackjack),
  }};
}

function playTavernGame(play,id) {
  const talk = tavernTalk;
  const player = selectedActor();
  const model = tavernTalkModel(player)?.games;
  if (!model || model.pendingAction || (model.elapsed != null && model.elapsed < ROULETTE_DURATION) || table?.writing) return;
  if (play === "tavern-game-tab") talk.tab = id;
  if (play === "tavern-stake") { talk.stake = Number(id); void playSound("chip",{rate:.95+Math.random()*.1}); }
  if (play === "tavern-bet") { talk.bet = /^\d+$/.test(id) ? Number(id) : id; void playSound("chip",{rate:.9+Math.random()*.2}); }
  if (play !== "tavern-game") { redraw(); return; }
  const connection=table, floor=map.key, {stake,bet}=talk;
  const sameRoom=()=>context?.game && table===connection && map?.key===floor;
  const playerInRoom=()=>battle.actors.find(actor=>actor.id===player.id);
  const atTable=actor=>canControl(actor) && tavernContact(battle,map,actor,talk.place);
  const action=prepareTavernGame(battle,player,id,{stake,bet});
  const command=connection ? createActionCommand("tavern-game",player.id,{move:id,stake,bet}) : undefined;
  talk.reply = "";
  talk.pendingGame = true;
  const wheel = id === "spin";
  if (wheel) talk.pendingSpin = {balance:Math.max(0,model.balance-stake*10)};
  else talk.cardSounds = true;
  void playSound("chip");
  redraw({soft:true});
  let result, settlement;
  void interact(() => {
    const actor = playerInRoom();
    if (!sameRoom() || !atTable(actor)) throw new Error("Move closer to the table.");
    const finishSettlement=ownsRoomSheet(actor) ? stageRoomEconomy(actor,importedCharacter(actor)) : null;
    result = action.run(battle,actor);
    settlement=finishSettlement?.();
  },{cosmetic:true,command,retryMove:()=>{
    const actor=playerInRoom();
    return sameRoom() && atTable(actor) && action.matches(battle,actor);
  }}).then(saved => {
    if (saved && settlement) document.dispatchEvent(new CustomEvent("wayfarer:committed-character-economy",{
      detail:{characterId:player.id.slice("party:".length),...settlement},
    }));
    if (tavernTalk !== talk) return;
    talk.pendingGame = false;
    talk.pendingSpin = false;
    if (!saved) talk.reply = sameRoom() && !action.matches(battle,playerInRoom())
      ? "Your hand or purse changed. Review the table before playing again." : status;
    if (!saved) talk.cardSounds = false;
    if (wheel && saved) {
      const time = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ROULETTE_DURATION;
      if (time) {
        talk.spin = {id:result.id,started:performance.now()};
        void playSound("wheel");
        setTimeout(() => {
          if (tavernTalk === talk && talk.spin?.id === result.id) {
            if (result.payout) void playSound("coins");
            redraw();
          }
        },time+50);
      } else if (result.payout) void playSound("coins");
    } else if (saved && !wheel && result?.outcome && result.payout > (result.totalStake ?? result.stake)) void playSound("coins");
    redraw();
  });
}

let recoveryPolicySeat = null, recoveryPolicyTimer, recoveryPolicyGeneration = 0, freeResurrection = false;
function syncRecoveryPolicy(seat) {
  if (seat === recoveryPolicySeat) return;
  recoveryPolicySeat=seat;
  const generation=++recoveryPolicyGeneration;
  clearTimeout(recoveryPolicyTimer);
  freeResurrection=false;
  if (!seat) return;
  async function refresh() {
    if (!context?.game || recoveryPolicyGeneration !== generation) return;
    const enabled=await readGameSettings().then(result=>result.freeResurrection,()=>false);
    if (!context?.game || recoveryPolicyGeneration !== generation) return;
    if (freeResurrection !== enabled) {
      freeResurrection=enabled;
      redraw();
    }
    recoveryPolicyTimer=setTimeout(refresh,5000);
  }
  void refresh();
}

/** Step the bottom-left status text around the party rail only when the rail reaches it. */
function syncPartyRailClearance() {
  const element = root();
  const meta = element?.querySelector(".game-board-meta");
  const strip = element?.querySelector(".game-party");
  if (!meta || !strip) return;
  const stripBox = strip.getBoundingClientRect();
  const metaBox = meta.getBoundingClientRect();
  // Reserve the bottom band whenever the rail extends into it, even while the
  // preview line is empty, so a hover hint never lands under a portrait.
  // Measured from the fixed bottom edge, so a message appearing cannot slide the Emote button sideways.
  meta.classList.toggle("game-meta-clear-party", stripBox.height > 0 && stripBox.bottom > metaBox.bottom - 130);
}
if (typeof window !== "undefined") {
  window.addEventListener("resize", () => syncPartyRailClearance(), { passive: true });
}

function redraw({ soft = false } = {}) {
  if(battle&&map)syncLightFlicker(battle,map);
  boardEffects.sync(context?.game?String(table?.id??'local')+':'+map.key:null,battle?.combatId);
  chestReveals.sync(context?.game?String(table?.id??'local')+':'+map.key:null,battle?.markers);
  if (softRedrawFrame) {
    cancelAnimationFrame(softRedrawFrame);
    softRedrawFrame = 0;
  }
  if (boardPaintFrame) {
    cancelAnimationFrame(boardPaintFrame);
    boardPaintFrame = 0;
  }
  const element = root();
  if (!element || !context) return;
  if (context.game && battle && map && isDelve(map)) tellScenes();
  if (context.game && document.querySelector('.game-sheet-dialog[open]')) {
    document.dispatchEvent(new Event('wayfarer:room-sheet-state'));
  }
  if (context.game && table?.queuedEndTurn && !table.writing) {
    const {submit} = table.queuedEndTurn;
    delete table.queuedEndTurn;
    queueMicrotask(submit);
  }
  moveCache.clear();
  aimCache.clear();
  if (cursor?.movement) cursor.previewBattle=null;
  closeDistantInteraction();
  const active = document.activeElement?.id;
  const savedChoicePickers = rememberChoicePickers(element);
  if (context.game && table?.state) document.title = (table.state.room?.name || map.title) + ' · Wayfarer';
  if (context.sessionRoute && !table?.state) {
    setSoundtrack(null);
    // Dark full-bleed wait — a light paper card flashbangs when the room loads quickly.
    if (table?.needsUsername && !table.joining) {
      dropArrival();
      element.innerHTML = `<section class="session-entry session-entry-dark"><h1>Join the room</h1>
        <form id="session-username-form" class="session-inline">
          ${input("Username", "session-username", table.usernameDraft ?? rememberedUsername(), "text", 'required maxlength="24" autocomplete="nickname"')}
          <button class="button primary small" type="submit" ${table.joining ? "disabled" : ""}>${table.joining ? "Joining…" : "Join room"}</button><a href="#profile" data-account-return="${escape(location.hash)}">Sign in with Google instead</a>
        </form><p role="status">${escape(tableMessage)}</p>
        <a href="#play" class="button outline small">Back to rooms</a></section>`;
      if (active === "session-username") element.querySelector("#session-username")?.focus({ preventScroll: true });
    } else if (table?.error) {
      dropArrival();
      element.innerHTML = `<div class="session-connecting" role="alert">
        <p>${escape(tableMessage || "Could not reach the room.")}</p>
        ${actionButton("Try again", "retry-session")}
        <a href="#play" class="button outline small">Back to rooms</a>
      </div>`;
    } else {
      // The door covers the whole wait, from here until the board is drawn; the page under it stays dark.
      warmPixelBoard();
      showArrival("Joining the table", tableMessage || "Entering the room…");
      if (!element.querySelector(".session-connecting")) element.innerHTML = '<div class="session-connecting"></div>';
    }
    return;
  }
  const canPatch = Boolean(soft && context.game && camera && element.querySelector(".game-screen")
    && !screenNeedsFullRedraw && renderedMapKey === map.key && renderedTableId === (table?.id ?? ""));
  let softRender = canPatch;
  perfCount(softRender ? "softRedraw" : "redraw");
  const endRedraw = perfBegin(softRender ? "softRedraw" : "redraw");
  let cameraState = camera?.state();
  const canUseDungeonView = Boolean(context.game && hasDungeonView(map));
  const useDungeonView = canUseDungeonView && dungeonView;
  if (cameraState?.iso && canUseDungeonView && !useDungeonView) {
    cameraState = {zoom:cameraState.flatZoom, center:cameraState.center};
  }
  if (!context.game) focusedGameMap = null;
  if (!softRender) camera?.destroy();
  const advancedOpen = element.querySelector(".room-advanced")?.open;
  const archiveOpen = element.querySelector(".play-archive")?.open;
  const gridOpen = element.querySelector("#grid-settings")?.open;
  const previousHotbar = element.querySelector('.game-hotbar');
  const previousActions = previousHotbar?.querySelector('.hotbar-grid');
  const hotbarScroll = previousActions && { view: previousHotbar.dataset.hotbarView, left: previousActions.scrollLeft, top: previousActions.scrollTop, tabs: previousHotbar.querySelector('.hotbar-tabs').scrollLeft };
  const logScope = table?.id ?? map.key;
  if (eventLogScope !== logScope) { eventLogScroll.clear(); eventLogScope = logScope; }
  else rememberEventLogScroll();
  (table?.chat ?? localChat)?.rememberScroll();
  // A conversation is rebuilt on every choice: keep its place, and whatever was folded open.
  const oldTalk = element.querySelector('.tavern-conversation');
  const talkPlace = oldTalk && { who: oldTalk.querySelector('h2')?.textContent, top: oldTalk.scrollTop,
    open: [...oldTalk.querySelectorAll('details')].map(details => details.open) };
  // Action and chat polls re-render the whole screen; keep open flyouts where they were.
  const previousFlyouts = [...element.querySelectorAll('.game-flyout')].map(flyout => ({
    key: flyout.className, top: flyout.scrollTop, left: flyout.scrollLeft,
  }));
  const previousPartyStrip = element.querySelector('.game-party');
  const partyStripScroll = previousPartyStrip ? { top: previousPartyStrip.scrollTop, left: previousPartyStrip.scrollLeft } : null;
  prepareHealth();
  ensureParties(battle);
  const myReady = context.game && battle.round
    ? battle.actors.filter((actor) => canControl(actor) && canTakeTurn(battle, actor) && actorIsUp(actor) && occupies(actor))
    : [];
  const selectedExplorer=battle.round && exploringMovement(battle,battle.actors.find(actor=>actor.id===selectedId));
  const yourTurn = myReady.length > 0 && !selectedExplorer;
  if (yourTurn) {
    const selected = battle.actors.find(actor=>actor.id===selectedId);
    if (!canControl(selected) || !canTakeTurn(battle,selected)) selectedId=myReady[0].id;
  }
  const listener=battle.actors.find(entry=>entry.id===selectedId&&canControl(entry)&&
    (entry.sceneKey??map.key)===map.key);
  setSoundtrack(context.game?sceneSoundtrack(map,battle,listener,{onWater:Boolean(angling.actorId||listener&&isWild(map)&&boatOf(battle,listener))}):null,table?.id??null);
  const hotbarActorNow = selectedActor();
  if (context.game && hotbarActor !== hotbarActorNow?.id) {
    hotbarActor = hotbarActorNow?.id ?? ''; hotbarTab = 'all'; hotbarFilter = ''; hotbarSearch = ''; hotbarSelection = ''; hotbarTools = false;
  }
  const barEntries = context.game ? hotbarEntries(hotbarActorNow) : [];
  if (hotbarTab === 'scroll' && !barEntries.some(entry=>entry.tab==='scroll')) { hotbarTab='all'; hotbarSearch=''; }
  const selectedEntry = barEntries.find(entry => entry.id === hotbarSelection);
  if (selectedEntry?.index != null) { combatChoice=String(selectedEntry.index);if(!selectedEntry.controlZone||!['spell-zone-choice','spell-zone'].includes(category))category=selectedEntry.data?.castUsage?.identify ? 'identify-scroll' : selectedEntry.mode; }
  if (selectedEntry?.mode === 'feature') { featureChoice = selectedEntry.actionId; category = 'feature'; }
  if (selectedEntry?.mode === 'dominate') category = 'dominate';
  if (hotbarSelection && !selectedEntry) { hotbarSelection = ''; category = 'move'; resetActionSelection(); }
  const myPartyId = viewerParty();
  const presentedParty = battle.actors.filter(actor=>actor.side==='party' && !actor.removedByHost).map(actor=>displayedActor(actor));
  const presentedPartyState = {...battle,actors:presentedParty};
  const partyWiped = Boolean(context.game && partyDefeated(presentedPartyState, myPartyId));
  if (!partyWiped && map.module === "training") defeatedDismissed = false;
  const availableFallen = context.game && map.module !== "training" && !battle.boutId ? fallenSeats(presentedPartyState,controller,Boolean(table)) : [];
  const fallen = availableFallen.find(actor=>actor.id===selectedId) ?? availableFallen[0];
  const seat = fallen ? (table?.id ?? map.key) + ":" + fallen.id : null;
  syncRecoveryPolicy(seat);
  if (lastFallenSeat !== seat && map.module !== "training") {
    lastFallenSeat = seat;
    defeatedDismissed = false;
  }
  let draftedReplacement;
  try {
    const draft = JSON.parse(sessionStorage.getItem("wayfarer-replacement-return"));
    if (draft?.route===location.hash && draft.fallen===fallen?.id) draftedReplacement = draft.character;
  } catch {}
  const recovery = fallen ? {
    fallen, draftedReplacement, choices: context.characters.filter(record=>!battle.actors.some(actor=>actor.id==="party:"+record.id)),
    wiped: !partyHasRecoveryTurn(presentedPartyState,actorPartyId(fallen)),
    dismissed: defeatedDismissed, freeResurrection,
  } : null;
  // Out in the vale there are no tavern staff: a whole party down waits for Perrin, on the card above.
  const stranded = context.game && map.module !== "training" && !battle.boutId && !battle.round && !recovery && !(isWild(map) && valeWiped(battle))
    ? presentedParty.find(actor => canControl(actor) &&
      (!table || battle.controllers?.[actor.id] === controller) && !actor.dead && actor.resolveDeath && actor.hp===0 &&
      !partyHasRecoveryTurn(presentedPartyState,actorPartyId(actor))) : null;
  const withdraw = context.game && map.module !== "training" && !battle.boutId && !isYpHub(map)
    ? [presentedParty.find(actor=>actor.id===selectedId),...presentedParty]
      .find(actor=>canWithdrawDefeatedParty(presentedPartyState,actor,controller,Boolean(table))) : null;
  const hudActor = selectedActor();
  const pvpLeave = Boolean(context.game && isPvpCombat(battle) && hudActor && canControl(hudActor) && battle.order.includes(hudActor.id) && !hudActor.dead);
  // Against monsters there is no truce: a character walks away once nothing can follow.
  const flee = context.game && battle.round && !isPvpCombat(battle) && hudActor && canControl(hudActor) &&
    battle.order.includes(hudActor.id) && !hudActor.dead ? {blocked: leaveRefusal(battle, map, hudActor)} : null;
  const compact = compactPlayUi();
  if (!compact) actionsSheetOpen = false;
  const showActionsSheet = !compact || actionsSheetOpen && !restOpen;
  const aiming = Boolean(hotbarTools || pendingSquare || (selectedEntry && selectedEntry.mode !== 'move') || ['investigate','use-feature','interact','jump','spell-zone','spell-zone-choice','zone-beam','sustain-spell','recall-familiar','familiar-help'].includes(category));
  const aimMessage = aiming ? aimBannerCopy(hotbarActorNow, selectedEntry || (pendingSquare ? { mode: 'move', name: 'Move' } : null)) : '';
  // Tavern hub: no table Tools (fog/walls/grid) — keep the Yawning Portal loop simple.
  if (isYpHub(map) && toolsOpen) toolsOpen = false;
  const showTools = !isYpHub(map);
  const authoredActions=canControl(hudActor) ? runAdventureHooks('actions',battle,map,{actor:hudActor}).flat() : [];
  const parleyViewParty=adventureViewerParty();
  const parleyOnline=table ? onlinePlayerIds(table.players) : null;
  const hasParley=Boolean(sceneParley(battle,map,parleyViewParty));
  const parleyActions=(hasParley || table && battle.controllers?.[hudActor?.id]!==controller ? [] : nearbyParleys(battle,map,hudActor)).map(id=>({
    id:'parley:'+id,label:'Speak with '+parleyGraphs[id].npc,
  }));
  // Out in the vale the marker over somebody is the way to speak to them; it needs no second prompt.
  const marked = action => isWild(map) && action.id.startsWith('talk-patron:') && !hasTavernConversation(action.id.slice(12));
  const nearbyStoryActions = canControl(hudActor)
    ? [...hubActions(battle,map,hudActor,{hubSessionId:table?.id,parties:hubPartyIds(),roster:table?.state?.battle.actors ?? battle.actors,online:parleyOnline}), ...authoredActions.filter(action=>action.id!=='rescue-sildar'), ...parleyActions, ...ambushActions(battle,map,hudActor)].filter(action => !marked(action))
    : [];
  const tavernConversation = tavernTalkModel(hudActor);
  // Walking off, or a fight breaking out, closes the counter.
  if (shopOpen && !(townShop ? atTownShop(hudActor) : tavernConversation)) shopOpen = false;
  // Leaving the Colosseum puts the challenge away too.
  if (restOpen || partyOpen || storyOpen || tableOpen || toolsOpen || shopOpen || tavernConversation || battle.boutId ||
      boutDraft && !atColosseum(hudActor)) boutDraft = null;
  if (restOpen || partyOpen || storyOpen || tableOpen || toolsOpen || shopOpen || tavernConversation) lockerOpen = null;
  const locker = lockerHolder(hudActor);
  const rescueNow = authoredActions.some(action=>action.id==='rescue-sildar');
  const hubActionSignatureNow = `${map.key}|rescue:${rescueNow ? 1 : 0}|${nearbyStoryActions.map(action => action.id).join("|")}`;
  if (hubActionsHiddenSignature && hubActionsHiddenSignature !== hubActionSignatureNow) hubActionsHiddenSignature = "";
  hubActionSignature = hubActionSignatureNow;
  const flyoutOpen = Boolean(partyOpen || storyOpen || restOpen || toolsOpen || tableOpen || shopOpen || locker || boutDraft);
  // Markers would sit on top of panels and dialogs, so they step aside for those.
  const marksOff = !context.game || flyoutOpen || tavernConversation || partyWiped || recovery || looking;
  talkMarks = marksOff ? [] :
    [...storyPrompts(battle, map, parleyViewParty), ...(battle.round || !parleyViewParty ? [] : tavernDoors(map))]
      // Out in the country a door is marked where it stands, not followed about.
      .map(mark => ({...mark, stays: isWild(map) && Boolean(mark.door), key: map.key + '|' + mark.action}));
  // Out in the vale a thing to hand only raises a quiet marker; a story marker over the same head comes first.
  for (const mark of marksOff ? [] : valeMarks())
    if (!talkMarks.some(other => other.actor && other.actor === mark.actor)) talkMarks.push({...mark, key: map.key + '|' + mark.action});
  const nearbyPromptCount = nearbyStoryActions.length + (rescueNow ? 1 : 0);
  nearbyActionCount = tavernConversation ? 0 : nearbyPromptCount;
  const nearbyPromptsOpen = nearbyPromptCount > 0 && !hubActionsHiddenSignature && !flyoutOpen && !tavernConversation;
  const rescuePrompt = nearbyPromptsOpen && rescueNow;
  const screenHtml = context.game ? gameScreen({
    manualDice, dmPanel: dmPanelHtml(), dmTurns: dmRun(battle) ? amDm() ? "mine" : "theirs" : "",
    map, battle, roomName: headerName(), saveStatus: table?.writing ? 'Saving…' : table?.online ? 'Saved' : 'Offline', selected: displayedActor(hudActor), party:presentedParty,
    visibleInitiative: visibleTokens(),
    tavernConversation,
    parleyContent:renderParley(battle,map,parleyViewParty,table ? controller : 'local',hudActor),
    category, flight: tableOn(battle) ? null : flightState(hudActor), actions: roomInspirationPanel() || altitudeControls(hudActor) + gameOptions(hudActor), tacticalTools: showTools ? tableTools() : "", status:healthPresentation.message(status,table?.writing ? battle.actionEvents : undefined),
    hotbar: hotbarActorNow && !tableOn(battle) ? renderActionBar(barEntries, hotbarActorNow, { tab: hotbarTab, filter: hotbarFilter, query: hotbarSearch, selected: hotbarSelection, expanded: hotbarExpanded || (compact && showActionsSheet), utilitiesOpen: hotbarTools }) : '',
    hubActions: nearbyPromptsOpen ? nearbyStoryActions : [], nearbyActions: tavernConversation ? 0 : nearbyPromptCount, hubActionsOpen: nearbyPromptsOpen,
    actionPanelOpen: Boolean(hotbarTools || selectedEntry && selectedEntry.mode !== 'move' || pendingSquare || pendingRoomInspiration() || battle.classReaction || battle.movement || ['investigate','use-feature','interact'].includes(category) || hotbarActorNow && (!actorIsUp(hotbarActorNow) || incapacitated(hotbarActorNow)) || altitudeControls(hudActor) || canControl(hudActor) && nearbyPromptsOpen),
    resourceControls: renderActionResources(hotbarActorNow, battle, hotbarFilter),
    logOpen: eventLogPlacement !== 'hidden' && eventLogMode !== 'collapsed' && (eventLogPlacement !== 'chat' || !table || Boolean(table?.chat?.isOpen)), logHistory: healthPresentation.log(table?.state?.battle.log ?? battle.log), eventLogMode, eventLogPlacement, toolsOpen: showTools && toolsOpen, showTools, destination: previewMessage, cursor, hasToken: Boolean(cameraToken()), canEmote: Boolean(table ? tacticalViewer() : viewerSceneActor()),
    storyOpen, storyContent: storyOpen ? roomStoryPanel() : "",
    shopOpen, shopContent: shopOpen ? shopLedger(hudActor,{mode:shopMode,quantities:shopQuantities,busy:shopBusy||Boolean(table?.writing),status,shop:TOWN_SHOPS[townShop]}) : "",
    lockerContent: locker ? footlockerPanel(locker,{busy:Boolean(table?.writing),status}) : "",
    chronicle: chronicleOffer ? chronicleCard(chronicleOffer) : "",
    levelReady: battle.boutId ? [] : battle.actors.filter(levelOfferFor).map(actor => actor.id), travel: battle.boutId ? null : travelChoices(),
    rescueAvailable: rescuePrompt,
    canAct: canControl(hudActor), yourTurn, yourReadyIds: myReady.map((actor) => actor.id),
    controllers: table ? battle.controllers ?? {} : null, controller,
    restOpen,restContent:restOpen?restPanel():'',resumeCamp:!battle.round && canControl(hudActor) ? interruptedCamp(battle,map,hudActor) : null,
    partyOpen, partyContent: partyOpen ? partyManagement() : "",
    chatOpen: (table?.chat ?? localChat)?.isOpen ?? false,
    tableOpen, tableContent: tableOpen ? tablePanel(table, context.characters, battle, tableMessage, needsHostSignIn, controller) : "",
    shared: Boolean(table), players: table?.players, busy: Boolean(table?.writing || table?.openingExpedition),
    canPause: !table || table.canKick,
    endingTurn: table?.queuedEndTurn?.id ?? (table?.pendingCommand?.intent.action === 'end-turn' ? table.pendingCommand.intent.actor : null),
    adventureName: context.adventures.find(({ id }) => id === map.module)?.name,
    defeated: map.module === "training" && partyWiped && !defeatedDismissed, recovery, stranded, withdraw,
    pvpLeave, flee, truceVoted: Boolean(hudActor && battle.truceVotes?.[hudActor.id]),
    truce: context.game && battle.round ? truceOffer() : null, turnAlerts: turnNudge.on,
    lootRolls: context.game ? lootRollCards() : [],
    darkness: context.game ? darknessCard() : null,
    stuck: context.game ? stuckCard() : null,
    fixture: context.game ? (map.pixel ? delveCard() : shownEggCard()) : null,
    vale: Boolean(context.game && isWild(map)),
    worldMap: Boolean(context.game && (isWild(map) || isDriftwood(map))),
    quest: context.game && isDelve(map) && !delveResult(battle) ? questView(battle,map,selectedActor()) : null,
    delveCall: context.game ? delveCallCard() : null,
    bout: boutNotice(), boutContent: context.game && boutDraft ? boutPanel() : "",
    delveExit: delveExitView(),
    boons: context.game ? delveBoonCard() : null,
    boss: context.game && isDelve(map) && !delveResult(battle) ? bossView(battle,map) : null,
    monsterSprites: context.game && (map.pixel || useDungeonView) ? monsterSprites() : null,
    dungeonView: canUseDungeonView ? useDungeonView : null,
    uiSkin: context.game ? skinChosen() : null,
    // Only floors laid square by square have walls fit to stand among.
    firstPerson: context.game && map.pixel && !map.pixel.authored && !map.pixel.painted && !boardViewFor(map.key)?.createCamera ? firstPersonChosen() : null,
    compact, actionsSheetOpen: showActionsSheet, aiming, aimMessage,
  }) : playPage();
  if (softRender) {
    const template = document.createElement("template");
    template.innerHTML = screenHtml;
    if (!patchGameScreen(element, template.content)) {
      softRender = false;
      camera?.destroy();
      camera = null;
      element.innerHTML = screenHtml;
    }
  } else {
    element.innerHTML = screenHtml;
  }
  restoreChoicePickers(element,savedChoicePickers);
  for (const saved of previousFlyouts) {
    const flyout = [...element.querySelectorAll('.game-flyout')].find(entry => entry.className === saved.key);
    if (flyout) { flyout.scrollTop = saved.top; flyout.scrollLeft = saved.left; }
  }
  const nextPartyStrip = element.querySelector('.game-party');
  if (partyStripScroll && nextPartyStrip) { nextPartyStrip.scrollTop = partyStripScroll.top; nextPartyStrip.scrollLeft = partyStripScroll.left; }
  syncPartyRailClearance();
  turnNudge.update(turnWaiting());
  scheduleLootRolls();
  const nextHotbar = element.querySelector('.game-hotbar');
  if (hotbarScroll && nextHotbar?.dataset.hotbarView === hotbarScroll.view) {
    const grid = nextHotbar.querySelector('.hotbar-grid');
    grid.scrollLeft = hotbarScroll.left; grid.scrollTop = hotbarScroll.top;
  }
  if (nextHotbar) {
    const tabs = nextHotbar.querySelector('.hotbar-tabs'), selected = tabs?.querySelector('[aria-pressed="true"]');
    if (hotbarScroll && nextHotbar.dataset.hotbarView.split('|')[0] === hotbarScroll.view.split('|')[0]) tabs.scrollLeft = hotbarScroll.tabs;
    if (selected) {
      if (selected.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = selected.offsetLeft;
      else if (selected.offsetLeft + selected.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = selected.offsetLeft + selected.offsetWidth - tabs.clientWidth;
    }
  }
  const chatSlot = element.querySelector(".game-chat-slot");
  const activeChat = chatSlot ? table?.chat ?? (localChat ??= createGameChat("local", (selectedActor()?.name ?? "Player"))) : null;
  const inlineActivity = eventLogPlacement === 'chat' && eventLogMode !== 'collapsed';
  if (chatSlot && activeChat) {
    const character = battle.actors.find((actor) => actor.side === "party" && (table ? battle.controllers?.[actor.id] === controller : true));
    activeChat.mount(chatSlot, character?.name || table?.player || selectedActor()?.name || "Player", inlineActivity);
  }
  const voiceSlot = element.querySelector(".game-voice-slot");
  if (table?.voice && voiceSlot) {
    table.voice.mount(voiceSlot);
    table.voice.sync({battle, map, players: table.players ?? [], tokenPositions: tokenMotion.positions, selected: selectedId});
  }
  floatingPanels.mount(element.querySelector(".game-screen"));
  syncTable();
  syncDelveSummary();
  if (chatSlot && activeChat) {
    activeChat.restoreScroll();
    const eventBattle = table?.state?.battle ?? battle;
    const eventParty=adventureViewerParty();
    activeChat.setActivity(inlineActivity,element.querySelector('.game-live-log'),
      (eventBattle.actionEvents ?? eventBattle.monsterEvents ?? []).filter(event=>adventureEventVisible(event,eventParty)));
  }
  const nextTalk = element.querySelector('.tavern-conversation');
  if (nextTalk && talkPlace && nextTalk.querySelector('h2')?.textContent === talkPlace.who) {
    nextTalk.querySelectorAll('details').forEach((details, i) => details.open = Boolean(talkPlace.open[i]));
    nextTalk.scrollTop = talkPlace.top;
  }
  const casinoPanel = element.querySelector('.tavern-casino-panel');
  if (casinoPanel && tavernTalk?.cardFlash) {
    burstOn(casinoPanel.querySelector('.casino-felt'), tavernTalk.cardFlash);
    tavernTalk.cardFlash = null;
  }
  if (context.game) storyToasts.mount(element.querySelector(".game-stage"));
  if (context.game) void prepareMonsterRewards(battle).catch(() => { });
  if (advancedOpen) element.querySelector(".room-advanced")?.setAttribute("open", "");
  if (archiveOpen && !hasArchive()) element.querySelector(".play-archive")?.setAttribute("open", "");
  if (gridOpen || calibrateGrid) {
    const settings = element.querySelector("#grid-settings");
    settings?.setAttribute("open", "");
    if (calibrateGrid) {
      settings?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      calibrateGrid = false;
    }
  }
  const frame = element.querySelector(".board-frame");
  const focusKey = (table?.id ?? "") + ":" + map.key;
  if (context.game && !softRender && focusedGameMap !== focusKey) {
    const center = entryCameraPoint();
    if (center) {
      const fittedCell = map.size * Math.min(frame.clientWidth / map.width, frame.clientHeight / map.height);
      cameraState = { zoom: 1, center };
      if (fittedCell > 0 && fittedCell < 14) cameraState = { zoom: 30 / fittedCell, center };
      else if (mapWalls(map)) cameraState = { zoom: 1.4, center };
      if (matchMedia('(max-width:700px)').matches && frame.clientHeight > frame.clientWidth) {
        const fit = Math.min(frame.clientWidth / map.width, frame.clientHeight / map.height);
        const fill = Math.max(frame.clientWidth / map.width, frame.clientHeight / map.height);
        if (fit > 0) cameraState = { zoom: Math.max(cameraState?.zoom ?? 1, Math.min(3, fill / fit)), center };
      }
      focusedGameMap = focusKey;
    }
  }
  const cueLayer = element.querySelector(".combat-cues");
  const committedBattle=table?.state?roomBattle(table.state,map):battle;
  // Mid-save the committed copy is behind: syncing to it would slide your own token back and walk it again.
  if (context.game) tokenMotion.sync(table?.id ?? map.key, table?.writing ? battle : committedBattle);
  perfCount("cues");
  const endCues = perfBegin("cues");
  const cueParty=adventureViewerParty();
  const shownBattle=healthPresentation.visionBoard(committedBattle);
  // Line of sight is the costliest thing a step asks for, so it is not worked out where there is no fog to draw.
  const framedSight=fogActive()?viewerVision(shownBattle,map,table?controller:null).visible:null;
  const shownSight=framedSight??new Set();
  const effectVisible=point=>Boolean(point&&Number.isFinite(point.x)&&Number.isFinite(point.y)&&
    (!framedSight||framedSight.has(keyAt(Math.round(point.x),Math.round(point.y)))));
  const sourcePoint=event=>event.visualFrom??committedBattle.actors.find(actor=>actor.id===event.actor);
  combatCues.sync(combatPresentationScope(cueParty), committedBattle.actionEvents ?? committedBattle.monsterEvents ?? [], cueLayer ? {
    paceMonsters:true,
    acceptEvent:event=>adventureEventVisible(event,cueParty),
    fullDice:table ? event=>(event.partyEvents ?? [event]).some(entry=>{
      const actor=committedBattle.actors.find(actor=>actor.id===entry.actor);
      return committedBattle.controllers?.[actor?.summoner ?? entry.actor]===controller;
    }) : undefined,
    onStart:event=>{
      for(const entry of event.partyEvents??[event]){
        const target=entry.visualPoint??committedBattle.actors.find(actor=>actor.id===entry.targetActor);
        boardEffects.start(entry,effectVisible,sourcePoint(entry),target);
      }
    },
    onSettled: () => presentCombatVictory(committedBattle),
    onSummonVisualChange: scheduleBoardPaint,
    onReveal: event => {
      healthPresentation.reveal(event);
      for(const entry of event.partyEvents??[event]){
        playDoorFoley(entry,committedBattle,framedSight);
        boardEffects.reveal(entry,effectVisible,sourcePoint(entry),frame);
      }
      scheduleBoardPaint();
      // A plain walk out of a fight held nothing back, so the screen already says all there is to say.
      if((event.partyEvents??[event]).every(entry=>entry.explorationMovement&&!showsInActivity(entry)))return;
      clearTimeout(revealHudTimer);
      revealHudTimer = setTimeout(() => {
        revealHudTimer = 0;
        if (root() && context?.game) redraw({ soft: true });
      }, 160);
    },
    // Rolls the DM held were offered their reactions then, before anything landed.
    canOfferReaction: event => !(event.partyEvents ?? [event]).some(entry => entry.rolls?.some(roll => roll.shown)) &&
      canOfferManualReaction(committedBattle, event, {canControl, map}),
    onReactionPause: (event, {resume, showChoices}) => openReactionPause(event, resume, showChoices),
    layer: cueLayer, frame, grid: frame.querySelector("#play-grid"), map, battle: committedBattle,
    sight: shownSight,
    memory: viewerMemory(committedBattle, map, table ? controller : null),
    fogEnabled: fogActive(), feed: element.querySelector(".game-live-log"), motion: tokenMotion, partyId: cueParty,
    selected: viewerSceneActor()?.id,
    isWater: (x, y, actor) => Boolean(actor && inWater(committedBattle, {...actor, x, y}, map)),
  } : null);
  endCues();
  if (context.game) announceCombatTurn(yourTurn && !combatCues.monsterActionsPending,{
    detail:myReady.map(actor=>actor.name).join(" · "),
  });
  else clearCombatTurnCue();
  restoreEventLogScroll();
  if (!softRender) {
    if (frame) perfCount("camera");
    if (frame && useDungeonView) frame.addEventListener("wayfarer:pixel-view-failed", () => {
      // Only for this visit: one bad start should not turn 2.5D off for good.
      dungeonView = false;
      status = "The 2.5D renderer couldn’t start. Switched to 2D.";
      redraw();
    }, {once:true});
    const painted = useDungeonView && canPaint(map);
    paintedCameraKey = painted ? map.key : "";
    const makeCamera = boardViewFor(map.key)?.createCamera ?? (map.pixel ? createPixelCamera : painted ? createPaintedPixelCamera : useDungeonView && map.floorRows ? createAuthoredPixelCamera : createCamera);
    // Through a character's eyes, "your own" matters: the board asks whose a figure is.
    const eyesBoard = frame?.querySelector("#play-grid");
    if (eyesBoard) eyesBoard.ownsActor = id => !table || battle.controllers?.[battle.actors.find(actor => actor.id === id)?.summoner ?? id] === controller;
    if (!frame || makeCamera === createCamera) releasePixelBoard();
    camera = frame ? makeCamera(frame, element.querySelector(".map-controls"), painted ? {...map, artworkFit: battle.artworkFit, picture: paintingOf(map)} : map, cameraState, () => { combatCues.place(); speechBubbles.place(); talkMarkers.place(); tokenHover.refresh(); tableScreen.place(); }, undefined, () => {
      if (!table) return;
      if (!flushPendingTableState(table)) renderDeferredChrome(table);
    }) : null;
  }
  if(frame)paintBoard();
  syncTurnTimer();
  if (context.game && isYpHub(map)) scheduleHubAmbience();
  if (active) element.querySelector("#" + CSS.escape(active))?.focus({ preventScroll: true });
  if (!context.game) {
    paintCharacterPortraits(element);
    paintSpritePortraits(element);
  }
  scheduleRoomInspirationTimeout();
  if (!battle.pausedAt && enemyResolution?.battle !== battle && !pendingRoomInspiration() && enemyTurnPending(battle) && scheduledEnemyBattle !== battle && (!table || table.online && !table.writing) && drivesAutoCombat()) {
    const queued = battle;
    scheduledEnemyBattle = queued;
    setTimeout(() => {
      if (scheduledEnemyBattle === queued) scheduledEnemyBattle = null;
      if (context && root() && battle === queued && !pendingRoomInspiration() && enemyTurnPending(battle) && drivesAutoCombat()) interact(() => { });
    }, 0);
  }
  renderedMapKey = map.key;
  renderedTableId = table?.id ?? "";
  screenNeedsFullRedraw = false;
  // Card animations are one-shot; later soft updates must not replay them.
  if (tavernTalk) tavernTalk.cardAnimation = null;
  syncArrival();
  endRedraw();
}

/** Open the door once the room can be seen; shut it again over a board that is still being built. */
function syncArrival() {
  if (!context?.game) return;
  // Already on the way to another table: this one is about to be replaced.
  if (table && location.hash.startsWith("#game/") && !location.hash.startsWith(sessionHash(table.id))) return;
  if (table?.openingExpedition) return;
  const waiting = camera?.waiting?.();
  if (waiting) {
    if (!arriving() && !(isDungeonOpening(map) && dungeonView)) showArrival(map.title, "Lighting the lamps…");
    void waiting.then(syncArrival);
    return;
  }
  if (!artworkLoading || root()?.querySelector(".iso-pixel")) openArrival();
}

function toolsSection(id, title, body, open = false) {
  return `<details class="tools-section"${open ? " open" : ""} data-tools-section="${escape(id)}"><summary>${escape(title)}</summary><div class="tools-section-body">${body}</div></details>`;
}

/** Toggle Tools/Party/Story/etc without destroying the board camera (full redraw was blanking the map). */
function syncGameFlyout({ paint = false } = {}) {
  const screen = root()?.querySelector(".game-screen");
  const stage = screen?.querySelector(".game-stage");
  if (!screen || !stage || !context?.game || !camera) return false;
  if (stage.querySelector(".shop-flyout")) return false;
  if (isYpHub(map)) toolsOpen = false;

  for (const [action, open] of [
    ["game-tools", toolsOpen],
    ["game-party", partyOpen],
    ["game-table", tableOpen],
    ["game-story", storyOpen],
    ["game-rest", restOpen],
  ]) {
    for (const button of screen.querySelectorAll(`[data-play="${action}"]`)) {
      button.setAttribute("aria-pressed", String(open));
      if (action === "game-rest") button.setAttribute("aria-expanded", String(open));
    }
  }

  boutDraft = null;
  for (const flyout of stage.querySelectorAll(":scope > .game-flyout")) flyout.remove();

  let html = "";
  if (storyOpen) html = `<aside class="game-flyout story-flyout" aria-label="Story journal">${roomStoryPanel()}</aside>`;
  else if (restOpen) html = `<aside class="game-flyout rest-flyout" aria-label="Party rest">${restPanel()}</aside>`;
  else if (toolsOpen && !isYpHub(map)) html = `<aside class="game-flyout tools-flyout" aria-label="Table tools">${tableTools()}</aside>`;
  else if (partyOpen) html = `<aside class="game-flyout tools-flyout party-flyout" aria-label="Party management">${partyManagement()}</aside>`;
  else if (tableOpen) {
    html = `<aside class="game-flyout tools-flyout session-panel" aria-label="Multiplayer">${tablePanel(table, context.characters, battle, tableMessage, needsHostSignIn, controller)}</aside>`;
  }
  if (html) {
    stage.insertAdjacentHTML("beforeend", html);
    floatingPanels.refresh();
  }
  if (paint) paintBoard();
  return true;
}

/** Flyout toggles only sync DOM, so nearby prompts need a full render to move aside. */
function flyoutTouchesNearbyActions() {
  return nearbyActionCount > 0 && !hubActionsHiddenSignature;
}

function tableTools() {
  if (!toolsOpen) return "";
  const tools = [
    ["move", "Move token"],
    ["room", "Inspect room"],
    ["spawn", "Place spawn point"],
    ["difficult", "Difficult terrain"],
    ["clear", "Clear terrain"]
  ];
  const pixel = pixelSettings();
  const display = actionButton("Dice animations: " + (combatCues.diceEnabled ? "On" : "Off"), "dice-effects") +
    actionButton("Spell and attack effects: " + {auto: "Auto", pixel: "Pixel", cinematic: "Cinematic"}[pixel.effects], "pixel-effects") +
    '<p class="party-help">Auto draws pixel effects on the 2.5D pixel board and keeps the cinematic clips on painted and flat maps. A spell or area with no close pixel match keeps its clip either way.</p>' +
    actionButton("Ambient effects: " + (pixel.ambient === "off" ? "Off" : "On"), "pixel-ambient") +
    // Generated delve floors are underground: no sky to put weather in.
    (map.pixel ? "" : actionButton("Weather here: " + weatherLabel(pixel.weather[map.key]), "pixel-weather") +
      '<p class="party-help">Your own view of the weather. The map’s weather is set in Map Studio.</p>') +
    '<p class="party-help">Spell visuals by <a href="https://jb2a.com/" target="_blank" rel="noopener">JB2A — Jules &amp; Ben</a> · <a href="/assets/animations/credits.json" target="_blank" rel="noopener">CC BY-NC-SA 4.0 / credits</a></p>' +
    '<p class="party-help"><a href="/assets/pixel/credits.json" target="_blank" rel="noopener">Pixel art credits</a></p>' +
    '<p class="party-help">Pixel effects from PVFX Foundry · <a href="/assets/pvfx/credits.json" target="_blank" rel="noopener">CC0 / credits</a></p>' +
    (canToggleFog()
      ? actionButton("Fog of War: " + ((battle.fogEnabled ?? fogOfWarEnabled) ? "On" : "Off"), "toggle-fog") +
        '<p class="party-help">Admin only — turn fog off for testing. Players always see fog.</p>'
      : "") +
    (map.playerAsset ? actionButton("Map artwork: " + (battle.showDmArtwork ? "DM notes" : "Player version"), "toggle-dm-artwork") : "") +
    `<p id="map-art-note" class="play-hint" role="status">${escape(artworkNote)}</p>` +
    field('Chat & activity', 'activity-placement', [['chat', 'One panel (chat + log)'], ['separate', 'Stacked panels'], ['hidden', 'Hide activity log']].map(([value, label]) => option(value, label, eventLogPlacement === value)));
  const mapBody = (table ? field('Adventure map', 'room-map', maps.map(entry => option(entry.key, entry.title, entry.key === map.key)), battle.round || battle.boutId || table.writing ? 'disabled' : '') : '') +
    field("Grid tool", "grid-tool", tools.map(([value, label]) => option(value, label, tool === value))) +
    (tool === "spawn" ? spawnToolPanel() : "") +
    gridSettings() + (tool === "room" ? roomPanel() : "");
  const encounter = (battle.round && !(battle.boutId && !boutStuck()) ? actionButton("End initiative", "end-initiative", { disabled: Boolean(battle.movement) }) : "") +
    (battle.boutId ? "" : actionButton("Reset encounter / board", "reset", { disabled: Boolean(battle.movement || battle.classReaction || table?.writing) }) +
    '<p class="party-help">Restore this map’s monsters and treasure, clear terrain and combat. Party progress and fog walls are kept.</p>') +
    manualHP();
  const seat = isDelve(map) || isYpHub(map) ? ""
    : amDm() ? actionButton("Stop being the DM", "dm-seat") + '<p class="party-help">Monsters go back to running themselves.</p>'
    : !dmRun(battle) && (!table || table.canKick)
      ? actionButton("Be the DM", "dm-seat") + '<p class="party-help">You run the monsters and see the whole map. Players keep their own characters.</p>' : "";
  if (dmRun(battle) && !amDm()) return '<h2>Table tools</h2>' + toolsSection("display", "Display & activity", display, true);
  return '<h2>Table tools</h2>' +
    (seat ? toolsSection("dm", "Dungeon Master", seat, true) : "") +
    toolsSection("display", "Display & activity", display, true) +
    toolsSection("fog", "Dynamic fog & vision", dynamicFogTools()) +
    toolsSection("map", "Map & grid", mapBody) +
    toolsSection("encounter", "Encounter", encounter);
}

function hubPartyIsOpen(partyId) {
  // A delve is a day trip and can be taken again, so it does not close the party to newcomers.
  return !isYpHub(map) || !hubExpeditionsForParty(battle,partyId).some(plan => plan.step == null);
}

function switchableHubParty(actor) {
  if (!table || !isYpHub(map) || battle.round || !actor || actor.kennelAlly ||
      battle.controllers?.[actor.id] !== controller || !hubPartyIsOpen(actorPartyId(actor))) return null;
  return battle.parties.find(party => party.id !== actorPartyId(actor) &&
    hubPartyIsOpen(party.id) && !partyFull(battle, party.id));
}

function hubPartyIds() {
  return table?.state && isYpHub(map) ? expeditionParties(table.state.battle) : undefined;
}

function hubDepartureActor(partyId) {
  if (!table) return null;
  const eligible = battle.actors.filter(actor=>isPlayerCharacter(actor) && (!partyId || actorPartyId(actor)===partyId) &&
    actorIsUp(actor) && battle.controllers?.[actor.id]===controller);
  return eligible.find(actor=>actor.id===selectedId) ?? eligible[0];
}

function hubDeparturePanel(partyId) {
  if (!table || !isYpHub(map)) return "";
  const actor = hubDepartureActor(partyId);
  if (!actor) return '<p class="party-help">Claim a living character in this party to start or join its expedition.</p>';
  if (battle.round) return '<p class="party-help">Finish combat before departing.</p>';
  const actions = hubDepartureActions(battle,map,actor,{hubSessionId:table.id,partyPanel:true,parties:hubPartyIds()});
  const plan = battle.story?.hubExpeditions?.[partyId];
  const delving = actions.find(action=>action.id==="descend-undermountain");
  const disabled=table.writing || table.openingExpedition ? " disabled" : "";
  return `<section class="party-expedition" aria-label="Party expedition">
    <strong>Triboar Trail</strong>
    <p class="party-help">${plan?.id ? "Open the expedition to rejoin this party." : "One player can depart for the party. Other online party members will follow."}</p>
    <div class="play-action-row">${actions.filter(action=>action!==delving).map(({id,label},i)=>`<button type="button" class="${i===0 ? "button primary small" : "game-button"}" data-play="party-depart" data-id="${escape(id)}" data-party="${escape(partyId)}"${disabled}>${escape(label)}</button>`).join("")}</div>
  </section>${delving ? `<section class="party-expedition" aria-label="Undermountain">
    <strong>Undermountain</strong>
    <div class="play-action-row"><button type="button" class="game-button" data-play="party-depart" data-id="descend-undermountain" data-party="${escape(partyId)}"${disabled}>${escape(delving.label)}</button></div>
  </section>` : ""}`;
}

function partyManagement() {
  ensureParties(battle);
  const room = table?.state?.room, limit = partyRosterLimit(room);
  const members = battle.actors.filter(a => a.side === 'party' && !a.removedByHost);
  const eligible = context.characters.filter(c => !removedFromDelve(battle,'party:'+c.id) && !members.some(a => a.id === 'party:' + c.id));
  const manageDelve=table?.canKick && isDelve(map);
  const parties = battle.parties;
  const availableParties = parties.filter(party => hubPartyIsOpen(party.id) && !partyFull(battle, party.id, room));
  const openParty = availableParties[0];
  const partyOptions = availableParties.map(party => option(party.id, `${party.name} · ${partyMembers(battle, party.id).length}/${limit}`, party.id === openParty?.id));
  return `<h2>Parties · ${members.length} characters</h2>
 <p>${limit > MAX_PARTY_SIZE ? "This joint expedition includes both tavern parties." : `Up to ${limit} characters per party. ${isYpHub(map) ? "Two parties can meet here and choose to depart separately or together." : "Parties on the same dungeon map can fight each other."}`}</p>
 <button type="button" class="button primary small" data-action="upload">${icon('plus', 16)} Import character sheet</button>
 ${manageDelve ? actionButton("Manage players","game-table") : ""}
 ${canCreateParty(battle) ? `<div class="play-action-row"><button type="button" class="button outline small" data-play="create-party">Create ${isYpHub(map) ? "another party" : "rival party"}</button></div>` : ""}
 ${eligible.length && openParty ? `<form id="game-party-form" class="play-form">
 ${field('Choose an imported character','session-character',eligible.map(c=>option(c.id,c.name)))}
 ${field('Join party','session-party',partyOptions)}
 ${spawnField("session-spawn", selectedSpawnId)}
 <button class="button primary small" type="submit">Add to party</button></form>` : `<p class="party-help">${eligible.length ? 'There are no open spots in these parties.' : context.characters.length ? 'All your imported characters are already in this adventure.' : 'No character sheets imported yet. Use Import character sheet above to get started.'}</p>`}
 ${battle.round ? '<p class="party-help">New characters join initiative when they get close enough to the fight.</p>' : ''}
 ${parties.map(party => {
   const roster = partyMembers(battle, party.id);
   return `<h3>${escape(party.name)} · ${roster.length}/${limit}</h3>
 ${hubDeparturePanel(party.id)}
 <ul class="party-members">${roster.map(a => {
   const owner = table ? battle.controllers?.[a.id] : null;
   const mine = owner === controller;
   const allyNpc = Boolean(a.kennelAlly);
   const claimable = table && !allyNpc && !isSpectralSummon(a) && (!owner || mine);
   const destination = switchableHubParty(a);
   const claimNote = !table || allyNpc ? '' : owner ? (mine ? ' · Your character' : ' · Claimed') : ' · Available to claim';
   const remove=manageDelve ? actionButton("Remove","kick-character",{id:a.id,label:"Remove "+a.name+" from this delve"}) : "";
   return `<li><div class="party-member-row"><strong>${escape(a.name)}</strong>${claimable ? `<button type="button" class="game-button party-claim-btn" data-play="claim-party" data-id="${escape(a.id)}" aria-label="${mine ? 'Release' : 'Claim'} ${escape(a.name)}">${mine ? 'Release' : 'Claim'}</button>` : ''}${destination ? `<button type="button" class="game-button party-claim-btn" data-play="switch-hub-party" data-id="${escape(a.id)}">Move to ${escape(destination.name)}</button>` : ''}${remove}</div><span>${a.hp} / ${a.maxHp} HP${claimNote}</span></li>`;
 }).join('') || '<li>No characters yet.</li>'}</ul>`;
 }).join('')}
 <p class="party-help">${table ? 'Tap Claim on a party portrait (left) or in this list to play as that character.' : 'Select a portrait on the left, then Sheet to open theirs, or Control to play as them.'}</p><p role="status">${escape(status)}</p>`;
}

function dynamicFogTools() {
  const settings = fogSettings(battle), heroes = battle.actors.filter(a => a.side === 'party');
  return `<section class="fog-controls"><h3>Dynamic fog</h3>
  <div class="fog-action-buttons">
    <button type="button" data-play="edit-walls" class="button outline small">Draw / edit walls</button>
  </div>
  <p class="play-hint">Place points freely on the map. Nearby vertices snap together. All room players share wall edits and fog settings.</p>
  <form id="fog-settings"><label><input type="checkbox" name="sharedVision" ${settings.sharedVision ? 'checked' : ''}> Share vision within your party</label>
  <label><input type="checkbox" name="remember" ${settings.remember ? 'checked' : ''}> Remember explored areas</label>
  <label><input type="checkbox" name="blockMovement" ${settings.blockMovement ? 'checked' : ''}> Walls block movement</label>
  <label>Fog opacity (%)<input type="number" name="opacity" min="10" max="100" value="${Math.round(settings.opacity * 100)}" required></label>
  <label>Explored opacity (%)<input type="number" name="exploredOpacity" min="0" max="100" value="${Math.round(settings.exploredOpacity * 100)}" required></label>
  <label>Soft edge (feet)<input type="number" name="softness" min="0" max="5" step="0.25" value="${settings.softness}" required></label>
  <button class="button outline small">Save fog settings</button></form>
  <button type="button" class="button outline small" data-play="reset-fog-memory">Reset exploration</button>
  <h3>Token vision</h3>${heroes.map(a => {
    const v = visionSettings(a); return `<form class="token-vision-form" data-vision-actor="${escape(a.id)}"><strong>${escape(a.name)}</strong>
  <label><input name="enabled" type="checkbox" ${v.enabled ? 'checked' : ''}> Vision enabled</label>
  <div class="vision-fields"><label>Range (ft)<input name="range" type="number" min="0" max="300" value="${v.range}" required></label><label>Cone (°)<input name="angle" type="number" min="1" max="360" value="${v.angle}" required></label><label>Facing (°)<input name="facing" type="number" min="0" max="360" value="${v.facing}" required></label></div>
  <small>0° right · 90° down · 180° left · 270° up</small><button class="button outline small">Save vision</button></form>`;
  }).join('')}</section>`;
}

/** The flask lands on the aimed square. */
function throwChosenFlask(actor) {
  const held=flasksHeld(actor,battle),chosen=held.find(flask=>flask.kind===flaskChoice)??held[0];
  if(!chosen||!spellSquare)return;
  throwFlask(battle,actor,chosen.kind,spellSquare,map);
  status=battle.log.at(-1);
  resetActionSelection();category='move';
}
function resetActionSelection() {
  clearTacticalInput();
  spellEnd=null;controlledZone=null;meteorSpot=null;
  hotbarSelection = ''; hotbarTools = false;
  combatChoice = ""; castSlot = ""; metamagic = ""; maneuver = ""; transmuteType = "acid"; carefulTargets = []; heightenedTarget = ""; empowerDamage = false; seekAttack = false; targetId = ""; spellSquare = null; extraTargets.clear();
  secondarySpellTarget=chaosSpellType=cureSpellCondition="";
  pathPreview = null; previewMessage = ""; pendingSquare = null;
  featureChoice = ""; featureTargetId = '';
  combatCues.aimPreview(null);
}

function canRollInitiative() {
  const available = (side) => battle.actors.some((actor) => actor.side === side && !actor.escaped && !actor.surrendered &&
    actorIsUp(actor) && occupies(actor));
  const parties = new Set(battle.actors.filter(actor => actor.side === 'party' && actorIsUp(actor) && occupies(actor)).map(actorPartyId));
  return (available("party") && available("hostile")) || parties.size >= 2;
}

function queueCombatVictory(previousRound) {
  if (context?.game && shouldPlayCombatVictory(previousRound,battle,{partyWiped:partyDefeated(battle)})) {
    pendingCombatVictory={connection:table,scene:map.key,combat:battle.combatId,previousRound};
  }
}

function presentCombatVictory(committed) {
  const pending=pendingCombatVictory;
  if (!pending) return;
  const sameEncounter=()=>context?.game && table===pending.connection && map.key===pending.scene &&
    battle.combatId===pending.combat;
  if (!sameEncounter()) { pendingCombatVictory=null; return; }
  if (committed.combatId!==pending.combat || !shouldPlayCombatVictory(pending.previousRound,committed,
    {partyWiped:partyDefeated(committed)})) return;
  pendingCombatVictory=null;
  requestAnimationFrame(()=>{
    if (sameEncounter() && !battle.round) playCombatVictory();
  });
}

async function resolveEnemySweep(options) {
  const pending=battle.enemyInspiration;
  const waiting=pending && options?.answer===undefined && pending.deadline>Date.now();
  const simulation=context?.game && !waiting && !pacedRolls() && (pending || enemyTurnPending(battle)) && simulateEnemyTurns(battle,map,options);
  if (!simulation) return advanceEnemyInspiration(battle,map,options);

  const job={battle,map,connection:table};
  enemyResolution=job;
  const hud=root()?.querySelector('.game-hud');
  if (!table) hud?.setAttribute('aria-busy','true');
  let result;
  try { result=await simulation; }
  finally {
    if (enemyResolution===job) {
      enemyResolution=null;
      if (!job.connection) hud?.removeAttribute('aria-busy');
    }
  }
  if (job.battle!==battle || job.map!==map || job.connection!==table || !context?.game || battle.pausedAt) return null;
  if (!result) return advanceEnemyInspiration(battle,map,options);
  for (const key of Object.keys(battle)) if (!Object.hasOwn(result.battle,key)) delete battle[key];
  Object.assign(battle,result.battle);
  bindAdventureBoard(battle,map);
  return result.message;
}

async function advanceCombat() {
  if (battle.playerInspiration?.mapKey===map.key) {
    answerPlayerInspiration(battle,map);
    if (battle.playerInspiration) return;
  }
  presentKennelResult(resolveKennelAttack(battle,map));
  presentLedgeResult(takeLedgeResult(battle));
  if (battle.boutId && battle.round && !battle.movement && !battle.classReaction && settleBout(battle)) {
    status = battle.log.at(-1);
    clearPendingStrike();
    endInitiative(battle);
    return;
  }
  if (!battle.round) {followHomunculi(battle,map);followLoreholdCompanions(battle,map);return;}
  // Befriended pack members that missed the opening roll still join and fight.
  pullBefriendedPack(battle, map);
  const roundBefore = battle.round;
  if (partyEscaped(battle)) { endInitiative(battle); status = "Your party escaped. Free movement restored."; return; }
  checkSpellTethers(battle, map);
  const message = await resolveEnemySweep();
  if (message===null) return false;
  // A hostile reaction can resume a party walk onto the ledge; announce any collapse the turns caused.
  presentLedgeResult(takeLedgeResult(battle));
  // Sync motion before redraw so hostile walks (ambush rushes, etc.) animate like party moves.
  if (context?.game) tokenMotion.sync(table?.id ?? map.key, battle);
  if (message && !status && (!context.game || !battle.round)) status = message;
  if (battle.round && !battle.movement && !isPvpCombat(battle) &&
    !battle.actors.some((actor) => actor.side === "hostile" && !actor.escaped && !actor.surrendered &&
      battle.order.includes(actor.id) && actorIsUp(actor) && occupies(actor))) {
    const participants=battle.actors.filter(actor=>battle.order.includes(actor.id));
    const leader=participants.find(actor=>actor.side==='party'&&actorIsUp(actor)&&occupies(actor));
    const location=leader && regionAt(map,...cellCenter(map,leader))?.entry?.name;
    noteEncounterClear(battle,map,participants,location);
    endInitiative(battle);
    const camp=interruptedCamp(battle,map,leader);
    const restEncounter=participants.some(actor=>actor.side==='hostile' && actor.origin==='rest:'+map.key);
    status = restEncounter && camp ? "Encounter cleared. Resume the interrupted rest at camp to recover." :
      context.game ? "Encounter cleared. Free movement restored." : "Encounter cleared.";
    if (refreshAmbushCleared(battle, map)) {
      status = "Ambush cleared. Goblin tracks lead north — follow them when ready.";
      storyToasts.show({
        key: "lmop-ambush-cleared",
        name: "Trail secured",
        entries: ["The goblins are down. Tracks from the wreck lead toward Cragmaw Hideout."],
      }, { force: true, duration: 11000 });
    }
  }
  queueCombatVictory(roundBefore);
}

function beginCombat(actor, enemy, noticed) {
  if (noticed && dmRun(battle)) return false;
  // Ambush goblins only fight once the cart trap springs (or the party attacks after that).
  if (ambushHoldingFire(battle, enemy)) return false;
  const reason = engageEnemy(battle,map,actor,enemy,noticed,undefined,{awareIds:alertedEnemyIds(battle,map,actor)});
  if (!reason) return false;
  resetActionSelection();
  category = "move";
  tool = "move";
  status = reason;
  log(battle, reason);
  if (isDelve(map)) tellScenes();
  return true;
}

/** A delve's story beats, across the top of the screen: each shows once. */
function tellScenes() {
  for (const [i, news] of (battle.delveNews ?? []).entries())
    storyToasts.show({ key: "scene:" + map.key + ":" + i, label: "Delve", name: news.name, entries: [news.text] }, { duration: 10000 });
}

function adventureObserver(actor) {
  return observeExplorationStep(battle,map,actor,{ignore:
    holdingParley(battle,map,actorPartyId(actor),table ? onlinePlayerIds(table.players) : null)});
}

function detectNearby(actor,{moved=false}={}) {
  if (triggerCampAmbush(battle,map,actor)) return true;
  // Creeping up on a sleeper is a check before it is a sighting.
  if (isDelve(map)) { creep(battle,map,actor); if (tellOfSleepers()) return true; }
  if (usesAdventureStealth(map)) {
    const watcher=moved && adventureObserver(actor);
    return watcher ? beginCombat(actor,watcher,true) : false;
  }
  const foe = (battle.actors ?? []).find((entry) =>
    noticesEnemy(battle, map, actor, entry) && !ambushHoldingFire(battle, entry));
  return beginCombat(actor, foe, true);
}

function playNotice(key,name,message,action) {
  storyToasts.show({key:'notice:'+key,label:'Play',name,entries:[message]}, {force:true,duration:8000,action});
}

function playHint(key,name,message) {
  try {
    const storageKey='wayfarer-play-hint:'+key;
    if(localStorage.getItem(storageKey))return;
    localStorage.setItem(storageKey,'1');
  } catch { /* The notice still works without browser storage. */ }
  playNotice(key,name,message);
}

/**
 * The creature a click on a square means. On a figure, that creature. On the bare square, whoever stands
 * at your own level there; when you are only walking and nobody does, the square is free to walk to.
 */
function tokenAt(x, y, pick, moving) {
  const here = battle.actors.filter((actor) => onViewerFloor(actor) && occupies(actor) && containsCell(actor, x, y));
  if (!here.length) return undefined;
  const met = pick?.actor && here.find((actor) => actor.id === pick.actor);
  if (met) return met;
  const mover = selectedActor();
  if (!mover || !occupies(mover)) return here[0];
  const deck = deckAt(battle, x, y);
  const there = { ...mover, x, y, onDeck: deck != null && standingHeight(battle, mover) >= deck - 5 };
  return here.find((actor) => actor === mover || sharesSpace(battle, there, actor)) ?? (moving ? undefined : here[0]);
}
const onlyMoving = () => tool === "move" && ["move", "interact", "jump"].includes(category);
// The square meant, with the level that was clicked where there are two.
const aimedSquare = (x, y, pick) => ({ x, y, ...(pick && { onDeck: pick.onDeck, altitudeFt: pick.altitudeFt }) });

function checkGameCell(x, y, region, token, step = false, pick = null) {
  const actor = selectedActor();
  if (category==='identify-scroll') return;
  if(category==='spell-zone'&&controlledZone){
    requireControl(actor);
    moveCustomSphere(battle,actor,controlledZone,aimedSquare(x,y,pick),map);
    status=battle.log.at(-1);
    resetActionSelection();category='move';
    return;
  }
  if(category==='flask'){
    requireControl(actor);
    const square={x,y},reason=throwReason(battle,actor,square,map);
    if(reason){status=reason;return;}
    // The first tap shows what it will cover; a second on the same square lets go.
    if(!spellSquare||spellSquare.x!==x||spellSquare.y!==y){spellSquare=square;status='Tap the square again to throw.';return;}
    throwChosenFlask(actor);
    return;
  }
  if(category==='maneuver'){
    requireControl(actor);
    if(!token){status='Choose a creature.';return;}
    if(pendingManeuver==='help')helpAttack(battle,actor,token,map);
    else {
      const result=useManeuver(battle,actor,pendingManeuver,token,map);
      if(pendingManeuver.startsWith('talk') && result?.outcome) {
        const title={won:'Talk succeeded',refused:'Talk refused',fight:'Talk turned hostile'}[result.outcome];
        const message=result.outcome==='won' ? token.name+(token.escaped?' bolts.':' stands down.')
          : result.outcome==='refused' ? token.name+' refuses to listen.' : token.name+' attacks.';
        playNotice('talk-result',title,message);
      }
    }
    status=battle.log.at(-1);
    resetActionSelection();
    return;
  }
  if(category==='recall-familiar' || category==='familiar-help'){
    requireControl(actor);
    if(category==='recall-familiar')recallFamiliar(battle,actor,{x,y},map);
    else helpAttack(battle,actor,token,map);
    status=battle.log.at(-1);
    resetActionSelection();
    return;
  }
  if(category==='sustain-spell'){
    requireControl(actor);
    const action=spellSustainActions[actor.concentration?.sustain?.mode];
    if(actor.concentration?.sustain?.mode==='meteors') { throwMeteors(actor,aimedSquare(x,y,pick)); return; }
    const hidden=token && visibleTokens() && !visibleTokens().has(token.id);
    const aim=action?.aim==='creature' && !(action.guess && (!token || hidden)) ? token : action?.aim==='any' && token ? token : aimedSquare(x,y,pick);
    sustainCustomSpell(battle,actor,aim,map,undefined,{choice:root()?.querySelector('#sustain-gaze')?.value});
    status=battle.log.at(-1);
    resetActionSelection();
    return;
  }
  if(category==='zone-beam'&&controlledZone){
    if(!token){status='Choose a creature for the beam.';return;}
    requireControl(actor);
    fireZoneBeam(battle,actor,controlledZone,token,map);
    status=battle.log.at(-1);
    resetActionSelection();
    return;
  }
  if (category === 'interact' && bodyPlacement) { requireControl(actor); const body = battle.actors.find(body => body.id === actor.carrying); placeBody(battle, actor, body, { x, y }, map, { thrown: bodyPlacement === 'throw' }); bodyPlacement = ''; status = battle.log.at(-1); return; }
  if (category === 'move' || category === 'interact') {
    // Dead/unconscious bodies and loot do not block walking — only Interact (or
    // clicking the square you already stand on) opens the underfoot object.
    const corpse = battle.actors.find((body) =>
      (body.dead || body.hp === 0) && !body.carriedBy && !body.draggedBy && body.x != null &&
      containsCell(body, x, y) && body.id !== actor?.id && !occupies(body));
    const treasure = visibleMarkers().find((marker) => marker.type === 'treasure' && !marker.looted && marker.x === x && marker.y === y);
    const underfoot = corpse || treasure;
    const standingHere = actor && occupies(actor) && containsCell(actor, x, y);
    if (underfoot && (!fogActive() || displayVision().has(keyAt(x, y))) &&
        (category === 'interact' || standingHere)) {
      requireControl(actor);
      interactionPosition = null;
      objectTarget = { type: corpse ? 'body' : 'treasure', id: underfoot.id };
      bodyPlacement = '';
      category = 'interact';
      hotbarSelection = 'common:interact';
      return;
    }
  }
  if (!battle.round && token?.side === "party" && category === "move" && canControl(token)) {
    selectPartyMember(token);
    return;
  }
  // The DM picks up any creature between fights by clicking it.
  if (!battle.round && token && token.side !== "party" && category === "move" && amDm()) {
    selectedId = token.id; resetActionSelection();
    return;
  }
  if (battle.round && category === "move" && token?.side === "party" && canControl(token) && canMoveThisTurn(battle,token)) {
    selectPartyMember(token);
    return;
  }
  requireControl(actor);
  const chest = step ? null : chestClick(x, y);
  if (chest) {
    // Nobody has to stand on a chest: walk up to within 5 ft of it, and there it is.
    if (approachThenAct(actor, who => withinChestReach(battle, who, chest, map), { kind: 'world-look', targetId: chest.id })) return;
    lookAtTreasure(chest.id);
    return;
  }
  const choice = combatChoice === "" ? null : choices(actor)[Number(combatChoice)];
  const effect = choice?.mode === "spell" && choice.usable ? supportedSpell(choice.data.reference || choice.data.key) : null;
  pathPreview = null;
  previewMessage = "";
  const kindling = token ? null : kindleClick(x, y);
  if (kindling) {
    (kindling.kick ? kick : kindle)(battle, map, kindling.actor, { x, y });
    status = battle.log.at(-1);
    return;
  }
  const smashing = token ? null : smashClick(x, y);
  if (smashing) {
    const { hurt } = smash(battle, map, smashing.actor, { x, y }, smashing.weapon);
    status = battle.log.at(-1);
    // A blast that catches someone hostile is the start of a fight.
    const foe = battle.round ? null : battle.actors.find(entry => entry.side === "hostile" && hurt.includes(entry.id) && entry.hp > 0);
    if (foe) beginCombat(smashing.actor, foe, false);
    return;
  }
  if (category==="weapon" && choice?.mode==="weapon" && !token && (!fogActive() || displayVision().has(keyAt(x,y)))) {
    const prop=adventureFeatures(battle,map).find(feature=>feature.adventureKind==="destructible" && feature.x===x && feature.y===y);
    if (prop) {
      strikeAdventureProp(battle,map,actor,prop.id,choice.data);
      status=battle.log.at(-1);
      return;
    }
  }
  const targetVisibility = token ? visibleTokens() : null;
  if (hotbarSelection && (category === "weapon" && choice?.mode === "weapon" && choice.usable || category === "spell" && guessable(effect)) &&
      (!token || targetVisibility && !targetVisibility.has(token.id))) {
    executeCombatSelection(root().querySelector('#combat-form'),{x,y});
    return;
  }
  if(category==='spell'&&effect?.custom&&effect.definition.points){
    if(toggleSpellPoint(effect.definition,x,y,pick)&&hotbarSelection)executeCombatSelection(root().querySelector('#combat-form'));
    return;
  }
  if(category==='spell'&&effect?.custom&&needsEndpoint(formRule(effect.definition,allowsWallRing(effect.definition)?spellWallForm:undefined))){
    if(!spellSquare||spellEnd){spellSquare=aimedSquare(x,y,pick);spellEnd=null;status=effect.definition.shape==='wall' ? 'Choose the wall endpoint.' : 'Choose the destination.';}
    else{spellEnd=aimedSquare(x,y,pick);if(hotbarSelection)executeCombatSelection(root().querySelector('#combat-form'));}
    return;
  }
  if (category === "spell" && (effect?.area || effect?.cone || effect?.teleport || (effect?.custom && directional(effect.definition)))) {
    spellSquare = aimedSquare(x, y, pick); spellEnd = null;
    if (hotbarSelection) executeCombatSelection(root().querySelector('#combat-form'));
    return;
  }
  if (category==="feature" && hotbarSelection && classActions(actor,battle).some(entry=>entry.id===featureChoice && entry.point)) {
    const intangible=featureChoice==='wild-surge-spirit';
    if (!intangible && fogActive() && !displayVision().has(keyAt(x,y))) throw Error("Choose a visible surface.");
    if (!intangible && token && occupies(token) && !(featureChoice==="lorehold-bind" && token.loreholdOwner===actor.id)) throw Error("Choose an unoccupied square.");
    executeClassSelection(root().querySelector('#class-action-form'),undefined,{x,y});
    return;
  }
  if (token && (targetVisibility && !targetVisibility.has(token.id) || token.id === actor?.id && category === "move")) return;
  if (token) {
    if (!battle.round && ['move','interact'].includes(category) &&
        (!table || battle.controllers?.[actor?.id]===controller)) {
      const graph=parleyForNpc(battle,map,actor,token);
      if (graph) {
        beginParley(battle,map,actor,graph,table ? controller : 'local');
        return;
      }
      const dialogue=sceneParley(battle,map,actorPartyId(actor));
      if (dialogue?.node.choices && token.name===dialogue.graph.npc ||
          parleyPassage(battle,map,actorPartyId(actor),token)) return;
    }
    if (!battle.round && token.side === "hostile" && !effect?.exploration &&
        !(canProvokeKennel(actor,token) && ['weapon','spell'].includes(category))) beginCombat(actor, token, false);
    else if (!battle.round && isAttackablePc(actor, token) && ['weapon', 'custom'].includes(category) && !effect?.exploration) {
      targetId = token.id;
      if (!beginCombat(actor, token, false)) throw new Error("Could not start combat with that character.");
    }
    else {
      targetId = token.id;
      if (hotbarSelection && category === 'feature') executeClassSelection(root().querySelector('#class-action-form'), token);
      else if (hotbarSelection && ['weapon', 'spell', 'potion'].includes(category) &&
        !effect?.definition?.targets?.cluster && !effect?.definition?.targets?.chain && !effect?.definition?.sustain && !effect?.definition?.effects.some(block=>block.splash?.single || block.chaos || block.cureChoice)) {
        executeCombatSelection(root().querySelector('#combat-form'));
      }
    }
    return;
  }
  if (!["move", "interact", "jump"].includes(category)) {
    status = "Choose a token as the target, or switch to Move.";
    return;
  }
  if (walksFromSheet()) {
    const up = battle.tracker.round ? currentEntry(battle)?.id : "";
    if (!up || category === "jump" || battle.controllers?.[up] !== controller) { status = "You can walk your character on your own turn."; return; }
    takeStep(battle, map, up, x, y);
    status = "Moved " + walked(battle, up) + " ft this turn.";
    return;
  }
  if (!actor) throw new Error("Choose a party member to move.");
  const outsideCombat = battle.round && exploringMovement(battle,actor);
  if (category === "jump") {
    const previousLog=battle.log.at(-1);
    jumpToken(battle, actor, x, y, map);
    if (outsideCombat && !exploringMovement(battle,actor)) status=actor.name + " joins initiative.";
    else if (battle.log.at(-1)!==previousLog) status=battle.log.at(-1);
    const ledge=takeLedgeResult(battle);
    if (ledge) presentLedgeResult(ledge);
    else if (!battle.round && !presentAdventureApproach(actor)) detectNearby(actor,{moved:true});
    resetActionSelection();
    category = "move";
    return;
  }
  const wasHidden=Boolean(condition(actor,'Hidden')), previousLog=battle.log.at(-1);
  // A click on a bridge square says which of the two it means: the planks, or the floor under them.
  const over = pick && deckAt(battle, x, y) != null ? Boolean(pick.onDeck) : undefined;
  let stairs;
  if (!exploringMovement(battle,actor)) {
    moveToken(battle, actor, x, y, map, {over});
    presentLedgeResult(takeLedgeResult(battle));
  } else {
    const from = {x: actor.x, y: actor.y}, seen = battle.actionEvents?.at(-1)?.id ?? 0;
    const explorationStop = (moving, previousSquare) => {
    if (!outsideCombat) rememberVision(battle, map);
    discoverStory(battle, map, moving);
    if(isDelve(map))tellDelveRoom(battle,map,moving);
    const sprung = tableOn(battle) ? [] : triggerFeaturesAt(battle, moving, map);
    if (sprung.length) {
      log(battle, moving.name + " triggers " + sprung.map((feature) => feature.name).join(", ") + "!");
      return true;
    }
    const hinted = applyPassiveFeatureHints(battle, map, moving,
      text=>storyToasts.show(text,{force:true,duration:8000}));
    if (hinted.length) log(battle, moving.name + " senses something odd nearby.");
    for (const entry of featureProximityEvents(battle, moving, { mapKey: map.key })) {
      storyToasts.show(entry, { force: true, duration: 8000 });
    }
    if (battle.round) return false;
    const watcher=usesAdventureStealth(map) ? adventureObserver(moving) : null;
    if (presentAdventureApproach(moving)) return true;
    const ambush = checkGoblinAmbush(battle, map, moving);
    if (ambush) {
      presentAmbushResult(ambush);
      return true;
    }
    if (usesAdventureStealth(map) ? (watcher && beginCombat(moving,watcher,true)) : detectNearby(moving)) return true;
    stairs = ypBalconyStep(map, previousSquare, moving);
    return Boolean(stairs);
    };
    exploreToken(battle, actor, x, y, map, explorationStop, {over});
    const move = battle.actionEvents?.findLast(event => event.id > seen && event.actor === actor.id && event.kind === 'move');
    // The rest of your own characters catch up, unless something stopped the one you moved.
    if (move && !move.interrupted && !stairs) {
      bringParty(actor, from, move.path, explorationStop);
      stairs = undefined;
    }
  }
  presentLedgeResult(takeLedgeResult(battle));
  if (!status && wasHidden && !condition(actor,'Hidden')) {
    status=exploringMovement(battle,actor) && battle.log.at(-1)!==previousLog
      ? battle.log.at(-1) : actor.name+' is no longer hidden.';
  }
  if (outsideCombat && !exploringMovement(battle,actor)) status = actor.name + " joins initiative.";
  if (stairs) return completeYpFloorTravel(actor, stairs, { walking: true });
  followKennelAllies(battle, map, actor);
  if (actor.hubSitting) {
    const table = HUB_TABLES.find((entry) => entry.id === actor.hubSitting);
    if (!table || actor.x !== table.x || actor.y !== table.y) delete actor.hubSitting;
  }
  room = regionAt(map, ...cellCenter(map, actor)) ?? null;
}

/**
 * Characters that are this player's to move as a group: the ones they claimed, the unclaimed ones they brought
 * from their own roster (a room only claims one for you), or any hero in a solo game.
 */
const ownsForTravel = actor => canControl(actor) &&
  (!table || (battle.controllers?.[actor.id] ? battle.controllers[actor.id] === controller : Boolean(importedCharacter(actor))));

const stayKey = () => 'wayfarer-stay-v1:' + (table?.id ?? 'local');
let stayingCache;
function stayingHeroes() {
  if (stayingCache?.key !== stayKey()) {
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(stayKey())) ?? []; } catch { /* storage unavailable */ }
    stayingCache = {key: stayKey(), ids: new Set(Array.isArray(ids) ? ids : [])};
  }
  return stayingCache.ids;
}
function toggleStaying(id) {
  const ids = stayingHeroes();
  if (!ids.delete(id)) ids.add(id);
  try { localStorage.setItem(stayKey(), JSON.stringify([...ids])); } catch { /* storage unavailable */ }
}
/** Party-strip toggles: only worth showing when you have at least two characters outside combat. */
function travelChoices() {
  if (battle.round) return null;
  const mine = battle.actors.filter(actor => actor.side === 'party' && !actor.summoner && !actor.homunculusOwner && !actor.loreholdOwner && ownsForTravel(actor));
  return mine.length > 1 ? new Map(mine.map(actor => [actor.id, stayingHeroes().has(actor.id)])) : null;
}

function bringParty(leader, from, trail, explorationStop) {
  const traps = new Set(visibleMarkers().filter(marker => marker.type === 'trap' && !marker.disarmed).map(marker => marker.x + ':' + marker.y));
  const burning = new Set([...(battle.spellZones ?? []).filter(zone => zone.rule?.effects?.some(block => block.damage?.length)).flatMap(zone => zone.cells ?? []),
    ...burningCells(battle, map.key)]);
  followParty(battle, map, leader, {
    from, trail, owns: ownsForTravel, staying: actor => stayingHeroes().has(actor.id),
    unsafe: cell => traps.has(cell.x + ':' + cell.y) || burning.has(cell.x + ':' + cell.y) || besideSleeper(battle, leader, cell),
    walk: (follower, spot) => {
      let stopped = false;
      exploreToken(battle, follower, spot.x, spot.y, map, (moving, previousSquare) => (stopped = explorationStop(moving, previousSquare)), {over: spot.over});
      return !stopped;
    },
  });
}

async function loadRoster(records, area) {
  const creatures = (await Promise.all(records.map((record) => rosterTokens(record)))).flat();
  for (const creature of creatures) add(creature, area);
  return creatures.length;
}

async function launchGame(hostOptions = null, characters = context.characters) {
  battle.spellRules=loadSpellRules();
  // ensureScene loads the Map Studio template first, then seeds any missing hub NPCs/props.
  await ensureScene();
  const entry = startingRegion(map);
  if (entry) room = entry;
  if (!battle.round && !battle.actors.some((actor) => actor.side === "party")) {
    for (const character of characters.slice(0, MAX_PARTY_SIZE)) {
      try { add(partyActor(character), entry, DEFAULT_PARTY_ID, null, hostOptions?.tavern?.landing); } catch (error) { log(battle, error.message); }
    }
  }
  // A DM's room can open empty: the players bring their characters with them.
  if (!battle.actors.some((actor) => actor.side === "party") && !battle.dm) {
    throw new Error("Import a character to start this adventure, or choose the practice yard.");
  }
  for (const actor of battle.actors.filter((entry) => entry.id.startsWith("party:"))) {
    const character = importedCharacter(actor);
    if (!character) continue;
    const imported = partyActor(character);
    if (characterSheetIsNewer(actor,character)) {
      refreshPartyToken(actor,character,imported);
      if (battle.sheets) battle.sheets[actor.id] = sharedSheet(character);
      continue;
    }
    syncClassResources(actor, imported);
    actor.spells = imported.spells;
    actor.slots ??= {};
    actor.saves ??= {};
    for (const [rank, slot] of Object.entries(imported.slots)) {
      const existing = actor.slots[rank];
      if (!existing) actor.slots[rank] = slot;
      else if (existing.maximum == null && !(existing.current > slot.maximum)) existing.maximum = slot.maximum;
    }
    actor.spellAbility ??= imported.spellAbility;
    if (!actor.wildShape) {
      actor.darkvision ??= imported.darkvision;
      actor.creatureType ??= imported.creatureType;
      actor.sleepImmune ??= imported.sleepImmune;
    }
    actor.spellDC ??= imported.spellDC;
    actor.spellAttack ??= imported.spellAttack;
    if (!actor.wildShape) {
      if (!actor.resist?.length) actor.resist = imported.resist;
      for (const [ability, save] of Object.entries(imported.saves)) actor.saves[ability] ??= save;
    }
  }
  const selected = battle.actors.find((actor) => actor.side === "party" && actor.id === selectedId && actorIsUp(actor)) ??
    preferredPartyActor() ??
    battle.actors.find((actor) => actor.side === "party" && actorIsUp(actor));
  selectedId = selected?.id ?? "";
  category = "move"; tool = "move"; status = ""; resetActionSelection();
  if (!battle.story) {
    discoverStory(battle, map, selected);
    revealStory(0);
  } else {
    storyToasts.remember(battle,adventureViewerParty());
  }
  if (!battle.round) battle.actors.filter((entry) => entry.side === "party").some(detectNearby);
  if (await advanceCombat() === false) return;
  rememberVision(battle, map);
  saveExplored(battle, map);
  if (hostOptions) { await hostTable(hostOptions); return; }
  preferredGame = { module: moduleId, map: map.key };
  try { localStorage.setItem(activeMapKey, JSON.stringify(preferredGame)); } catch { }
  saveBattle();
  location.hash = "game";
}

function refreshPartyToken(actor, character, sheet = partyActor(character)) {
  if(character.progressionRevision!=null)actor.progressionRevision=character.progressionRevision;
  const previousResources = actor.resources;
  syncClassResources(actor, sheet);
  updateEfaItems(battle,actor);
  if (actor.wildShape) return;
  actor.thundersmith=sheet.thundersmith ?? false;
  actor.feats = sheet.feats ?? [];
  actor.powerfulBuild = sheet.powerfulBuild;
  actor.hitDice = sheet.hitDice;
  if (character.sheetEdits?.size || actor.customSpecies || sheet.customSpecies || actor.creatureSize == null && sheet.creatureSize) {
    actor.creatureSize = sheet.creatureSize;
  }
  for (const key of ["name", "ac", "speed", "darkvision", "initiative", "dex", "strength", "ability", "saves", "resist", "level", "attacks", "spells", "spellDC", "spellAttack", "spellAbility", "sheetUpdatedAt", "equipmentRules", "speciesTraits", "customSpecies", "creatureType", "sleepImmune", "proficientSkills", "skillBonuses", "pixelSprite", "pixelPalette", "pixelArt", "frame"]) {
    actor[key] = sheet[key];
  }
  if (actor.thundersmith) applyThundersmith(actor,actor.thundersmith);
  if (Number.isFinite(sheet.swimSpeed) && sheet.swimSpeed > 0) actor.swimSpeed = sheet.swimSpeed;
  else delete actor.swimSpeed;
  if (Number.isFinite(sheet.flySpeed) && sheet.flySpeed > 0) actor.flySpeed = sheet.flySpeed;
  else delete actor.flySpeed;
  projectLevelOntoActor(actor, sheet);
  for (const [key,pool] of Object.entries(actor.resources ?? {})) {
    const previous = previousResources?.[key];
    if (previous && pool.maximum > previous.maximum) pool.current = remainingAfterIncrease(previous,pool);
  }
}

function selectRoom(region) {
  room = region ?? null;
  selectedCreature = 0;
  status = room ? String(room.entry?.name ?? room.id) : "No tagged room covers this square.";
}

async function selectModule(id, preferred) {
  const request = ++revision;
  pending = true;
  redraw();
  try {
    const loaded = moduleMapsOrBuiltin(id) ?? await moduleMaps(id);
    if (request !== revision) return;
    if (!loaded.length) throw new Error("This adventure has no supported square-grid maps in the attached archive.");
    moduleId = id;
    maps = loaded;
    const defaultMap = loaded.find((entry) => entry.key === preferred)
      ?? loaded.find((entry) => entry.sceneId === "hub:yawning-portal:first")
      ?? loaded.find((entry) => entry.id === "1ab" && !entry.title.includes("(Player)"))
      ?? loaded.find((entry) => entry.regions.length) ?? loaded[0];
    useMap(defaultMap);
    if (context.game) {
      selectedId = battle.actors.find((actor) => actor.side === "party" && actorIsUp(actor))?.id ?? "";
      tool = "move";
    }
  } catch (failure) {
    status = failure.message;
  } finally {
    if (request === revision) {
      pending = false;
      redraw();
    }
  }
}

function freeCell(region, actor, spawn = null) {
  const cells = region ? regionCells(map, region) : [];
  const allowed = ({ x, y }) => canStand(battle, actor, x, y, map);
  if (spawn) {
    const near = cellsNearSpawn(spawn, map, allowed);
    if (near) return near;
  }
  if(battle.round && actor.side==='party'){
    const allies=battle.actors.filter(other=>other.side==='party'&&sameParty(actor,other)&&occupies(other)&&(!battle.encounterParticipants?.length||battle.encounterParticipants.includes(other.id)));
    for(let radius=1;radius<=6;radius++)for(const ally of allies)for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
      const candidate={x:ally.x+dx,y:ally.y+dy};if(allowed(candidate)&&lineClear(battle,ally,candidate,map))return candidate;
    }
  }
  const mapped = cells.find(allowed);
  if (mapped) return mapped;
  for (let y = 0; y < map.rows; y++) {
    for (let x = 0; x < map.cols; x++) {
      if (allowed({ x, y })) return { x, y };
    }
  }
  throw new Error("The grid has no free squares.");
}

function add(actor, area = room, partyId = DEFAULT_PARTY_ID, spawnId = null, landing = null) {
  if(battle.actors.some(existing=>existing.id===actor.id))throw new Error("This character is already in the room.");
  if (actor.side === "party") {
    ensureParties(battle);
    const id = partyId || DEFAULT_PARTY_ID;
    if (!battle.parties.some(party => party.id === id) && canCreateParty(battle)) createParty(battle, partyLabel(id));
    if (partyFull(battle, id, table?.state?.room)) throw new Error(`${battle.parties.find(party => party.id === id)?.name || "This party"} already has ${partyRosterLimit(table?.state?.room)} characters.`);
    assignParty(actor, id);
  }
  const spawn = landing ? null : resolveSpawn(battle, spawnId);
  const { x, y } = freeCell(area, actor, landing ?? spawn);
  placeToken(battle, actor, x, y, map);
  actor.origin = areaKey(area);
  actor.sceneKey = map.key;
  if (spawn) actor.spawnId = spawn.id;
  battle.actors.push(actor);
  if (battle.round && actor.side==="party") joinNearbyCombat(battle,map,actor);
  if (battle.round && actor.side==="hostile") joinInitiative(battle,actor);
  selectedId = actor.id;
  tool = "move";
}

function spawnField(id = "play-spawn", selected = selectedSpawnId) {
  const spawns = spawnMarkers(battle);
  if (!spawns.length) return "";
  const arrival = defaultSpawn(battle);
  const defaultLabel = arrival ? `${arrival.name} (default)` : "Default entrance";
  return field("Spawn point", id, [
    option("", defaultLabel, !selected),
    ...spawns.map((marker) => option(marker.id, marker.name, marker.id === selected)),
  ]);
}

function spawnToolPanel() {
  const spawns = spawnMarkers(battle);
  return `<div class="spawn-tool-panel">
    ${input("Spawn name", "spawn-point-name", spawnNameDraft, "text", 'maxlength="40" placeholder="Party 1 start"')}
    <p class="play-hint">Click a square to place or rename a spawn marker. Characters can pick one when joining.</p>
    ${spawns.length ? `<ul class="spawn-point-list">${spawns.map((marker) => `<li>
      <strong>${escape(marker.name)}</strong>
      <span>@ ${marker.x + 1}, ${marker.y + 1}</span>
      <button type="button" class="button outline small" data-play="remove-spawn" data-id="${escape(marker.id)}">Remove</button>
    </li>`).join("")}</ul>` : '<p class="play-hint">No spawn points yet.</p>'}
  </div>`;
}

function canUseMapSquare(x, y) {
  if (!context.game || !fogActive() || tool === "wall" || tool === "door" || tool === "erase-wall") return true;
  if (category === 'flask') return true;
  if (hasExplored(viewerMemory(battle, map, table ? controller : null), x, y) || displayVision().has(keyAt(x, y))) return true;
  const actor = selectedActor();
  const choice = combatChoice === "" ? null : choices(actor)[Number(combatChoice)];
  if (category === "weapon" && hotbarSelection && choice?.mode === "weapon" && choice.usable) return true;
  if (category === "spell" && hotbarSelection && choice?.mode === "spell" && guessable(supportedSpell(choice.data.reference || choice.data.key))) return true;
  const effect = choice?.mode === "spell" && supportedSpell(choice.data.reference || choice.data.key);
  const rule = effect?.definition;
  if (category === "spell" && (effect?.area || effect?.cone || effect?.teleport ||
      rule && (rule.points || directional(rule) || needsEndpoint(formRule(rule,spellWallForm))))) return true;
  if (!(tool === "move" && ["move", "interact"].includes(category) && actor?.side === "party" && occupies(actor))) return false;
  if (!mapFloor(map, x, y, battle)) return false;
  // Always allow a single adjacent step so fog memory gaps cannot soft-lock a token.
  if (distanceFt(actor, { x, y }) <= 5) return true;
  // Outdoor hub street: roof cutaway paints unseen shingles as if they were walkable.
  // Keep street exploration moving within a short outdoor hop even after fog memory resets.
  if (isYpHub(map) && isYpOutdoorCell(map, actor.x, actor.y) && isYpOutdoorCell(map, x, y)
      && distanceFt(actor, { x, y }) <= 15) {
    return true;
  }
  return false;
}

/** Bring up a chest or pile's card, with what can be done to it. */
function lookAtTreasure(id) {
  interactionPosition = null;
  objectTarget = { type: 'treasure', id };
  bodyPlacement = '';
  category = 'interact';
  hotbarSelection = 'common:interact';
}

/** The unemptied chest on this square, when a click on it means "open that" and not "walk there". */
function chestClick(x, y) {
  if (!context.game || !["move", "interact"].includes(category) || tool !== "move") return null;
  const actor = selectedActor();
  if (!actor || !occupies(actor) || (fogActive() && !displayVision().has(keyAt(x, y)))) return null;
  return visibleMarkers().find(marker => marker.type === "treasure" && !marker.drop && !marker.looted && marker.x === x && marker.y === y) ?? null;
}

function checkCell(x, y, region, { step = false, pick = null } = {}) {
  if (root()?.querySelector("#grid-settings")?.open && (gridDraft || artFitDraft)) {
    status = artFitDraft && !gridDraft
      ? "Save the image placement so rooms stay lined up with your map."
      : "Save the grid alignment to use the adjusted squares.";
    return;
  }
  if (x < 0 || x >= map.cols || y < 0 || y >= map.rows) return;
  if (!canUseMapSquare(x, y)) { status = "Choose a square the party has seen."; return; }
  cursor = {x,y,movement:context.game&&tool==="move"&&["move","interact"].includes(category)};
  if (tool === "room") {
    selectRoom(region);
    const marker = visibleMarkers().find((entry) => entry.x === x && entry.y === y);
    if (marker) document.dispatchEvent(new CustomEvent("wayfarer:marker", { detail: marker }));
    return;
  }
  if (tool === "spawn") {
    const marker = createSpawnMarker(battle, {
      x,
      y,
      name: spawnNameDraft || root()?.querySelector("#spawn-point-name")?.value || "Spawn",
      origin: areaKey(region ?? room),
    });
    selectedSpawnId = marker.id;
    status = `Spawn “${marker.name}” set at ${x + 1}, ${y + 1}.`;
    return;
  }
  let token = tokenAt(x, y, pick, onlyMoving());
  // A big body's next square is often one it already covers: a step or a leap there is a move, not a click on itself.
  if ((step || category === 'jump') && token && token.id === selectedActor()?.id) token = undefined;
  if (tool === "move" && context.game) return checkGameCell(x, y, region, token, step, pick);
  if (tool === "move") {
    if (token) {
      if (battle.round) targetId = token.id;
      else selectedId = token.id;
    } else {
      const actor = selectedActor();
      if (!actor) throw new Error("Select a token to place first.");
      if (battle.round) requireControl(actor);
      moveToken(battle, actor, x, y, map);
    }
    status = token ? "Selected " + token.name + "." : "Square " + (x + 1) + ", " + (y + 1) + ".";
  } else {
    if (tool === "wall" && token) throw new Error("Move the token before blocking this square.");
    terrainAt(battle, x, y, tool);
    status = tool === "clear" ? "Terrain cleared." : tool === "wall" ? "Blocked square marked." : "Difficult terrain marked.";
  }
}

async function loadFile(file, name) {
  if (!file || pending) return;
  pending = true;
  status = "Reading 5etools archive…";
  redraw();
  try {
    const result = await attachArchive(file, name);
    lastAdventure = context.activeAdventure;
    await selectModule(context.newRoom ? roomDraft.adventure : context.activeAdventure || "LMoP");
    status = result.saved
      ? "5etools archive ready — spell tips can load full text from this ZIP."
      : "Archive loaded for this session. Browser storage is unavailable.";
  } catch (failure) {
    status = failure.message;
  } finally {
    pending = false;
    redraw();
  }
}

function sharedSheet(record) {
  const character = enrichCharacter(record);
  const fields = ["id", "name", "species", "characterClass", "level", "abilities", "skills", "items", "spells", "attacks", "proficiency", "passivePerception",
    "background", "alignment", "player", "rulesDetails", "classRules", "resources", "thundersmith", "homebrewFeatures", "homebrewSpecies"];
  const sheet = Object.fromEntries(fields.filter((key) => character[key] != null).map((key) => [key, character[key]]));
  sheet.build=Object.fromEntries(roomBuildFields.filter(key=>record[key]!=null).map(key=>[key,record[key]]));
  if (record.sheetUpdatedAt) sheet.editedAt=record.sheetUpdatedAt;
  const details = sheet.rulesDetails?.classDetails;
  if (details) {
    sheet.rulesDetails = {
      ...sheet.rulesDetails, classDetails: {
        ...details,
        classes: details.classes.map(({ subclasses, ...cls }) => cls),
        choices: details.choices.map(({ options, ...choice }) => choice),
      }
    };
  }
  return sheet;
}

function tableState() {
  const previous = table?.state ?? previewState;
  const alignment = savedGridAlignment(map,battle);
  const next = isYpHub(map) && previous?.currentMap
    ? commitHubFloorState(previous,map,battle,alignment)
    : commitRoomState(previous,map,battle,alignment);
  return upgradeRoomState(next,next.currentMap);
}

async function completeYpFloorTravel(climber, {travelActor: nextMap, landing, together, status: message}, { walking = false } = {}) {
  if (walking) {
    saveExplored(battle, map);
    tokenMotion.sync(table?.id ?? map.key, battle);
    paintBoard();
  }
  const previous = tableState();
  const finishWalk = walking && tokenMotion.remaining(climber.id);
  await Promise.all([
    ensureYpFloorScenery(previous, nextMap),
    finishWalk ? new Promise(resolve => setTimeout(resolve, finishWalk)) : undefined,
  ]);
  // Crossing between taverns, the characters you have following come too.
  const followers = together ? partyFollowers(battle, map, climber,
    { owns: ownsForTravel, staying: actor => stayingHeroes().has(actor.id) }) : [];
  let moved = travelActorFloor(previous, climber, nextMap, landing);
  for (const follower of followers) {
    try { moved = travelActorFloor(moved, follower, nextMap, landing); } catch { /* no room by the door */ }
  }
  const arrived = moved.battle.actors.find(actor => actor.id === climber.id);
  const destination = viewerFloorMap(moved, arrived);
  const active = clientFloorBattle(moved, destination);
  const board = ypFloorGeometry(destination, active);
  discoverStory(active, board, arrived);
  rememberVision(active, board);
  if (isWild(board)) for (const actor of active.actors) if (actor.side === 'party' && actor.sceneKey === board.key) noteVale(active, actor);
  status = message;
  return {floorTravel: commitHubFloorState(moved, board, active, moved.world.maps[board.key]?.alignment)};
}

/** A tavern still called after its building is headed by whichever building the viewer is in. */
function headerName() {
  const name = table?.state?.room?.name;
  if (!isYpHub(map) || !["Driftwood Tavern", "Yawning Portal"].includes(name)) return name;
  return isWild(map) ? map.title : hubName(map);
}

async function hostTable({ roomName, username, roomKind, hubSession, tavern } = {}) {
  const route = location.hash;
  pending = true;
  setTableMessage("Starting shared session…");
  showArrival("Setting the table", "Lighting the lamps…");
  try {
    rememberVision(battle, map);
    saveExplored(battle, map);
    const state = tableState();
    const kind = roomKind === "hub" || map.module === "YPHub" ? "hub" : "campaign";
    const adventureName = kind === "hub"
      ? hubName(map)
      : (context.adventures.find(entry => entry.id === map.module)?.name ?? map.title);
    state.room = {
      name: roomName || (kind === "hub" ? hubName(map) : map.title),
      adventure: map.module,
      adventureName,
      kind,
      ...(hubSession ? { hubSession } : {}),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    state.battle = structuredClone(state.battle);
    if (state.battle.dm) state.battle.dm = controller;
    if (roomName && !state.battle.dm) {
      const preferred = preferredCharacterId();
      const first = (preferred && state.battle.actors.find((actor) => actor.id === "party:" + preferred))
        ?? state.battle.actors.find((actor) => actor.side === "party");
      if (first) (state.battle.controllers ??= {})[first.id] = controller;
    }
    state.battle.sheets = Object.fromEntries(context.characters
      .filter(({ id }) => battle.actors.some((actor) => actor.id === "party:" + id))
      .map((character) => ["party:" + character.id, sharedSheet(character)]));
    const tokens = new Map();
    for (const actor of state.battle.actors) {
      const hash = partyTokenImage(actor);
      if (!hash) { delete actor.tokenImage; continue; }
      actor.tokenImage = hash;
      if (!tokens.has(hash)) tokens.set(hash, await localTokenBlob(hash));
    }
    if (location.hash !== route) return;
    const result = await createSession({ ...map, detectedGrid }, state, customArtwork, tokens, controller, undefined, kind === "hub" ? {
      freshHub: hubCreateMode === "fresh",
      testHub: hubCreateMode === "test",
    } : { private: Boolean(roomDraft.private) });
    rooms = rememberRoom(result.id, map, state);
    if (kind === "hub") rememberedHubSession(result.id);
    if (username) {
      rememberedUsername(username);
      // If joining is interrupted, the saved room link still lets the player finish joining.
      await syncSessionPlayers(result.id, controller, username).catch(() => null);
    }
    if (location.hash !== route) return;
    showInvitation = roomName ? null : result.id;
    if (tavern) openTavern(result.id,tavern.id);
    else location.hash = sessionHash(result.id);
    // Background: warm Map Studio template cache so stair climbs don't wait on the network.
    if (kind === "hub") {
      void Promise.all(
        [YP_CELLAR, YP_FIRST, YP_SECOND, YP_THIRD, YP_ROOF].map((key) => loadMapTemplate("YPHub", key).catch(() => null)),
      );
    }
  } catch (error) {
    dropArrival();
    if (location.hash === route) {
      const timedOut = error?.name === "TimeoutError" || /signal timed out|aborted|timeout/i.test(error?.message || "");
      setTableMessage(timedOut
        ? "Starting the tavern took too long. Check your connection and try again."
        : error.message);
      if (error.status === 401) {
        needsHostSignIn = true;
        redraw();
      }
    }
    if (roomName) throw error;
  } finally { pending = false; }
}

function setTableMessage(message) {
  tableMessage = message;
  const output = root()?.querySelector(".session-panel [role=status]");
  if (output) output.textContent = message;
}

let sentOff = "";
/** Everyone is ready: the banner, and a cheer from every hero who is going, before anyone takes the door. */
function sendParty(plan, actors = battle.actors) {
  if (sentOff === plan.id) return sendOffDone();
  sentOff = plan.id;
  const going = (plan.roster ?? []).filter(entry => !plan.staying?.includes(entry.id));
  const level = Math.max(1, Math.max(1, Math.round(going.reduce((sum, entry) => sum + entry.level, 0) / (going.length || 1))) + plan.step);
  const heroes = going.map(({id}) => ({id, name: actors.find(actor => actor.id === id)?.name ?? "Hero",
    face: root()?.querySelector('.game-party canvas[data-creature-portrait="' + CSS.escape(id) + '"]:not([hidden])')}));
  // Out of the way of the board, where they can all be seen.
  tavernTalk = null;
  redraw({soft:true});
  const done = showSendOff({key: plan.id, title: (DESTINATIONS[plan.theme] ?? DESTINATIONS.keep).name,
    detail: [DIFFICULTIES.find(entry => entry.step === plan.step)?.name,
      going.length + " level-" + level + (going.length === 1 ? " hero" : " heroes")].filter(Boolean).join(" · "), heroes});
  return done;
}

function followOpenedHubExpedition(connection,previous,next) {
  // A return or reload starts from a baseline. Only follow a newly opened plan.
  if (table!==connection || !previous || connection.followingExpedition || connection.openingExpedition) return;
  const owned = next.actors.filter(actor=>isPlayerCharacter(actor) && !actor.dead && next.controllers?.[actor.id]===controller);
  owned.sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId));
  const mine = owned.flatMap(actor=>hubExpeditionsForParty(next,actorPartyId(actor)).filter(entry=>!entry.staying?.includes(actor.id)));
  // The last Ready has only just landed: the floor is still being made while this plays.
  const readied = mine.find(entry=>entry?.step!=null && !Object.values(previous.story?.hubExpeditions ?? {}).some(old=>old.id===entry.id));
  if (readied) void sendParty(readied, next.actors);
  const plan = mine.find(entry=>
    entry?.openedAt && !Object.values(previous.story?.hubExpeditions ?? {}).some(old=>old.id===entry.id && old.openedAt));
  if (!plan) return;
  connection.followingExpedition=true;
  const username = rememberedUsername() || connection.player || "Adventurer";
  void retryRoomRequest(()=>readSession(plan.id)).then(async snapshot => {
    if (table!==connection) return;
    if (snapshot.state?.room?.hubSession!==connection.id ||
        !owned.some(actor=>snapshot.state.battle?.controllers?.[actor.id]===controller)) {
      throw new Error("The expedition does not match your party.");
    }
    await retryRoomRequest(()=>syncSessionPlayers(plan.id,controller,username));
    await sendOffDone();
    if (table!==connection) return;
    rememberedHubSession(connection.id);
    leaveTable();
    location.hash=sessionHash(plan.id);
  }).catch(() => {
    if (table!==connection) return;
    tableMessage=plan.step!=null?"Your delve is ready. Use Resume delve at the Driftwood board.":
      "Your expedition is ready. Use Party → Open your expedition to join.";
    redraw();
  }).finally(()=>{connection.followingExpedition=false;});
}

function applyTableState(connection, snapshot, { remote = false } = {}) {
  perfCount("applyState");
  const endApply = perfBegin("applyState");
  const priorBattle = connection.state?.battle;
  const priorArtworkKey = connection.state?.artworkMapKey;
  const turn = selectedActor()?.id;
  const round = battle.round;
  const storyBefore = connection.state ? storyVersion(battle) : 0;
  snapshot={...snapshot,state:normalizeRoomState(snapshot.state,snapshot.state.currentMap ?? map)};
  const incomingMap=snapshot.state.currentMap;
  const hub = incomingMap?.module === "YPHub";
  // Prefer an owned/selected actor before resolving the local floor view.
  const previewActors = snapshot.state.battle?.actors ?? [];
  let previewSelected = previewActors.find((actor) => actor.id === selectedId && actor.side === "party");
  const previewOwned = previewActors.find((actor) => actor.side === "party" && snapshot.state.battle.controllers?.[actor.id] === controller);
  if (!previewSelected || (table && snapshot.state.battle.controllers?.[previewSelected.id] && snapshot.state.battle.controllers[previewSelected.id] !== controller)) {
    previewSelected = previewOwned ?? previewActors.find((actor) => actor.side === "party") ?? null;
  }
  const viewerMap = hub
    ? viewerFloorMap(snapshot.state, previewSelected, moduleMapsOrBuiltin("YPHub") ?? maps)
    : incomingMap;
  const switchMap = viewerMap && viewerMap.key !== map.key;
  if (switchMap) screenNeedsFullRedraw = true;
  if (switchMap) {
    artworkRequest?.abort();
    camera?.destroy();
    camera = null;
    focusedGameMap = null;
    tokenMotion.reset();
    resetCombatPresentation();
    speechBubbles.clear();
    talkMarkers.clear();
    tokenHover.clear();
    map = structuredClone(viewerMap);
    art = hub ? cachedHubImageSync(map.asset || map.key) : null;
    roofArt = null; roofCutaway = false;
    sceneViewSignature = "";
    customArtwork = null;
    detectedGrid = map.detectedGrid;
    gridDraft = null;
    room = startingRegion(map);
    cursor = null;
    queuedMove = null;
    resetActionSelection();
    tool = "move";
    category = "move";
    const sceneAlign = snapshot.state.world?.maps?.[map.key]?.alignment ?? (map.key === incomingMap.key ? snapshot.state.alignment : null);
    if (map.sourceGrid) Object.assign(map, gridGeometry(map, sceneAlign ?? map.sourceGrid));
  } else if (!hub && incomingMap.key !== map.key) {
    // Non-hub: room currentMap still drives the shared board.
    screenNeedsFullRedraw = true;
    artworkRequest?.abort();
    camera?.destroy();
    camera = null;
    focusedGameMap = null;
    tokenMotion.reset();
    resetCombatPresentation();
    speechBubbles.clear();
    talkMarkers.clear();
    tokenHover.clear();
    map = structuredClone(incomingMap);
    art = null;
    roofArt = null; roofCutaway = false;
    sceneViewSignature = "";
    customArtwork = null;
    detectedGrid = map.detectedGrid;
    gridDraft = null;
    room = startingRegion(map);
    cursor = null;
    queuedMove = null;
    resetActionSelection();
    tool = "move";
    category = "move";
    if (map.sourceGrid) Object.assign(map, gridGeometry(map, snapshot.state.alignment ?? map.sourceGrid));
  }
  if (switchMap || priorBattle?.boutId) moduleId = map.module;
  if (priorBattle?.boutId && !snapshot.state.battle.boutId && !hub && !map.pixel) void loadArtwork(map);
  const wdmm = isDungeonOpening(map);
  const wdmmMapChanged = wdmm && (map.layoutVersion!==incomingMap.layoutVersion || map.roomContentVersion!==incomingMap.roomContentVersion ||
    !sameUndermountainGrid(map,incomingMap));
  if (wdmmMapChanged) {
    Object.assign(map,structuredClone(incomingMap));
    room = map.regions.find(region=>region.key===room?.key) ?? startingRegion(map);
    cursor = null;
    pathPreview = null;
  }
  setSpellRuleContext(snapshot.state.battle.spellRules ?? {});
  const sceneAlignment = snapshot.state.world?.maps?.[map.key]?.alignment ?? (map.key===incomingMap.key ? snapshot.state.alignment : null);
  const geometryChanged = wdmm ? wdmmMapChanged : JSON.stringify(map.printedGrid ?? null) !== JSON.stringify(sceneAlignment ?? null);
  if (geometryChanged) screenNeedsFullRedraw = true;
  connection.state = snapshot.state;maps=roomMapChoices(snapshot.state,maps);
  connection.revision = snapshot.revision;
  connection.online = true;
  // Full ledger for hub floors; hydrate this client's floor scenery when needed.
  if (hub) {
    battle = clientFloorBattle(snapshot.state, map);
    if (switchMap || geometryChanged) Object.assign(map,ypFloorGeometry(map,battle,sceneAlignment));
    if (switchMap) {
      tavernTalk = null;
      objectTarget = null; bodyPlacement = ""; featureTargetId = ""; interactionPosition = null;
      pendingInteract = null;
      selectedSpawnId = "";
      storyToasts.clear({immediate:true});
    }
  } else {
    battle = structuredClone(roomBattle(snapshot.state, map));
  }
  // Existing rooms predate the authored fog default: apply it when the scene has
  // not recorded the decision yet, so joining Cragmaw Hideout turns fog on.
  applySceneFogDefault(map, battle);
  // Frees anyone a finished fight left mired, blinded or stunned in a room saved before this was cleared.
  if (!battle.round) settleAfterFight(battle);
  for (const actor of battle.actors.filter((entry) => entry.side === "party" && !entry.classRules)) {
    const record = importedCharacter(actor) ?? battle.sheets?.[actor.id];
    if (!record) continue;
    try {
      const source = partyActor({ ...record, name: actor.name, ac: actor.ac, hp: actor.hp, maxHp: actor.maxHp, speed: String(actor.speed) });
      syncClassResources(actor, source);
      actor.feats ??= source.feats;
      actor.powerfulBuild ??= source.powerfulBuild;
      actor.hitDice ??= source.hitDice;
    } catch { }
  }
  for (const actor of battle.actors.filter(actor => actor.side === "party")) {
    migratePactResources(actor);
    migrateDruidResources(actor);
    migrateSubclassResources(actor);
    if (!actor.wildShape) {applyHestiasFury(actor);applyVernalbloom(actor);applyThundersmith(actor);syncItemSpells(actor);}
    if (!actor.sceneKey) actor.sceneKey = snapshot.state.currentMap?.key ?? map.key;
  }
  const ownedSheetChanges=snapshot.state.battle.actors.filter(actor=>{
    const sheet=snapshot.state.battle.sheets?.[actor.id],local=importedCharacter(actor);
    return local && ownsRoomSheet(actor,snapshot.state.battle) && sheet?.editedAt>(local.sheetUpdatedAt ?? 0);
  }).map(actor=>({actor,sheet:snapshot.state.battle.sheets[actor.id]}));
  if (ownedSheetChanges.length) document.dispatchEvent(new CustomEvent("wayfarer:shared-sheet-changes",{detail:ownedSheetChanges}));
  scheduleEconomySync(connection);
  announceTrades();
  if (geometryChanged && map.sourceGrid) {
    if (!hub) setAlignment(sceneAlignment ?? map.sourceGrid);
    gridDraft = null;
    cursor = null;
  }
  repairWallPlacement(map, battle);
  const owned = battle.actors.find(({ id }) => battle.controllers?.[id] === controller);
  // Prefer an already-owned token, then the player's default character, then any controllable party token.
  if (!battle.actors.some(actor => actor.id === selectedId && canControl(actor))) {
    selectedId = owned?.id ?? preferredPartyActor()?.id ?? battle.actors.find(actor => actorIsUp(actor) && canControl(actor))?.id ?? "";
  }
  if(connection.chronicleAt && !connection.chronicleShown && connection.state.room?.kind!=='hub' && !hub){
    connection.chronicleShown=true;
    chronicleOffer=compileSessionChronicle(battle,map,{partyId:adventureViewerParty()});
  }
  void syncViewerArtwork();
  // Remote catch-up: mark existing journal entries seen. Live discoveries still toast via revealStory.
  if (storyBefore === 0) {
    storyToasts.remember(battle,adventureViewerParty());
    // Hub → campaign depart stashes keys so arrival toasts still fire after the session switch.
    try {
      const keys = JSON.parse(sessionStorage.getItem("wayfarer-arrival-story") || "[]");
      sessionStorage.removeItem("wayfarer-arrival-story");
      if (Array.isArray(keys)) {
        for (const key of keys) {
          const entry = battle.story?.discoveries?.find((item) => item.key === key);
          if (entry) storyToasts.show(entry, { force: true });
        }
      }
      const notice = JSON.parse(sessionStorage.getItem("wayfarer-ambush-notice") || "null");
      sessionStorage.removeItem("wayfarer-ambush-notice");
      if (notice?.key) storyToasts.show(notice, { force: true, duration: 11000 });
    } catch { /* ignore */ }
  } else if (storyBefore > 0 || !showInvitation) revealStory(storyBefore);
  if (turn !== selectedActor()?.id || round !== battle.round) {
    resetActionSelection();
    category = "move";
  }
  // An ally acting elsewhere should not wipe a local aim or error. Only clear it
  // when the turn changed or the target it referred to is gone.
  const targetActor = targetId ? battle.actors.find((actor) => actor.id === targetId) : null;
  if (!remote || turn !== selectedActor()?.id || round !== battle.round || (targetId && (!targetActor || targetActor.dead))) {
    pathPreview = null; pendingSquare = null; previewMessage = "";
  }
  queueCombatVictory(round);
  if (hub) followOpenedHubExpedition(connection,priorBattle,snapshot.state.battle);
  else {
    const sharedArtwork = snapshot.state.artworkMapKey === map.key;
    const templateChanged = isDungeonOpening(map) && !sharedArtwork && priorBattle?.templateArtworkId !== battle.templateArtworkId;
    const sharedArtworkChanged = (priorArtworkKey === map.key) !== sharedArtwork;
    if ((!priorBattle || switchMap || templateChanged || sharedArtworkChanged) &&
        (map.asset || map.playerAsset || sharedArtwork || templateChanged)) {
      loadArtwork(map,null,sharedArtwork ? artworkURL(connection.id) : null);
    }
  }
  endApply();
}

function scheduleTablePoll(connection) {
  clearTimeout(connection.timer);
  // Live WebSocket owns updates while connected; HTTP poll is fallback only.
  if (connection.live?.connected) return;
  const waitingForRoll = connection.state?.battle?.playerInspiration || connection.state?.battle?.enemyInspiration || connection.state?.battle?.lootRolls?.length;
  const interval = waitingForRoll ? 1500 : document.hidden ? (connection.state?.battle?.round ? 5000 : 15000) : connection.state?.battle?.round ? 1500 : 5000;
  connection.timer = setTimeout(() => pollTable(connection), Math.max(interval,(connection.storageRetryAt ?? 0)-Date.now()));
}

function schedulePlayerPoll(connection) {
  clearTimeout(connection.playerTimer);
  if (connection.live?.connected) return;
  connection.playerTimer = setTimeout(() => pollPlayers(connection), Math.max(document.hidden ? 20000 : 12000,(connection.storageRetryAt ?? 0)-Date.now()));
}

async function pollTable(connection) {
  if (table !== connection || connection.reading) return;
  clearTimeout(connection.timer);
  if (connection.live?.connected) return;
  connection.reading = true;
  try {
    if (connection.writing) return;
    const snapshot = await readSession(connection.id, connection.revision);
    if (table !== connection) return;
    if (connection.writing || camera?.gesturing()) {
      if (snapshot && snapshot.revision > connection.revision) {
        if (!connection.writing && camera?.gesturing() && canApplyDuringGesture(snapshot)) {
          connection.chromeDirty = true;
          applyTableState(connection, snapshot, { remote: true });
          scheduleBoardPaint();
        } else queueRemoteTableState(connection, snapshot);
      }
      return;
    }
    if (snapshot && snapshot.revision > connection.revision) {
      applyTableState(connection, snapshot, { remote: true });
      tableMessage = "";
      scheduleSoftRedraw();
    } else if (!connection.online) {
      connection.online = true;
      setTableMessage("Connected");
      if (enemyTurnPending(battle)) scheduleSoftRedraw();
    }
  } catch (error) {
    if (error.status === 404 && table === connection) { rooms = forgetRoom(connection.id); roomsError = 'This adventure room was deleted.'; location.hash = '#play'; return; }
    if (table === connection) {
      connection.online = false;
      if (error.code === "database-quota") {
        connection.storageRetryAt = Date.now()+60000;
        setTableMessage(error.message);
      } else setTableMessage("Connection lost. Reconnecting…");
    }
  } finally {
    connection.reading = false;
    if (table === connection) scheduleTablePoll(connection);
  }
}

async function pollPlayers(connection) {
  if (table !== connection || connection.readingPlayers || !connection.state) return;
  clearTimeout(connection.playerTimer);
  if (connection.live?.connected) return;
  connection.readingPlayers = true;
  try {
    const result = await syncSessionPlayers(connection.id, controller);
    if (table !== connection) return;
    const playersChanged = JSON.stringify(result.players) !== JSON.stringify(connection.players) || Boolean(result.canKick)!==connection.canKick ||
      Boolean(result.private)!==Boolean(connection.private) || Boolean(result.tavernPrivate)!==Boolean(connection.tavernPrivate);
    connection.players = result.players;
    connection.canKick = Boolean(result.canKick);
    connection.private = Boolean(result.private);
    connection.tavernPrivate = Boolean(result.tavernPrivate);
    if (playersChanged && !connection.writing && !camera?.gesturing()) scheduleSoftRedraw();
    // Away players temporarily lose claims so anyone else can Claim — or combat auto-skips.
    releaseOfflineClaims(connection, result.players);
  } catch (error) {
    if (error.code === "removed") { sentAway(connection); return; }
    if (error.code === "database-quota") connection.storageRetryAt = Date.now()+60000;
    // A failed heartbeat leaves the last visible roster in place until the next poll.
  } finally {
    connection.readingPlayers = false;
    if (table === connection) schedulePlayerPoll(connection);
  }
}

function ingestLiveSnapshot(connection, snapshot) {
  if (table !== connection || !(snapshot?.revision > connection.revision) || !snapshot.state) return "ignored";
  if (snapshot.state.battle.pausedAt !== connection.state?.battle?.pausedAt) {
    connection.pendingRemote = null;
    delete connection.queuedEndTurn;
    queuedMove = null;
    clearPendingStrike();
    clearTacticalInput();
    applyTableState(connection,snapshot,{remote:true});
    scheduleSoftRedraw();
    return "applied";
  }
  if (connection.writing || camera?.gesturing()) {
    if (isYpHub(map)) followOpenedHubExpedition(connection, connection.state?.battle, snapshot.state.battle);
    if (!connection.writing && camera?.gesturing() && canApplyDuringGesture(snapshot)) {
      connection.chromeDirty = true;
      applyTableState(connection, snapshot, { remote: true });
      scheduleBoardPaint();
      return "applied";
    }
    queueRemoteTableState(connection, snapshot);
    // While a command save is in flight, a newer committed snapshot clears local prediction.
    if (connection.writing && enemyResolution?.connection!==connection && connection.pendingCommand && snapshot.revision > connection.revision) {
      applyTableState(connection, snapshot, { remote: true });
      // The soft redraw repaints the board itself; a second board paint would double this revision.
      scheduleSoftRedraw();
      return "applied";
    }
    return "queued";
  }
  connection.pendingRemote = null;
  applyTableState(connection, snapshot, { remote: true });
  tableMessage = "";
  connection.online = true;
  scheduleSoftRedraw();
  return "applied";
}

function queueLivePatch(connection, patch) {
  const pending = connection.pendingPatches ??= [];
  if (pending.some((entry) => entry.toRevision === patch.toRevision)) return;
  pending.push(patch);
  pending.sort((a, b) => a.fromRevision - b.fromRevision || a.toRevision - b.toRevision);
  while (pending.length > 32) pending.shift();
}

function replayLivePatches(connection) {
  const pending = connection.pendingPatches;
  if (!pending?.length || !connection.state) return;
  while (pending.length) {
    const next = pending[0];
    if (next.toRevision <= connection.revision) {
      pending.shift();
      continue;
    }
    if (next.fromRevision > connection.revision) break;
    if (next.fromRevision < connection.revision) {
      pending.shift();
      continue;
    }
    pending.shift();
    const state = applyStatePatch(structuredClone(connection.state), next);
    if (!state) {
      void recoverLiveSnapshot(connection);
      return;
    }
    ingestLiveSnapshot(connection, {
      revision: next.toRevision,
      state,
      map: state.currentMap,
      hasArtwork: next.hasArtwork,
    });
  }
  if (pending.some((entry) => entry.fromRevision > connection.revision)) {
    void recoverLiveSnapshot(connection);
  }
}

async function recoverLiveSnapshot(connection) {
  if (table !== connection) return;
  // A second gap during an in-flight recovery must not be dropped — queue another fetch.
  if (connection.patchRecovering) {
    connection.patchRecoveryNeeded = true;
    return;
  }
  // A recovered snapshot is already waiting for the local save/gesture to finish.
  if (connection.pendingRemote?.revision > connection.revision && (connection.writing || camera?.gesturing())) {
    return;
  }
  connection.patchRecovering = true;
  perfCount("patchRecovery");
  try {
    do {
      connection.patchRecoveryNeeded = false;
      try {
        const snapshot = await readSession(connection.id);
        if (table !== connection) return;
        let ingested = "ignored";
        if (snapshot?.revision > connection.revision) {
          ingested = ingestLiveSnapshot(connection, {
            revision: snapshot.revision,
            state: snapshot.state,
            map: snapshot.map || snapshot.state.currentMap,
            hasArtwork: snapshot.hasArtwork,
          });
        }
        if (ingested === "queued") {
          // Wait for flushPendingTableState before deciding another fetch is needed.
          connection.patchRecoveryNeeded = false;
          break;
        }
        replayLivePatches(connection);
      } catch {
        // Keep buffered patches; the next notify or poll can recover.
      }
    } while (table === connection && connection.patchRecoveryNeeded);
  } finally {
    if (table === connection) {
      connection.patchRecovering = false;
      if (connection.patchRecoveryNeeded) void recoverLiveSnapshot(connection);
    }
  }
}

function ingestLivePatch(connection, patch) {
  if (table !== connection || !patch || !Number.isSafeInteger(patch.fromRevision) || !Number.isSafeInteger(patch.toRevision)) return;
  if (patch.toRevision <= connection.revision) return;
  if (!connection.state || patch.fromRevision > connection.revision) {
    queueLivePatch(connection, patch);
    void recoverLiveSnapshot(connection);
    return;
  }
  if (patch.fromRevision < connection.revision) return;
  const state = applyStatePatch(structuredClone(connection.state), patch);
  if (!state) {
    queueLivePatch(connection, patch);
    void recoverLiveSnapshot(connection);
    return;
  }
  ingestLiveSnapshot(connection, {
    revision: patch.toRevision,
    state,
    map: state.currentMap,
    hasArtwork: patch.hasArtwork,
  });
  replayLivePatches(connection);
}

function startSessionLive(connection) {
  connection.live?.close();
  connection.live = connectSessionLive({
    sessionId: connection.id,
    controller,
    onState(msg) {
      if (table !== connection || !(msg.revision > connection.revision) || !msg.state) return;
      connection.pendingPatches = [];
      ingestLiveSnapshot(connection, {
        revision: msg.revision,
        state: msg.state,
        map: msg.map || msg.state.currentMap,
        hasArtwork: msg.hasArtwork,
      });
      replayLivePatches(connection);
    },
    onPatch(msg) {
      ingestLivePatch(connection, msg);
    },
    onPlayers(players) {
      if (table !== connection || !Array.isArray(players)) return;
      // The host removed us: the roster no longer lists a seat that was there.
      if (connection.player && connection.players?.some(entry => entry.id === controller) && !players.some(entry => entry.id === controller)) { sentAway(connection); return; }
      const playersChanged = JSON.stringify(players) !== JSON.stringify(connection.players);
      connection.players = players;
      if (playersChanged && !connection.writing && !camera?.gesturing()) scheduleSoftRedraw();
      releaseOfflineClaims(connection, players);
    },
    onVoice(msg) {
      connection.voice?.applyLiveVoice?.(msg);
    },
    onChat(messages) {
      connection.chat?.applyLiveChat?.(messages);
    },
    onTactical(message) {
      if (table!==connection) return;
      if (message.type==='tactical-view') {
        if (message.reconnect) { startSessionLive(connection); return; }
        connection.relayScope=message.scope;
        if (message.scope?.actorId!==tacticalViewer()?.actorId) connection.tacticalActor=undefined;
        if (context?.game && camera) scheduleBoardPaint();
        return;
      }
      if (message.type==='emote') {
        const viewer=tacticalViewer();
        // My own comes back from the room, and is already up.
        if (message.by!==controller && viewer && tacticalScopeKey(message)===tacticalScopeKey(viewer)) showEmote(message.actorId,message.emote);
        return;
      }
      if (message.type==='pet') {
        const viewer=tacticalViewer();
        if (message.by!==controller && viewer && tacticalScopeKey(message)===tacticalScopeKey(viewer)) showPet(message.actorId,message.herd,message.n);
        return;
      }
      if (tacticalOverlays.receive(message)) scheduleTacticalPaint();
    },
    onStatus(value) {
      connection.liveStatus = value;
      if (table !== connection) return;
      if (value === "open") {
        connection.tacticalActor=undefined;
        if (context?.game && camera) scheduleBoardPaint();
        connection.online = true;
        clearTimeout(connection.timer);
        clearTimeout(connection.playerTimer);
      } else if (value === "closed" || value === "error") {
        connection.relayScope=null;
        sentIntent=null;
        clearAllyAim();
        tacticalOverlays.clear();
        pingPoint=null;
        if (context?.game && camera) scheduleBoardPaint();
        // Resume slowed HTTP polls until the socket reconnects.
        scheduleTablePoll(connection);
        schedulePlayerPoll(connection);
        connection.chat?.refresh();
      }
    },
  });
  connection.voice?.attachLive?.(connection.live);
  connection.chat?.attachLive?.(connection.live);
}

/** A delve that is over has nothing left in it, so opening its room again leads home to the tavern.
    The results are saved there first, as the Return button does; they show in the tavern too. */
async function leaveFinishedDelve(connection,{state,revision}) {
  const hubId=state?.room?.hubSession;
  if (!hubId || state.room.adventure!=="Delve" || !delveResult(state.battle) || connection.sheetActor) return false;
  // A new hero made for a fallen one comes back through this room.
  try { if (sessionStorage.getItem("wayfarer-replacement-return")?.includes(connection.id)) return false; } catch { /* storage unavailable */ }
  // Should the tavern not take it, stay: the finished delve still has its own way home.
  try { await syncHubFromCampaign(hubId,connection.id,state,revision); } catch { return false; }
  if (table!==connection) return true;
  leaveTable();
  // Replaced, so Back doesn't lead into the delve again.
  location.replace(sessionHash(hubId));
  return true;
}

async function connectTable(connection, username) {
  if (connection.joining) return;
  connection.joining = true;
  if (username !== undefined) connection.usernameDraft = username;
  connection.error = false;
  tableMessage = "";
  redraw();
  try {
    // A newly signed-in browser still carries its guest id until this settles; asking
    // the room with it is refused ("Reload Wayfarer…") just before the page reloads.
    await accountSettled();
    if (table !== connection) return;
    const entry = await retryRoomRequest(()=>syncSessionPlayers(connection.id,controller,username,{join:true}));
    if (table !== connection) return;
    if (!entry.player) {
      connection.needsUsername = true;
      return;
    }
    connection.player = entry.player;
    connection.players = entry.players;
    connection.canKick = Boolean(entry.canKick);
    connection.private = Boolean(entry.private);
    connection.tavernPrivate = Boolean(entry.tavernPrivate);
    connection.needsUsername = false;
    rememberedUsername(entry.player);
    const original = await retryRoomRequest(()=>readSession(connection.id));
    if (table !== connection) return;
    if (await leaveFinishedDelve(connection,original) || table !== connection) return;
    let snapshot = await upgradeOpenedRoom(original,
      (revision, state) => writeSession(connection.id, revision, state),
      () => table === connection,
      entry => loadMapTemplateEntry(entry.module,entry.key,{refresh:true,publishedOnly:true}));
    if (table !== connection) return;
    let tavernActor = "", tavernStatus = "";
    if (isYpHub(snapshot.state.currentMap ?? snapshot.map)) {
      const entrance=tavernEntrance(connection.tavern);
      for (let attempt=0;attempt<2;attempt++) {
        let draft = structuredClone(normalizeRoomState(snapshot.state,snapshot.map));
        if (entrance) {
          tavernActor = tavernStatus = "";
          try {
            await ensureYpFloorScenery(draft,entrance.map);
            const arrived=enterSavedTavern(draft,entrance,controller,"party:"+preferredCharacterId());
            draft=arrived.state;tavernActor=arrived.actorId;
          } catch (error) { tavernStatus=error.message; }
        }
        const owned = draft.battle.actors.find(actor=>actor.id===tavernActor)
          ?? draft.battle.actors.find(actor=>draft.battle.controllers?.[actor.id]===controller)
          ?? draft.battle.actors.find(actor=>actor.side==="party");
        const floor = viewerFloorMap(draft,owned,moduleMapsOrBuiltin("YPHub"));
        if (floor.key!==entrance?.map.key) await ensureYpFloorScenery(draft,floor);
        if (table !== connection || JSON.stringify(draft)===JSON.stringify(snapshot.state)) break;
        const result = await retryRoomRequest(()=>writeSession(connection.id,snapshot.revision,draft,controller));
        if (!result.state) { snapshot={...snapshot,state:draft,revision:result.revision}; break; }
        snapshot={...snapshot,...result};
      }
      if (tavernActor && !tavernStatus) {
        const arrived=snapshot.state.battle.actors.find(actor=>actor.id===tavernActor);
        if ((arrived?.sceneKey??snapshot.state.currentMap?.key)!==entrance.map.key) {
          tavernStatus="The tavern changed while you were joining. Choose the entrance again from Taverns.";
        }
      }
    }
    connection.tavern=null;
    if (table !== connection) return;
    map=snapshot.state.currentMap ?? snapshot.map;maps=[map];if(snapshot.hasArtwork && !snapshot.state.artworkMapKey)snapshot.state.artworkMapKey=map.key;
    detectedGrid = map.detectedGrid;
    art = null; artworkNote = ""; customArtwork = null; gridDraft = null;
    storyOpen = false;
    connection.chronicleAt=chroniclePending(original.state,Date.now(),Number(localStorage.getItem('wayfarer-chronicle:'+controller+':'+connection.id))) ? original.state.room.updatedAt : null;
    selectedId = tavernActor; tool = "move"; category = "move"; status = tavernStatus; room = null; cursor = null;
    resetActionSelection();
    applyTableState(connection, snapshot);
    connection.chat ??= createGameChat(connection.id, controller);
    connection.voice ??= createSpatialVoice(connection.id, controller);
    recentSession(connection.id);
    if (connection.state.room?.kind === "hub" || map.module === "YPHub") rememberedHubSession(connection.id);
    rooms = rememberRoom(connection.id, map, connection.state);
    tableOpen = showInvitation === connection.id;
    showInvitation = null;
    // Hub: syncViewerArtwork already chose floor vs roof. A second floor fetch would finish later and steal the roof.
    if (isYpHub(map)) prefetchHubArtwork();
    void loadRoomMaps(connection);
    startSessionLive(connection);
    // Fallback polls stay armed only while the live socket is down.
    scheduleTablePoll(connection);
    schedulePlayerPoll(connection);
  } catch (failure) {
    if (table !== connection) return;
    if (failure.code === "removed") { sentAway(connection); return; }
    if (failure.status === 404) { rooms = forgetRoom(connection.id); roomsError = 'This adventure room is no longer available.'; location.hash = '#play'; return; }
    tableMessage = failure.message;
    connection.error = true;
  } finally {
    connection.joining = false;
    if (table === connection) {
      redraw();
      openInvitedSheet(connection);
    }
  }
}

function openInvitedSheet(connection) {
  if (!connection.state || !connection.sheetActor) return;
  const actor=currentRoomSheet(connection.sheetActor);
  connection.sheetActor="";
  if (actor && isPlayerCharacter(actor)) {
    document.dispatchEvent(new CustomEvent("wayfarer:inspect",{detail:actor}));
  } else {
    status="That character sheet is no longer in this room.";
    redraw({soft:true});
  }
}

/** The host sent this player away: forget the room and say why on the room list. */
function sentAway(connection) {
  if (table !== connection) return;
  rooms = forgetRoom(connection.id);
  roomsError = "The host removed you from that room.";
  leaveTable();
  location.hash = "#play";
}

function clearRoomPresentation() {
  floatingPanels.mount(null);
  localChat?.unmount();
  clearInterval(turnTimer);
  turnTimer=lastTurnTimeout=undefined;
  clearTimeout(lootTimer);
  clearTimeout(lootAwardTimer);
  clearTimeout(revealHudTimer);
  lootTimer=lootAwardTimer=revealHudTimer=0;
  lootSeen.clear();
  announcedTrades.clear();
  tradeDraft=null;
  tavernTalk=null;
  cancelAnimationFrame(softRedrawFrame);
  cancelAnimationFrame(boardPaintFrame);
  softRedrawFrame=boardPaintFrame=0;
}

function leaveTable() {
  clearTacticalInput();
  tacticalOverlays.clear();
  cancelAnimationFrame(tacticalFrame);
  tacticalFrame=0;
  if (!table) return;
  clearRoomPresentation();
  pendingCombatVictory=null;
  const connection = table;
  chronicleOffer=null;shopOpen=false;lockerOpen=null;
  clearTimeout(connection.timer);
  clearTimeout(connection.playerTimer);
  connection.pendingRemote = null;
  connection.pendingPatches = [];
  connection.patchRecovering = false;
  connection.patchRecoveryNeeded = false;
  clearCombatTurnCue();
  // Drop the active table before closing the socket so onStatus("closed") cannot reschedule polls
  // against a session we already left (those polls + redraws fight the desk after Rooms).
  table = null;
  connection.live?.close();
  connection.live = null;
  connection.chat?.destroy();
  void connection.voice?.destroy();
  artworkRequest?.abort();
  artworkRequest = null;
  ({ map, battle, maps, moduleId, art, artworkNote, customArtwork, detectedGrid, room, selectedId, tool } = connection.solo);
  roofArt = null; roofCutaway = false;
  sceneViewSignature = "";
  lastPortraitClick = null;
  tableOpen = false;
  tableMessage = "";
  status = "";
  resetActionSelection();
  camera?.destroy();
  camera = null;
  releasePixelBoard();
}

export function showPlay(data) {
  const previousContext=context;
  context = data;
  if (!data?.game) {
    restOpen=false; restDraft=undefined;
    clearRoomPresentation();
    camera?.destroy();
    camera=null;
    releasePixelBoard();
    syncSummary(null);
  }
  if (data?.game && combatCues.diceEnabled) warmDiceRenderer();
  if (!data?.game) {syncRecoveryPolicy(null);clearTimeout(lightTimer);lightTimer=null;boardEffects.sync(null,null);setSoundtrack(null);} document.title = defaultPageTitle;
  if (!data?.game) turnNudge.update(null);
  if (!data?.game) { tableScreen.sync(null); playerSheet.sync(null); }
  if (!data?.game) { pendingCombatVictory=null; tokenMotion.reset(); queuedMove = null; wallEditor.setMode(""); }
  if (!data?.game) focusedGameMap = null;
  if (!data?.sessionRoute) leaveTable();
  if (!data) {
    dropArrival();
    tokenHover.clear();
    resetCombatPresentation();
    speechBubbles.clear();
    talkMarkers.clear();
    storyToasts.mount(null);
    // Body-mounted FX can outlive #play-mount and cover the desk until a hard refresh.
    for (const node of document.querySelectorAll(
      ".dice-theatre, .voice-speaking-hud, .chat-toast-hud, .story-toast-hud, .combat-victory-hud, .combat-turn-hud, .speech-bubble-layer, .talk-marker-layer, .token-name-tooltip"
    )) {
      try { node.remove(); } catch { /* ignore */ }
    }
    return;
  }
  if (!battle) useMap(previewState?.currentMap ?? trainingMap);
  const opening = data.game && !data.sessionRoute && openingBoardView();
  if (opening && map.key !== opening.map.key) useMap(opening.map);
  if (data.sessionRoute) {
    const id = sessionCode(data.sessionRoute);
    const sheetActor=sheetInviteActor(data.sessionRoute);
    if (table?.id === id) {
      if (data.sessionRoute!==previousContext?.sessionRoute) table.sheetActor=sheetActor;
      redraw();
      openInvitedSheet(table);
      return;
    }
    leaveTable();
    revision++;
    pending = false;
    artworkRequest?.abort();
    camera?.destroy();
    camera = null;
    releasePixelBoard();
    const tavern=requestedTavernEntry?.id===id ? requestedTavernEntry.destination : null;
    requestedTavernEntry=null;
    table = { id, tavern, sheetActor, solo: { map, battle,maps,moduleId, art, artworkNote, customArtwork, detectedGrid, room, selectedId, tool } };
    if (id) connectTable(table);
    else { tableMessage = "Check the session link and try again."; redraw(); }
    return;
  }
  if (data.hubEntry) {
    if (!previousContext?.hubEntry) {
      hubCreateMode = null;
      void refreshRooms();
      Object.assign(roomDraft, { name: "", prepared: false, party: null, adventure: "YPHub" });
      status = "";
      tableMessage = "";
    }
    redraw();
    return;
  }
  if(data.newRoom){
    if(!previousContext?.newRoom||previousContext.roomAdventure!==data.roomAdventure){
      Object.assign(roomDraft,{name:'',prepared:false,party:null,adventure:data.roomAdventure==="YPHub"?"training":(data.roomAdventure??data.activeAdventure??'training')});
      status='';
      // Coming from the builder's Run button: that dungeon, with you as its DM.
      const painted=roomDraft.adventure===CUSTOM && sessionStorage.getItem('wayfarer-run-dungeon');
      if(roomDraft.adventure===CUSTOM)roomDraft.dm=true;
      if(isBuiltinModule(roomDraft.adventure)||hasArchive())void selectModule(roomDraft.adventure,painted?'custom-'+painted:undefined);
    }
    redraw();
    return;
  }
  if (!data.game) { rooms = knownRooms(); refreshRooms(); }
  if (data.game && reconcileCharacterSheets({dryRun:true})) {
    void Promise.allSettled([loadCharacterRules(),loadRules()]).then(() => {
      if (context?.game && !table && reconcileCharacterSheets()) { saveBattle(); redraw(); }
    });
  }
  redraw();
  if (hasArchive() && lastAdventure !== context.activeAdventure) {
    lastAdventure = context.activeAdventure;
    const preferred = context.game ? preferredGame : null;
    selectModule(preferred?.module || context.activeAdventure || "LMoP", preferred?.map);
  }
}

document.addEventListener("wayfarer:spell-entries", () => {
  if (context?.game && root()?.isConnected) redraw();
});
document.addEventListener("wayfarer:archive", () => {
  if (context?.game && root()?.isConnected) redraw();
  if (root() && !pending && context && !table) {
    const preferred = context.game ? preferredGame : null;
    if(context.newRoom){void selectModule(roomDraft.adventure);return;}
    lastAdventure = context.activeAdventure;
    selectModule(preferred?.module || context.activeAdventure || "LMoP", preferred?.map);
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && table?.state) {
    if (table.live?.connected) {
      table.live.send?.({ type: "heartbeat" });
      table.chat?.refresh();
      return;
    }
    pollTable(table);
    pollPlayers(table);
    table.chat?.refresh();
  }
});

// A DM's table goes a roll at a time: each one waits for the DM's say before the game moves on.
let rollHold="",sharedRoll=null;
const pacedRolls = () => dmRun(battle) && battle.dmPace!==false;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Write the held roll into the room, waiting out any save that is already on its way. */
async function shareHold(connection, change) {
  for (let tries = 0; tries < 40 && table === connection;) {
    // A paused room takes no writes; this one goes in when play resumes.
    if (!battle.pausedAt) {
      if (!connection.writing && await interact(change, {cosmetic:true, quietError:true})) return true;
      tries++;
    }
    await pause(200);
  }
  return false;
}

/** The held roll's dice as they stand, for the 3D dice on the board. */
function heldDice(hold, now) {
  const d20 = hold.kind === 'd20', roller = hold.roller ?? hold.by;
  let dice, total, kept;
  if (d20) {
    const values = now.mode === 'normal' ? [now.dice[0]] : now.dice;
    kept = now.mode === 'advantage' ? Math.max(...values) : Math.min(...values);
    total = kept + (hold.modifier ?? 0);
    const used = values.indexOf(kept);
    dice = values.map((value, index) => ({faces:20, value, sign:1, discarded:index !== used}));
  } else {
    // A number the DM chose by hand leaves the dice lying as they fell.
    dice = hold.dice.map((die, index) => ({faces:die.faces, sign:die.sign, value:now.values?.[index] ?? die.value}));
    total = now.total;
  }
  return {name:hold.who, action:hold.action || hold.label, actor:roller,
    side:battle.actors.find(actor => actor.id === roller)?.side,
    rolls:[{label:hold.label, dice, total, kept, breakdown:'', diceActor:roller}]};
}

/**
 * A held roll on this screen: its dice land on the board, then the card comes up with whatever anyone can do about
 * it. `current` reads the shared copy of the hold, and `write` changes it.
 */
function presentHold(hold, {dm, current, write, onGiveUp}) {
  let now = current().now ?? asRolled(hold), dice = combatCues.showDice(heldDice(hold, now)), card = null, closed = false, done;
  const answer = new Promise(resolve => { done = resolve; });
  const show = next => {
    const faces = value => JSON.stringify(heldDice(hold, value).rolls[0].dice);
    const same = faces(next) === faces(now);
    now = next;
    if (same) return;
    dice?.release();
    dice = combatCues.showDice(heldDice(hold, now));
  };
  const view = {
    answer,
    update() {
      const state = current();
      // The DM is where changes come from; everyone else follows the shared copy.
      if (!dm && state.now && JSON.stringify(state.now) !== JSON.stringify(now)) { show(state.now); card?.setNow(now); }
      if (!card) return;
      card.paused(Boolean(battle.pausedAt));
      const chosen = state.react ?? [], passed = state.passed ?? [];
      const offers = heldReactions(battle, {...hold, now}, {map, now:hold.kind === 'd20' ? now : undefined}).map(offer => ({...offer,
        chosen:chosen.some(choice => choiceKey(choice) === choiceKey(offer)), passed:passed.includes(offer.actor)}));
      const mine = offers.filter(offer => canControl(battle.actors.find(actor => actor.id === offer.actor)));
      const armed = hold.kind === 'd20' ? armedShields(battle, hold) : [];
      const others = dm ? [...new Set(offers.filter(offer => !mine.includes(offer)).map(offer => offer.actor))].map(id => {
        const theirs = offers.filter(offer => offer.actor === id), used = theirs.filter(offer => offer.chosen);
        const name = theirs[0].actorName;
        return {name, waiting:!used.length && !theirs[0].passed, text:used.length ? name + ' uses ' + used.map(offer => offer.name).join(' and ') + '.' :
          theirs[0].passed ? name + ' passes.' : name + ' can react: ' + theirs.map(offer => offer.name).join(', ') + '.'};
      }) : [];
      for (const shield of armed) if (dm) others.push({name:shield.actorName, text:shield.actorName + ' has ' + shield.name + ' armed.'});
      // Offers go when a change of mind makes the roll miss, so a choice already made goes with them.
      const ac = Math.max(0, ...offers.filter(offer => offer.chosen).map(offer => offer.ac ?? 0), ...armed.map(shield => shield.ac));
      card.react({mine, others, ac, target:canControl(battle.actors.find(actor => actor.id === hold.target))});
    },
    close() {
      closed = true;
      card?.close();
      dice?.release();
      done(null);
    },
  };
  // The dice land before the number is given away, unless they are slow about it.
  void Promise.race([dice?.settled ?? Promise.resolve(), pause(4500)]).then(() => {
    if (closed) return;
    card = rollCard(hold, {dm, now, onGiveUp,
      onChange:next => { show(next); write(shared => { shared.now = next; }); view.update(); },
      onReact:({pick, pass:passing}) => {
        write(shared => {
          const actor = pick?.actor ?? passing;
          const had = (shared.react ?? []).some(choice => pick && choiceKey(choice) === choiceKey(pick));
          shared.react = (shared.react ?? []).filter(choice => choice.actor !== actor || pick?.inspiration !== choice.inspiration && passing === undefined);
          shared.passed = (shared.passed ?? []).filter(id => id !== actor);
          if (pick && !had) {
            const {actorName, chosen, passed, ...choice} = pick;
            shared.react.push(choice);
          } else if (passing) shared.passed.push(actor);
        });
        view.update();
      }});
    void card.answer.then(done);
    view.update();
  });
  return view;
}

/** The DM's ruling on a roll from an action on this screen, with any reactions picked while it was held. */
async function decideRoll(need, connection) {
  const hold = {id:crypto.randomUUID(), seat:controller, ...need, react:[], passed:[]};
  const dm = !connection || amDm();
  // Players see the number while the DM thinks, unless it belongs to a creature still hidden from them.
  const publish = Boolean(connection) && !battle.actors.some(actor => actor.id === hold.by && unrevealed(actor));
  const latest = () => publish && battle.dmHold?.id === hold.id ? battle.dmHold : hold;
  let writing = Promise.resolve();
  const write = change => {
    change(hold);
    if (publish) writing = writing.then(() => shareHold(connection, () => { if (battle.dmHold?.id === hold.id) change(battle.dmHold); }));
  };
  const post = () => shareHold(connection, () => { battle.dmHold = structuredClone(hold); });
  let gaveUp = false, ruling = null, stale = 0, view = null;
  rollHold = hold.id;
  try {
    if (publish) await post();
    view = presentHold(hold, {dm, current:latest, write, onGiveUp:dm ? undefined : () => { gaveUp = true; }});
    if (dm) void view.answer.then(answer => { ruling = answer ?? {cancel:true}; });
    while (!ruling) {
      if (connection && (table !== connection || !context?.game)) return {cancel:true};
      if (!dm) {
        const shared = battle.dmHold;
        if (gaveUp || !pacedRolls()) ruling = {...(latest().now ?? asRolled(hold)), skip:true};
        else if (shared?.id === hold.id && shared.ruling) ruling = structuredClone(shared.ruling);
        // A ruled roll nobody has collected for a few seconds was left by a screen that has gone.
        else if (!shared || shared.id !== hold.id && shared.ruling && ++stale > 12) await post();
      }
      if (!ruling) { view.update(); await pause(250); }
    }
    // A choice clicked just before Next is still on its way into the room.
    await writing;
    const react = latest().react ?? [];
    if (publish) await shareHold(connection, () => { if (battle.dmHold?.id === hold.id) delete battle.dmHold; });
    return {...ruling, react:react.filter(choice => choice.when !== 'first'), first:react.filter(choice => choice.when === 'first'),
      shown:publish || !connection};
  } finally {
    view?.close();
    rollHold = "";
  }
}

/** Show a roll held on someone else's screen: the DM rules on it, everyone else watches, and anyone able may react. */
function syncHeldRoll() {
  const connection = table, hold = context?.game && connection && dmRun(battle) ? battle.dmHold : null;
  const id = hold && !hold.ruling && hold.seat !== controller ? hold.id : null;
  if ((sharedRoll?.id ?? null) === id) { sharedRoll?.view.update(); return; }
  sharedRoll?.view.close();
  sharedRoll = null;
  if (!id) return;
  const dm = amDm();
  let kept = structuredClone(hold);
  const current = () => battle.dmHold?.id === id ? kept = battle.dmHold : kept;
  const write = change => { void shareHold(connection, () => { if (battle.dmHold?.id === id) change(battle.dmHold); }); };
  const view = presentHold(kept, {dm, current, write});
  const shown = sharedRoll = {id, view};
  if (dm) void view.answer.then(async ruling => {
    if (!ruling) return;
    const sent = await shareHold(connection, () => { if (battle.dmHold?.id === id) battle.dmHold.ruling = ruling; });
    if (!sent && sharedRoll === shown) sharedRoll = null;
  });
}
if (typeof window !== "undefined") setInterval(syncHeldRoll, 300);

async function interact(run, { cosmetic = false, retryMove, remaining = 6, quietError = false, onError, command, resolveRoll = false, rolls } = {}) {
  if (spectating) return false;
  const connection = table;
  if (battle.pausedAt) {
    if (!quietError) { status="The game is paused."; redraw({soft:true}); }
    return false;
  }
  if (enemyResolution?.battle===battle) return;
  if (connection && (!connection.state || connection.writing)) return;
  if (!cosmetic && !quietError && isDelve(map) && delveResult(battle)) {
    status="This delve has ended. Return to Driftwood Tavern.";
    if (context) redraw({soft:true});
    return false;
  }
  if (battle.playerInspiration && !cosmetic && !resolveRoll) return;
  if (rollHold && !cosmetic && !rolls) {
    if (!quietError) { status="Finish the roll on screen first."; redraw({soft:true}); }
    return false;
  }
  clearTacticalInput();
  updateTacticalReadout();
  bindAdventureBoard(battle,map);
  settleHeights(battle);
  let succeeded = true, floorTravel, walkers = [];
  const storyBefore = storyVersion(battle);
  const turnBefore = selectedActor()?.id;
  const roundBefore = battle.round;
  const commandSelection = { category, tool, combatChoice, castSlot, metamagic, maneuver, targetId, spellSquare, controlledZone, featureChoice, hotbarSelection, hotbarTools, pendingSquare, extraTargets: new Map(extraTargets) };
  const commandActor = selectedActor(), actorBefore = JSON.stringify(commandActor), budgetBefore = commandActor && turnBudgetStamp(battle, commandActor);
  const clockBefore=battle.turnClock?.id;
  // Typing your own dice, or a DM going roll by roll: a copy of the board is kept, to start over from when asked.
  if (!cosmetic && context?.game && (manualDice || pacedRolls()))
    rolls ??= Object.assign(createRolls(), {typing:manualDice, paced:pacedRolls(), fight:Boolean(battle.round)});
  const actingId = selectedId;
  if (rolls) beginAttempt(rolls);
  const rolled = step => rolls ? withRolls(rolls, step) : step();
  const askIfNeeded = () => { if (rolls?.need) throw new RollNeeded(); };
  let board, saved, strikeBefore, interactBefore;
  const retrySharedAction = () => {
    const actor = selectedActor();
    // A 409 means the server did not commit our action, so re-running it against
    // the freshest snapshot is safe. Do not require an initiative turn: free
    // world actions (dropping a dragged body, looting) also rebase out of combat
    // and after a character has finished their turn.
    return !cosmetic && context?.game && roundBefore === battle.round && commandActor?.id === actor?.id &&
      canControl(actor) && !battle.movement && !battle.classReaction &&
      JSON.stringify(actor) === actorBefore && turnBudgetStamp(battle, actor) === budgetBefore;
  };
  if (connection) {
    connection.writing = true;
    connection.pendingCommand = command || null;
  }
  if (connection) {
    root()?.querySelector('.game-hud')?.setAttribute('aria-busy', 'true');
    const saving = root()?.querySelector('.game-save-status'); if (saving) saving.textContent = 'Saving…';
  }
  function finishCanceledAction() {
    if (connection && connection===table) {
      connection.writing=false;
      connection.pendingCommand=null;
      if (!flushPendingTableState(connection)) redraw({soft:true});
    }
  }
  try {
    if (!quietError) status = "";
    if (!cosmetic) {
      for (const actor of battle.actors.filter(actor => actor.side === 'party')) { const sheet = battle.sheets?.[actor.id] ?? importedCharacter(actor); actor.items ??= structuredClone(sheet?.items ?? []); actor.currency ??= structuredClone(sheet?.currency ?? {}); actor.xp ??= sheet?.xp ?? 0; }
      await prepareMonsterRewards(battle);
    }
    const movementCursor = battle.actionEvents?.at(-1)?.id ?? 0;
    if (rolls) { board = battle; saved = structuredClone(battle); strikeBefore = pendingStrike; interactBefore = pendingInteract; }
    const result=await rolled(run);
    askIfNeeded();
    // Whatever the action put down, raised or spawned says how high it is before anyone reaches for it.
    settleHeights(battle);
    if (battle.tracker && dmRun(battle)) rememberParty(battle, map);
    if (result?.enemyResolutionCanceled) return finishCanceledAction();
    if(!cosmetic&&clockBefore&&battle.turnClock?.id===clockBefore&&canTakeTurn(battle,commandActor)&&
        turnBudgetStamp(battle,commandActor)!==budgetBefore)extendTurnClock(battle.turnClock,commandActor.id);
    floorTravel = result?.floorTravel;
    if (floorTravel && !connection) {
      await adoptViewerFloor(floorTravel,floorTravel.battle.actors.find(actor=>actor.id===commandActor?.id));
      try { localStorage.setItem(previewKey,JSON.stringify(floorTravel)); } catch { /* storage unavailable */ }
      redraw();
      return true;
    }
    if (!floorTravel) {
      const steps = (battle.actionEvents ?? []).filter(event => event.id > movementCursor && (event.kind === 'move' || event.kind === 'jump'));
      if (context?.game && connection && steps.length) {
        tokenMotion.sync(connection.id, battle); paintBoard();
        combatCues.walkStarted(steps.filter(event => event.side === 'party'));
      }
      walkers = [...new Set(steps.filter(event => event.side === 'party').map(event => event.actor))];
      if (!cosmetic && context?.game) {
        reconcileCharacterSheets(); reconcileControlledEconomy();
        for (const actor of battle.actors.filter(actor=>actor.side==="party")) {
          syncItemSpells(actor);syncStormArmory(actor);
        }
        pruneTrades(battle, map);
      }
      // Sleepers hear whoever has just moved, in a fight or out of one.
      if (!cosmetic && context?.game && isDelve(map)) {
        for (const actor of battle.actors)
          if (ownsForTravel(actor) || actor === selectedActor() && canControl(actor)) creep(battle, map, actor);
        tellOfSleepers();
      }
      // Whoever walks up to loose loot on a delve picks it up.
      if (!cosmetic && context?.game && isDelve(map) && !battle.round) {
        for (const actor of battle.actors) {
          const before = battle.log.at(-1);
          if ((ownsForTravel(actor) || actor === selectedActor() && canControl(actor)) && gather(battle, map, actor)) {
            status = battle.log.at(-1);
            delveNotice(actor.name + " picks something up", before);
          }
        }
      }
      // The open floor's road: what turns up as the party covers new ground.
      if (!cosmetic && context?.game && isDelve(map)) {
        const walked = (battle.actionEvents ?? []).filter(event => event.id > movementCursor && event.kind === "move" && event.side === "party")
          .flatMap(event => event.path ?? []);
        const road = advanceRoad(battle, map, walked);
        if (road?.ambush) beginCombat(road.ambush.hero, road.ambush.foe, true);
        tellScenes();
      }
      if (!cosmetic && context?.game && isWild(map)) tendVale(movementCursor);
      syncRewardSheets(battle);
      if (connection !== table) return;
      if (!cosmetic && context?.game && battle.round) {
        const heroes = battle.actors.filter((actor) => actor.side === "party" && battle.order.includes(actor.id));
        for (const enemy of battle.actors.filter((actor) => actor.side === "hostile" && !battle.order.includes(actor.id))) {
          if (heroes.some((hero) => noticesEnemy(battle, map, hero, enemy))) joinInitiative(battle, enemy);
        }
      }
      if (!cosmetic && context) {
        if (await rolled(advanceCombat) === false) return finishCanceledAction();
        askIfNeeded();
        // Hostile OA (or walk finish after a player OA) may clear movement for a queued move-then-attack/interact.
        const struck = await rolled(resumePendingStrike);
        askIfNeeded();
        if (struck && await rolled(advanceCombat) === false) return finishCanceledAction();
        askIfNeeded();
        const handled = await rolled(resumePendingInteract);
        askIfNeeded();
        if (handled && await rolled(advanceCombat) === false) return finishCanceledAction();
        askIfNeeded();
        if (turnBefore !== selectedActor()?.id || roundBefore !== battle.round) {
          resetActionSelection();
          category = "move";
        }
      }
      if (!cosmetic && context?.game && hotbarSelection) {
        const actor = selectedActor(), entry = hotbarEntries(actor).find(entry => entry.id === hotbarSelection);
        if (!entry || entryReason(actor, battle, entry, canControl(actor))) { resetActionSelection(); category = 'move'; }
      }
      if (!cosmetic && context?.game) {
        for (const actor of battle.actors) {
          discoverStory(battle, map, actor);
          if(isDelve(map))tellDelveRoom(battle,map,actor);
        }
        if(isDelve(map)&&advanceQuest(battle,map))tellScenes();
        if(isDelve(map)&&advanceFinale(battle,map))tellScenes();
        // Exploration remembers each step as it discovers the map. Combat records the traversed path.
        const moves = roundBefore ? battle.actionEvents?.filter(event => event.id > movementCursor && (event.kind === "move" || event.kind === "jump")) : undefined;
        rememberVision(battle, map, moves);
        saveExplored(battle, map);
        if (isYpHub(map)) void syncViewerArtwork();
      }
      syncRewardSheets(battle);
      saveBattle();
    }
  } catch (failure) {
    if (rolls?.need && saved) {
      // Undo the half-finished action, ask, and run it again with the answer.
      rewind(board, saved);
      battle = board;
      pendingStrike = strikeBefore; pendingInteract = interactBefore;
      ({ category, tool, combatChoice, castSlot, metamagic, maneuver, targetId, spellSquare, controlledZone, featureChoice, hotbarSelection, hotbarTools, pendingSquare } = commandSelection);
      extraTargets.clear(); for (const [key, value] of commandSelection.extraTargets) extraTargets.set(key, value);
      tokenMotion.revert(commandActor?.id);
      status = "";
      if (connection) { connection.writing = false; connection.pendingCommand = null; }
      if (!connection || connection !== table || !flushPendingTableState(connection)) redraw({ soft: true });
      // Rolling takes real time, so the turn clock is held: nobody's turn should end while they find their dice.
      const timed = commandActor?.id, asked = Date.now(), deadline = battle.turnClock?.deadlines?.[timed];
      const holdClock = until => () => { if (battle.turnClock?.deadlines?.[timed] !== undefined) battle.turnClock.deadlines[timed] = until(); };
      if (deadline && connection) await interact(holdClock(() => asked + ROLLING_TIME_MS), { cosmetic: true, quietError: true });
      const held = rolls.need.hold;
      const pauseButton = () => root()?.querySelector('[data-play="game-pause"]');
      let answer = held ? await decideRoll(rolls.need, connection) : await askRoll(rolls.need,
        pauseButton() && {paused:() => Boolean(battle.pausedAt), toggle:() => pauseButton()?.click()});
      if (answer?.cancel) answer = null;
      // Paused meanwhile: the answer waits for play to resume, or the action would be thrown away.
      while (connection?.writing || battle.pausedAt && connection === table && context?.game) await pause(150);
      pendingStrike = strikeBefore; pendingInteract = interactBefore;
      const resume = holdClock(() => deadline + Date.now() - asked);
      if (deadline) { if (!answer && connection) await interact(resume, { cosmetic: true, quietError: true }); else resume(); }
      if (!answer || connection !== table) {
        pendingStrike = pendingInteract = null;
        status = "Action cancelled. Nothing happened.";
        redraw({ soft: true });
        return false;
      }
      // Whatever was clicked while waiting, the action runs again as it was chosen.
      selectedId = actingId;
      ({ category, tool, combatChoice, castSlot, metamagic, maneuver, targetId, spellSquare, controlledZone, featureChoice, hotbarSelection, hotbarTools, pendingSquare } = commandSelection);
      extraTargets.clear(); for (const [key, value] of commandSelection.extraTargets) extraTargets.set(key, value);
      if (held) {
        const {skip, first = [], ...ruling} = answer;
        rolls.first.push(...first);
        ruleRoll(rolls, ruling);
        if (skip) rolls.skip = true;
      }
      else if (answer.rest) { rolls.auto = true; rolls.need = null; }
      else try { answerRoll(rolls, answer.total); } catch (problem) { status = problem.message; }
      return interact(run, { cosmetic, retryMove, remaining, quietError, onError, command, resolveRoll, rolls });
    }
    onError?.(failure, connection);
    if (!quietError) {
      status = failure instanceof Error ? failure.message : "The action could not be completed.";
      if (compactPlayUi() && status) storyToasts.show(status, { force: true, duration: 7000 });
    }
    succeeded = false;
    pendingHubDepart = null;
    pendingHubReturn = false;
    clearPendingStrike();
    if (connection && connection === table) {
      tokenMotion.revert(commandActor?.id);
      queuedMove = null;
      applyTableState(connection, connection);
      connection.writing = false;
      connection.pendingCommand = null;
      if (!flushPendingTableState(connection)) redraw({ soft: true });
      return;
    }

  }
  if (connection !== table) return;
  if (succeeded && !cosmetic && context?.game) revealStory(storyBefore);
  if (connection) {
    const next = compactRoomSnapshot(floorTravel ?? tableState());
    try {
      if (JSON.stringify(next) !== JSON.stringify(connection.state)) {
        // Someone else's update can land mid-save; your walk carries on until the server has answered.
        tokenMotion.pin(walkers);
        const result = await saveCommand(connection, next, command);
        if (connection !== table) return;
        if (result.state) {
          succeeded = false;
          // A delayed 409 can be older than a live snapshot already applied mid-save.
          const conflict = newestCommittedSnapshot(connection, result);
          if (conflict.revision > connection.revision) {
            connection.pendingRemote = null;
            applyTableState(connection, conflict);
          } else if (connection.pendingRemote && !(connection.pendingRemote.revision > connection.revision)) {
            connection.pendingRemote = null;
          }
          if (!quietError && remaining > 0 && (retryMove ? retryMove() : retrySharedAction())) {
            ({ category, tool, combatChoice, castSlot, metamagic, maneuver, targetId, spellSquare, controlledZone, featureChoice, hotbarSelection, hotbarTools, pendingSquare } = commandSelection);
            extraTargets.clear(); for (const [key, value] of commandSelection.extraTargets) extraTargets.set(key, value);
            connection.writing = false;
            tokenMotion.unpin(walkers);
            // Keep the same immutable command id/intent across rebase retries.
            return await interact(run, { cosmetic, retryMove, remaining: remaining - 1, quietError, onError, command, resolveRoll, rolls });
          }
          if (!quietError) status = result.message || "Another player acted first. Review the board and try again.";
        } else if (Number.isSafeInteger(result.revision)) {
          const ackRevision = Number(result.ack?.revision ?? result.revision);
          // Late acknowledgments must not rewind a newer committed snapshot/prediction clear.
          if (!(Number.isFinite(ackRevision) && connection.revision >= ackRevision)) {
            if (Number.isFinite(ackRevision) && ackRevision > connection.revision + 1) {
              // A receipt can acknowledge a commit beyond our local base. Fetch the
              // committed snapshot rather than presenting a stale local prediction.
              void recoverLiveSnapshot(connection);
            } else if (floorTravel) applyTableState(connection,{state:next,revision:result.revision});
            else {
              if (result.sheetOwners) {
                next.battle.sheetOwners=result.sheetOwners;
                battle.sheetOwners=structuredClone(result.sheetOwners);
              }
              connection.state = structuredClone(next);
              connection.revision = result.revision;
              connection.online = true;
            }
          }
          if (connection.pendingRemote && !(connection.pendingRemote.revision > connection.revision)) {
            connection.pendingRemote = null;
          }
        } else {
          succeeded = false;
          if (!quietError) status = result.message || "The action could not be saved.";
        }
        tableMessage = "";
      }
    } catch (error) {
      succeeded = false;
            if (connection !== table) return;
      onError?.(error, connection);
      applyTableState(connection, connection);
      if (!quietError) {
        if (Number.isInteger(error.status)) connection.online = error.status > 0;
        // "Failed to fetch" means nothing to anyone at the table.
        status = error.status === 0 ? 'The room could not be reached, so that was not saved. Check your connection.' : error.message;
      }
    } finally {
      tokenMotion.unpin(walkers);
      connection.writing = false;
      connection.pendingCommand = null;
      flushPendingTableState(connection);
    }
  }
  if (!succeeded) {
    pendingHubDepart = null;
    pendingHubReturn = false;
    clearPendingStrike();
  } else if (pendingHubDepart) {
    const departure = pendingHubDepart;
    pendingHubDepart = null;
    pendingHubReturn = false;
    if (connection) connection.openingExpedition=true;
    try {
      if (departure.fresh) void sendParty(departure.plan);
      return await openCampaignFromHub(departure);
    } catch (error) {
      if (connection!==table) return false;
      status = error instanceof Error ? error.message : "The expedition room could not be opened.";
      return false;
    } finally {
      if (connection) connection.openingExpedition=false;
      if (connection===table && context) redraw({soft:true});
    }
  } else if (pendingHubReturn) {
    pendingHubReturn = false;
    const linkedHubId = table?.state?.room?.hubSession;
    let hubId = linkedHubId || rememberedHubSession();
    const campaignState = table ? tableState() : null;
    showArrival("Heading home", "Back to the fire…");
    try {
      if (hubId && campaignState) await syncHubFromCampaign(hubId,table.id,campaignState,table.revision);
    } catch (error) {
      if (!linkedHubId && error.status === 404) { rememberedHubSession(null); hubId = null; }
      else {
        dropArrival();
        status = error.message || "The expedition could not be saved to the tavern. Try returning again.";
        if (context) redraw();
        return false;
      }
    }
    leaveTable();
    location.hash = hubId ? sessionHash(hubId) : "#hub";
    return true;
  }
  if (context) redraw({ soft: true });
  if (connection === table && queuedMove) {
    const move = queuedMove; queuedMove = null;
    if (succeeded) setTimeout(() => {
      if (context?.game && table === connection && map.key === move.map && battle.round === move.round && ['move', 'interact'].includes(category) && selectedActor()?.id === move.actor) interactCell(move.x, move.y, regionAt(map, ...cellCenter(map, move)), { step: move.step });
      // Anything shown ahead that will never happen walks back.
      else tokenMotion.revert(move.actor);
    }, 0);
    else tokenMotion.revert(move.actor);
  }
  if (succeeded && connection && table === connection) scheduleEconomySync(connection);
  return succeeded;
}

/** Waits between tries at saving a move while the room cannot be reached: about twenty seconds in all. */
const MOVE_RETRIES = [300, 700, 1500, 3000, 5000, 8000];
/**
 * Save the room. A command carries its own identity, so the server takes it once however often it is sent,
 * and a dropped request can safely be sent again. A step is worth waiting longer for than a button press,
 * which can simply be pressed again.
 */
async function saveCommand(connection, next, command) {
  const send = () => writeSession(connection.id, connection.revision, next, controller, command);
  if (!command) return send();
  if (command.intent.action !== 'move') return retryRoomRequest(send);
  const started = Date.now();
  for (let attempt = 0;; attempt++) {
    try { return await send(); }
    catch (error) {
      if (![0, 408, 502, 503, 504].includes(error?.status) || attempt >= MOVE_RETRIES.length || Date.now() - started > 25000 ||
          connection !== table) throw error;
      const saving = root()?.querySelector('.game-save-status');
      if (saving) saving.textContent = 'Reconnecting…';
      await new Promise(resolve => setTimeout(resolve, MOVE_RETRIES[attempt]));
    }
  }
}

function requestEndTurn(button) {
  endCharacterTurn(button.dataset.id,{button});
}

function endCharacterTurn(id,{button,timedOut=false}={}) {
  const connection = table, scene = map.key, {combatId, round} = battle;
  const clock=battle.turnClock?.id;
  // A queued click or conflict retry belongs to the displayed character and round.
  const actingCharacter = () => {
    if (!context || table !== connection || map.key !== scene || battle.combatId !== combatId || battle.round !== round ||
        battle.movement || battle.classReaction || pendingRoomInspiration()) return null;
    const actor = battle.actors.find(entry => entry.id === id);
    if(!canControl(actor)||actor.dead)return null;
    if(timedOut&&(!canTakeTurn(battle,actor)||battle.turnClock?.id!==clock||timeLeftOnTurn(battle.turnClock,id)!==0))return null;
    return timedOut || canEndTurn(battle,actor) ? actor : null;
  };
  if (!actingCharacter()) return;
  const submit = () => {
    if (!actingCharacter()) return;
    if (connection?.writing) {
      connection.queuedEndTurn = {id,submit};
      return;
    }
    const command = connection ? createEndTurnCommand(id) : undefined;
    void interact(() => {
      const actor = actingCharacter();
      if (!actor) return;
      if(timedOut)log(battle,actor.name+' runs out of turn time.');
      if(timedOut&&needsDeathSave(battle,actor))deathSave(battle,actor);
      if(!timedOut||!finishDeathSaveTurn(battle,actor))endTurn(battle, Math.random, actor);
      clearPendingStrike();
      resetActionSelection();
      category = 'move';
    }, {command, retryMove:() => Boolean(actingCharacter())});
  };
  if(button){
    button.disabled=true;
    button.setAttribute('aria-label','Ending turn');
    (button.querySelector('span') ?? button).textContent='Ending turn…';
  }
  submit();
}

let turnTimer,lastTurnTimeout;
function syncTurnTimer() {
  if(!context?.game||!battle.round||!root()){
    clearInterval(turnTimer);turnTimer=lastTurnTimeout=undefined;return;
  }
  if(turnTimer===undefined)turnTimer=setInterval(updateTurnTimer,250);
  updateTurnTimer(false);
}

function updateTurnTimer(auto=true) {
  if(!context?.game||!battle.round||!root()){syncTurnTimer();return;}
  const now=Date.now(),clock=battle.turnClock;
  const meter=root().querySelector('[data-turn-timer]');
  if(meter){
    const left=timeLeftOnTurn(clock,meter.dataset.turnTimer,battle.pausedAt ?? now);
    meter.hidden=left===null;
    if(left!==null){
      const seconds=Math.ceil(left/1000);
      const output=meter.querySelector('span');
      const label=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
      if(output.textContent!==label)output.textContent=label;
      meter.style.setProperty('--turn-fraction',Math.min(1,left/TURN_START_MS));
      meter.dataset.low=String(seconds<=20);
    }
  }
  if(!auto||battle.pausedAt||document.querySelector("dialog.roll-prompt")||table&&(table.writing||!table.online)||enemyResolution||battle.classReaction||battle.movement||
     pendingRoomInspiration()||combatCues.monsterActionsPending)return;
  const ready=sharedTurnGroup(battle).filter(actor=>canTakeTurn(battle,actor));
  if(!ready.length)return;
  if(table&&isDelve(map)&&drivesAutoCombat()){
    const absent=new Set((table.players??[]).filter(player=>player.online===false).map(player=>player.id));
    const actor=ready.find(actor=>absent.has(battle.controllers?.[actor.id]));
    if(actor){
      void interact(()=>{
        if(actorIsUp(actor)&&!incapacitated(actor)&&!turnView(battle,actor).action)turnAction(battle,actor,'dodge');
        if(needsDeathSave(battle,actor))deathSave(battle,actor);
        if(!finishDeathSaveTurn(battle,actor))endTurn(battle,Math.random,actor);
      },{quietError:true});
      return;
    }
  }
  const owns=actor=>canControl(actor)&&(!table||battle.controllers?.[actor.id]===controller||drivesAutoCombat());
  // Nobody hurries the DM: in their room only the players' characters are on the clock.
  const timed=dmRun(battle) ? ready.filter(actor=>battle.controllers?.[actor.id]&&battle.controllers[actor.id]!==battle.dm) : ready;
  if(drivesAutoCombat()&&timed.some(actor=>timeLeftOnTurn(clock,actor.id,now)===null)){
    void interact(()=>{
      if(!battle.turnClock)beginTurnClock(battle,timed,now);
      else for(const actor of timed)battle.turnClock.deadlines[actor.id] ??= now+TURN_START_MS;
    },{cosmetic:true,quietError:true});
    return;
  }
  const expired=timed.find(actor=>owns(actor)&&timeLeftOnTurn(clock,actor.id,now)===0);
  if(!expired)return;
  const key=`${table?.id??''}:${clock.id}:${expired.id}`;
  if(lastTurnTimeout?.key===key&&now<lastTurnTimeout.retryAt)return;
  lastTurnTimeout={key,retryAt:now+4000};
  endCharacterTurn(expired.id,{timedOut:true});
}

function interactCell(x, y, region, { step = false } = {}) {
  if (dmTool && !step && amDm()) return dmClick(x, y);
  // Outside a fight a click on a body selects it; in one, that square is somewhere a monster may walk.
  if (!step && amDm() && !battle.round && fallenAt(x, y) && !tokenAt(x, y, pickedAt(x, y), false)) {
    selectedId = fallenAt(x, y).id; redraw(); return;
  }
  // Mid leap, a click has nowhere to set off from yet.
  if (!step && roam?.leap) return;
  // A click takes over from the walking keys: what has been walked is saved first, so it sets off from there.
  if (!step && roam) { roamKeys.clear(); flushRoam(); endRoam(); }
  if (!step && (castClick(x, y) || boatClick(x, y) || valeThingClick(x, y))) return;
  const selectedSpell=combatChoice===''?null:choices(selectedActor())[Number(combatChoice)];
  const aimedRule=context?.game&&category==='spell'&&selectedSpell?.mode==='spell'?customSpellRule(selectedSpell.data.reference||selectedSpell.data.key):null;
  const aimedWall=aimedRule?formRule(aimedRule,allowsWallRing(aimedRule)?spellWallForm:undefined):null;
  if(aimedWall&&(needsEndpoint(aimedWall)||aimedWall.points)){
    if(table?.writing)return;
    if(x<0||y<0||x>=map.cols||y>=map.rows||!canUseMapSquare(x,y)){status='Choose a visible map square.';redraw();return;}
    try{requireControl(selectedActor());}catch(error){status=error.message;redraw();return;}
    if(aimedWall.points){
      if(!toggleSpellPoint(aimedWall,x,y,pickedAt(x,y))){redraw();return;}
    }else{
      if(!spellSquare||spellEnd){spellSquare=aimedSquare(x,y,pickedAt(x,y));spellEnd=null;status=aimedWall.shape==='wall' ? 'Choose the wall endpoint.' : 'Choose the destination.';redraw();return;}
      spellEnd=aimedSquare(x,y,pickedAt(x,y));
    }
    const form = root().querySelector('#combat-form');
    return interact(() => executeCombatSelection(form), { command: commandForCombatForm(form) });
  }
  const mover = context.game && ["move", "interact"].includes(category) && tool === "move" ? selectedActor() : null;
  let pick = step ? null : pickedAt(x, y);
  if (table?.writing && mover && canControl(mover) && canMoveThisTurn(battle,mover)) {
    queuedMove = { x, y, actor: mover.id, map: map.key, round: battle.round, step };
    if (step && !battle.round) tokenMotion.predict(mover.id, { x, y });
    return;
  }
  // Clicking another player's character, out of a fight, walks up beside them.
  if (mover && !step && !battle.round && category === 'move') {
    const there = tokenAt(x, y, pick, true);
    if (there?.side === 'party' && there.id !== mover.id && !canControl(there) && distanceFt(mover, there) > 5) {
      const spot = openSquareNear(mover, there.x, there.y);
      if (spot) { ({ x, y } = spot); region = regionAt(map, ...cellCenter(map, spot)); pick = null; }
    }
  }
  const { round } = battle;
  let goal = { x, y };
  const destinationFree = () => { const there = tokenAt(goal.x, goal.y, pick, true); return !there || step && there.id === mover.id; };
  const retryMove = mover && destinationFree() ? () => {
    const current = selectedActor();
    if (!(battle.round === round && current?.id === mover.id && current.x === originX && current.y === originY &&
      canControl(current) && canMoveThisTurn(battle,current) && !battle.movement)) return false;
    if (destinationFree()) return true;
    // Somebody got there first: stop as near as you can instead of dropping the move.
    const spot = step ? null : openSquareNear(current, x, y);
    if (!spot) return false;
    goal = spot; region = regionAt(map, ...cellCenter(map, spot));
    return true;
  } : undefined;
  const originX = mover?.x, originY = mover?.y;
  // Command id + immutable intent are fixed before interact()'s retry recursion.
  // Breaking something is not a walk, so it carries no move command.
  const command = table && !smashClick(x, y) && !kindleClick(x, y) && !(!step && chestClick(x, y))
    ? commandForBoardClick(mover, x, y, { step }) : undefined;
  return interact(() => {
    // Direction keys take one adjacent step; never pathfind around a blocked edge.
    if (step && previewMovement(battle, selectedActor(), goal.x, goal.y, map)?.path.length !== 1) { tokenMotion.revert(mover?.id); return; }
    return checkCell(goal.x, goal.y, region, { step, pick });
  }, { retryMove, remaining: 6, command });
}

/** The free square closest to one somebody else is on, that this character can walk to. */
function openSquareNear(actor, x, y) {
  const spots = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const spot = { x: x + dx, y: y + dy };
    if (!(dx || dy) || !canStand(battle, actor, spot.x, spot.y, map)) continue;
    spots.push({ ...spot, near: Math.max(Math.abs(dx), Math.abs(dy)), walk: Math.hypot(spot.x - actor.x, spot.y - actor.y) });
  }
  spots.sort((a, b) => a.near - b.near || a.walk - b.walk);
  return spots.slice(0, 10).find(spot => previewMovement(battle, actor, spot.x, spot.y, map)) ?? null;
}

function commandForBoardClick(mover, x, y, { step = false } = {}) {
  if (mover && canControl(mover)) return createMoveCommand(mover.id, x, y, { step });
  const actor = selectedActor();
  if (!actor || !canControl(actor) || !context?.game) return undefined;
  const token = tokenAt(x, y, pickedAt(x, y), onlyMoving());
  if (category === "sustain-spell") return createSpellCommand(actor.id,{spell:actor.concentration?.name,target:token?.id,x,y});
  if (category === "spell") {
    const value=id=>root()?.querySelector("#"+id)?.value;
    const choice = combatChoice === "" ? null : choices(actor)[Number(combatChoice)];
    const spell = choice?.data?.reference || choice?.data?.key || hotbarSelection || "spell";
    return createSpellCommand(actor.id, {
      spell,
      slot: castSlot,
      target: token?.id || targetId || undefined,
      targets: [...extraTargets.values()].filter(Boolean).map(String),
      x, y,
      endX: spellEnd?.x, endY: spellEnd?.y,
      form: spellWallForm,
      damageType: breathType,
      summonForm:value("summon-form") || undefined,summonType:value("summon-type") || undefined,
      secondaryTarget:value("spell-secondary") || undefined,chaosType:value("spell-chaos-type") || undefined,
      cureCondition:value("spell-cure-condition") || undefined,equipment:value("spell-equipment") || undefined,illusion:value("spell-illusion") || undefined,disguise:value("spell-disguise") || undefined,resize:value("spell-resize") || undefined,eyebite:value("spell-eyebite") || undefined,beast:value("spell-beast") || undefined,wish:value("spell-wish") || undefined,
      metamagic: root()?.querySelector("#spell-metamagic")?.value || undefined,
      transmuteType,carefulTargets,heightenedTarget,
      empoweredExtra:root()?.querySelector("#metamagic-empower")?.checked,seekingExtra:root()?.querySelector("#metamagic-seek")?.checked,
    });
  }
  const visible = token ? visibleTokens() : null;
  const guessedSquare = category === "weapon" && hotbarSelection && (!token || visible && !visible.has(token.id));
  if (["weapon", "custom", "potion"].includes(category) && (token || targetId || guessedSquare)) {
    const choice = combatChoice === "" ? null : choices(actor)[Number(combatChoice)];
    if (category === "potion") {
      return createSpellCommand(actor.id, {
        spell: choice?.data?.name || "potion",
        target: (token?.id || targetId) || undefined,
      });
    }
    return createAttackCommand(actor.id, {
      target: guessedSquare ? undefined : token?.id || targetId,
      x: guessedSquare ? x : undefined,
      y: guessedSquare ? y : undefined,
      weapon: choice?.mode === "weapon" ? choice.data?.name : "Custom strike",
      mode: rollMode,
      cover,
      maneuver: maneuver || undefined,
    });
  }
  return undefined;
}

function commandForCombatForm(form) {
  const actor = selectedActor();
  if (!table || !actor || !canControl(actor)) return undefined;
  const value = (id) => form?.querySelector("#" + id)?.value;
  const { choice, target } = combatSelection(actor, visibleTokens());
  if (choice?.mode === "spell") {
    return createSpellCommand(actor.id, {
      spell: choice.data?.reference || choice.data?.key || "spell",
      slot: slotRank(value("cast-slot")),
      slotPool:value("cast-slot")?.startsWith("pact:")?"pact":undefined,
      target: target?.id,
      targets: [...(form?.querySelectorAll('[id^="extra-target-"]') || [])].map((field) => field.value),
      x: spellSquare?.x, y: spellSquare?.y,
      endX: spellEnd?.x, endY: spellEnd?.y,
      points: aimPoints().length>1 ? aimPoints() : undefined,
      form: spellWallForm,
      damageType: breathType,
      keepTemp: form?.querySelector("#keep-temp")?.checked,
      summonForm:value("summon-form") || undefined,summonType:value("summon-type") || undefined,
      secondaryTarget:value("spell-secondary") || undefined,chaosType:value("spell-chaos-type") || undefined,
      cureCondition:value("spell-cure-condition") || undefined,equipment:value("spell-equipment") || undefined,illusion:value("spell-illusion") || undefined,disguise:value("spell-disguise") || undefined,resize:value("spell-resize") || undefined,eyebite:value("spell-eyebite") || undefined,beast:value("spell-beast") || undefined,wish:value("spell-wish") || undefined,
      metamagic: value("spell-metamagic") || undefined,
      empoweredExtra:form?.querySelector("#metamagic-empower")?.checked,seekingExtra:form?.querySelector("#metamagic-seek")?.checked,
      transmuteType:value("metamagic-type")||undefined,heightenedTarget:value("metamagic-heightened")||undefined,
      carefulTargets:[...(form?.querySelector("#metamagic-careful")?.selectedOptions ?? [])].map(entry=>entry.value),
      focusedAim: Number(value("focused-aim")) || undefined,
      weapon: form?.querySelector("#spell-weapon")?.selectedOptions?.[0]?.textContent || undefined,
    });
  }
  if (choice?.mode === "potion") {
    return createSpellCommand(actor.id, {
      spell: choice.data?.name || "potion",
      target: target?.id,
    });
  }
  if (choice?.mode === "weapon" || choice?.mode === "custom") {
    const weapon = choice?.mode === "weapon" ? choice.data?.name : "Custom strike";
    return createAttackCommand(actor.id, {
      target: target?.id,
      weapon,
      mode: rollMode,
      cover,
      stun: form?.querySelector("#stunning-strike")?.checked,
      verdant: form?.querySelector("#verdant-shot")?.checked,
      focusedAim: Number(value("focused-aim")) || undefined,
      maneuver: value("attack-maneuver") || undefined,
    });
  }
  return undefined;
}

export async function setGameTokenImage(id, image, session) {
  const route = location.hash;
  const sameGame = () => context?.game && location.hash === route && table?.id === session;
  if (!sameGame()) throw new Error("Reopen the character in this session to change its token.");
  const findActor=()=>battle.actors.find(actor=>actor.id===id);
  if (!canEditRoomSheet(findActor())) throw Error("Only this character’s owner can change their token.");
  const success = await interact(async () => {
    if (session && image) await uploadSessionToken(session, image);
    if (!sameGame()) throw new Error("The game has changed.");
    const actor=findActor();
    if (!canEditRoomSheet(actor)) throw Error("Only this character’s owner can change their token.");
    if (image) actor.tokenImage = image;
    else delete actor.tokenImage;
    const sheet = battle.sheets?.[id];
    if (sheet) { if (image) sheet.tokenImage = image; else delete sheet.tokenImage; }
  }, { cosmetic: true });
  if (!success) throw new Error(status || "The token could not be updated. Try again.");
}

export async function setGamePixelSprite(id, sprite, session, palette, drawing) {
  const connection = table, sceneKey = map?.key;
  const sameGame = () => context?.game && table === connection && table?.id === session && map.key === sceneKey;
  if (!validPixelSprite(sprite) || sprite === "custom" && !cleanPixelArt(drawing) || !sameGame()) throw Error("Reopen the character in this session to change its pixel sprite.");
  await waitForRoomWrite(connection,sameGame);
  const actor = () => battle.actors.find(entry => entry.id === id);
  const canChange = () => sameGame() && canEditRoomSheet(actor());
  if (!canChange()) throw Error("Only this character’s owner can change its pixel sprite.");
  const success = await interact(() => {
    if (!canChange()) throw Error("This character’s seat has changed.");
    const current=actor();
    current.pixelSprite=sprite;
    if(sprite==="custom")current.pixelArt=cleanPixelArt(drawing);
    const colors=cleanPixelPalette(palette);
    if(colors)current.pixelPalette=colors;
    else delete current.pixelPalette;
  },{cosmetic:true,retryMove:canChange});
  if (!success) throw Error(status || "The pixel sprite could not be saved.");
}

function inspectActor(id) {
  const actor=battle.actors.find(entry=>entry.id===id);
  if(!actor)return;
  const enemy=isCombatFoe(selectedActor(),actor);
  if (enemy && (condition(actor,'Hidden') ||
      !visibleTokens()?.has(id) || !touchesArea(actor,currentTacticalSight()))) return;
  prepareHealth();
  const presented=displayedActor(actor);
  document.dispatchEvent(new CustomEvent("wayfarer:inspect",{
    detail:structuredClone({...presented,tokenImage:partyTokenImage(actor),tokenSession:table?.id,
      ac:enemy ? undefined : armorClass(actor,battle),equipmentBaseAC:enemy ? undefined : actor.ac,
      handLight:enemy ? undefined : activeHandLight(actor,battle),
      tacticalDetails:enemy ? [targetChance(id),...enemyDetails(presented)].filter(Boolean) : undefined,
      sharedSheet:table?battle.sheets?.[id]:undefined}),
  }));
}

function canSelectPartyMember(actor) {
  return canControl(actor) && (actorIsUp(actor) ? canMoveThisTurn(battle,actor) : occupies(actor) && canTakeTurn(battle,actor));
}

function selectPartyMember(actor) {
  if(!canSelectPartyMember(actor))return;
  const same = selectedId === actor.id;
  selectedId=actor.id;tool="move";category="move";resetActionSelection();
  rememberPreferredFromActor(actor);
  if (compactPlayUi()) {
    const owned = Boolean(table && battle.controllers?.[actor.summoner ?? actor.id] === controller);
    // Unclaimed: keep the sheet closed so the Claim CTA in the HUD stays visible.
    if (!owned && table && !battle.controllers?.[actor.id]) actionsSheetOpen = false;
    else actionsSheetOpen = same ? !actionsSheetOpen : true;
  }
  if(!battle.round)detectNearby(actor);
}

// An attack-roll spell can be thrown at a square where someone might be.
const guessable = effect => Boolean(effect?.custom && effect.definition.attack && effect.definition.shape === 'creature');

function aimBannerCopy(actor, entry) {
  if (hotbarTools) return "Map tools open — tap the board to edit, or cancel.";
  if (!actor || !entry || entry.mode === "move") {
    if (pendingSquare) return `Move ${actor?.name ?? "character"} here — confirm or cancel.`;
    return "";
  }
  const name = entry.name.replace(/^Cunning Action · /, "");
  if (category === 'flask') {
    const held = flasksHeld(actor,battle), chosen = held.find(flask => flask.kind === flaskChoice) ?? held[0];
    return spellSquare ? `${chosen?.label}: tap the square again to throw.` : `Throw ${chosen?.label}: tap a square within 30 ft.`;
  }
  if (category === 'identify-scroll') return 'Identify: choose an item in Actions.';
  if (category === "spell") {
    const several=entry.data && customSpellRule(entry.data.reference || entry.data.key)?.points;
    if (spellSquare && several) return `${name}: ${aimPoints().length} of ${several.count} squares — tap more, or cast.`;
    if (spellSquare && !spellEnd) return `${name}: tap the wall endpoint on the map.`;
    if (spellSquare) return `${name}: confirm the cast, or cancel.`;
    const spell=entry.data && customSpellRule(entry.data.reference || entry.data.key);
    return spell?.attack ? `${name}: tap a creature or guess a square.` : `${name}: tap a target or square on the map.`;
  }
  if (category === "feature" && entry.data?.fields === "wild-shape") return `${name}: choose a form in Actions.`;
  if (category === "weapon") return `${name}: tap a creature or guess a square.`;
  if (category === "potion" || category === "feature" || category === "dominate")
    return `${name}: tap a target on the map.`;
  if (category === "spell-zone" || category === "spell-zone-choice") return `${name}: choose a destination on the map.`;
  if (category === "sustain-spell") return `${name}: ${spellSustainActions[selectedActor()?.concentration?.sustain?.mode]?.prompt ?? "choose where to aim the spell."}`;
  if (category === "zone-beam") return `${name}: tap a creature for the beam.`;
  if (category === "interact") return `${name}: select a body or treasure nearby.`;
  if (category === "investigate") return `${name}: choose what to examine.`;
  if (category === "jump") {
    const reach = jumpReachFt(actor);
    return `${name}: tap a highlighted landing square, up to ${reach} ft.`+
      (battle.round && !exploringMovement(battle,actor) ? ` Costs ${actor.stepOfTheWind ? '' : 'your bonus action and '}${JUMP_MOVE_COST} ft of movement.` : '');
  }
  if (category === "use-feature") {
    return battle.round
      ? `${name}: choose a mechanism — doors open/close free (no action).`
      : `${name}: choose a mechanism or door.`;
  }
  return `Using ${name}.`;
}

document.addEventListener("click", async (event) => {
  const menu = root()?.querySelector(".game-top-menu[open]");
  if (menu && !menu.contains(event.target)) menu.open = false;
  if (!root()?.contains(event.target)) return;
  const cameraControl = event.target.closest("[data-camera]");
  if (cameraControl) {
    camera?.control(cameraControl.dataset.camera, cameraToken());
    return;
  }
  const exit = event.target.closest?.(".game-exit");
  if (exit && table?.writing) {
    event.preventDefault();
    status = "Saving your action…";
    redraw();
    return;
  }
  // Leaving the table: tear down live sync immediately so a late WS/poll cannot repaint the game shell.
  if (exit && table && /^#play\b/i.test(exit.getAttribute("href") || "")) {
    leaveTable();
  }
  if (event.target.id === "play-grid") {
    if (context?.game && battle.pausedAt) return;
    const pos = gridPosition(map, event.target, event);
    const { x, y, region, gx, gy, fx, fy, edge } = pos;
    if (context.game && !wallEditor.active && tool==='move') {
      if (performance.now()-heldPingAt<750) { heldPingAt=-Infinity; return; }
      if (event.altKey) {
        const target=tacticalTarget(pos,visibleTokens(),currentTacticalSight());
        sendTacticalPing(event.shiftKey ? 'alert' : target ? 'target' : 'move',pos);
        return;
      }
      if (pingPoint) { pingPoint=null; updateTacticalReadout(); return; }
      if (event.shiftKey) {
        const target=tacticalTarget(pos,visibleTokens(),currentTacticalSight());
        if (target && isCombatFoe(selectedActor(),target)) { inspectActor(target.id); return; }
      }
      if ((event.pointerType==='touch' || compactPlayUi()) && !table?.writing) {
        const actor=selectedActor(), visible=visibleTokens(), sight=currentTacticalSight();
        const target=tacticalTarget(pos,visible,sight);
        const choice=['weapon','spell','custom'].includes(category) && combatSelection(actor,visible).choice;
        const effect=choice?.mode==='spell' && supportedSpell(choice.data.reference || choice.data.key,battle.spellRules);
        const enemy=target && isCombatFoe(actor,target);
        const aim=choice?.usable && (enemy || effect?.area || effect?.cone);
        const inspect=enemy && ['move','interact','weapon','spell','custom'].includes(category);
        if ((aim || inspect) && (touchAim?.x!==x || touchAim?.y!==y)) {
          tacticalPoint=null;
          touchAim={x,y,region,confirm:Boolean(aim)};
          if (cursor?.movement) cursor=null;
          pathPreview=tacticalMove=null;
          const endTouch=perfBegin('tacticalTouch');
          paintBoardPreview();
          endTouch();
          return;
        }
        touchAim=null;
      }
    }
    if(context.game&&category==='spell-zone'&&controlledZone&&!wallEditor.active){
      interactCell(x,y,region);
      return;
    }
    // Prefer battle walls; fall back to map-baked / template doors so clicks still resolve.
    const wallData = getWallData(map, battle);
    // Using a door is free, but opening it can start an encounter.
    // Only target doors you can see; only open/close within 5 ft.
    const fogOn = fogActive();
    const sight = fogOn ? (animatedBoard?.drawingMap.key === map.key ? animatedBoard.options.fog?.visible : null) ?? displayVision() : null;
    // A weapon or a spell in hand: a door, a window or a wall is something to hit.
    const under = wallEditor.active ? null : tacticalTarget(pos, visibleTokens(), currentTacticalSight());
    const striking = !wallEditor.active && !(under && isCombatFoe(selectedActor(), under)) ? structureClick(gx, gy) : null;
    if (striking) {
      performStructureStrike(striking);
      return;
    }
    const clickedDoor = !wallEditor.active
      ? interactableDoorAt(wallData, gx, gy, undefined, {
        fog: fogOn, fogOn, revealSecret: hostRole(), sight,
      })
      : null;
    if (clickedDoor && (tool === "move" || tool === "room" || tool === "door" || category === "use-feature")) {
      performDoorToggle(clickedDoor.id, clickedDoor);
      return;
    }
    if (tool === "wall") {
      battle.wallData ??= { walls: [], doors: [] };
      const existing = battle.wallData.walls?.find(w => segKey(w) === segKey(edge));
      if (existing) {
        removeWall(battle.wallData, edge.x1, edge.y1, edge.x2, edge.y2);
        status = "Wall removed.";
      } else {
        addWall(battle.wallData, edge.x1, edge.y1, edge.x2, edge.y2);
        status = "Wall placed.";
      }
      battle.wallRevision = (battle.wallRevision ?? 0) + 1;
      rememberVision(battle, map);
      saveBattle();
      redraw();
      return;
    }
    if (tool === "door") {
      battle.wallData ??= { walls: [], doors: [] };
      const existing = battle.wallData.doors?.find(d => segKey(d) === segKey(edge));
      if (existing) {
        toggleDoor(battle.wallData, existing.id);
        status = `Door ${existing.state}.`;
      } else {
        addDoor(battle.wallData, edge.x1, edge.y1, edge.x2, edge.y2, "closed");
        status = "Door placed (closed). Click to open/close.";
      }
      battle.wallRevision = (battle.wallRevision ?? 0) + 1;
      rememberVision(battle, map);
      saveBattle();
      redraw();
      return;
    }
    if (tool === "erase-wall") {
      if (battle.wallData) {
        const door = battle.wallData.doors?.find(d => segKey(d) === segKey(edge)) || doorAt(battle.wallData, gx, gy, 0.45);
        if (door) {
          removeDoor(battle.wallData, door.id);
          status = "Door erased.";
        } else {
          removeWall(battle.wallData, edge.x1, edge.y1, edge.x2, edge.y2);
          status = "Wall erased.";
        }
        battle.wallRevision = (battle.wallRevision ?? 0) + 1;
        rememberVision(battle, map);
        saveBattle();
        redraw();
        return;
      }
    }
    if (context.game && tool === "move" && ["move","interact"].includes(category)) {
      const talk = talkableAt(x,y);
      if (talk) { void talkTo(talk); return; }
      const locker = footlockerClick(x,y);
      if (locker) {
        if (locker.owner.id !== selectedActor()?.id) selectPartyMember(locker.owner);
        void talkTo(locker);
        return;
      }
    }
    if (eyesClick(x, y)) return;
    if (context.game && battle.round && ["move", "interact"].includes(category) && tool === "move" && matchMedia("(pointer: coarse)").matches &&
      !tokenAt(x, y, pickedAt(x, y), true)) {
      pendingSquare = movePreview(x, y) ? { x, y, region } : null;
      redraw();
      return;
    }
    interactCell(x, y, region);
    return;
  }
  const button = event.target.closest("[data-play]");
  if (button?.dataset.play === 'new-room') { location.hash = '#play/new'; return; }
  if (button?.dataset.play === "enter-saved-tavern" && context?.hubEntry) {
    openTavern(button.dataset.room,button.dataset.id);
    return;
  }
  if (button?.dataset.play === "hub-fresh-setup" && accountState().betaAdmin) { hubCreateMode = "fresh"; status = ""; redraw(); return; }
  if (button?.dataset.play === "hub-test-setup" && accountState().betaAdmin) { hubCreateMode = "test"; status = ""; redraw(); return; }
  if (button?.dataset.play === "hub-cancel-setup") { hubCreateMode = null; status = ""; redraw(); return; }
  if (button?.dataset.play === "forget-hub") {
    const roomId = button.dataset.id;
    if (!roomId || !confirm("Forget this tavern on this device?\n\nThe session stays online if it still exists — it just leaves your list.")) return;
    rooms = forgetRoom(roomId);
    roomsError = "Tavern forgotten.";
    redraw();
    return;
  }
  if (button?.dataset.play === 'dismiss-darkness') { darknessDismissed = button.dataset.id; redraw(); return; }
  if (button?.dataset.play === 'continue-defeated') { defeatedDismissed = true; redraw(); return; }
  if (button?.dataset.play === "show-recovery") { defeatedDismissed = false; redraw(); return; }
  if (button?.dataset.play === "recovery-create") {
    if (!fallenSeats(battle,controller,Boolean(table)).some(actor=>actor.id===button.dataset.id)) return;
    try { sessionStorage.setItem("wayfarer-replacement-return", JSON.stringify({
      route: location.hash, campaign: table?.state?.room?.hubSession ?? table?.id, fallen:button.dataset.id,
    })); } catch { /* the room remains reopenable */ }
    location.hash = "#characters/create-replacement";
    return;
  }
  if (button?.dataset.play === "recovery-resurrect") {
    const connection = table, fallenId = button.dataset.id;
    const retry = () => connection === table && fallenSeats(battle,controller,Boolean(table)).some(actor=>actor.id===fallenId);
    if (!freeResurrection || !retry()) return;
    void interact(async () => {
      if (!(await readGameSettings()).freeResurrection) {
        freeResurrection=false;
        throw new Error("Free resurrection is turned off.");
      }
      if (!retry()) throw new Error("This recovery seat is no longer available.");
      const revived = resurrectFallenCharacter(battle,map,fallenId,{controller,shared:Boolean(table)});
      selectedId = revived.id;
      resetActionSelection(); tool = category = "move";
      status = revived.name + " returned to life for free.";
    },{retryMove:retry});
    return;
  }
  if (button?.dataset.play === "recovery-return") {
    const connection=table, sceneKey=map.key, actorId=button.dataset.id;
    const canWithdraw=()=>table===connection && map.key===sceneKey && !isYpHub(map) &&
      canWithdrawDefeatedParty(battle,battle.actors.find(entry=>entry.id===actorId),controller,Boolean(table));
    if (!canWithdraw()) return;
    void interact(() => {
      if (!canWithdraw()) throw new Error("Your party can still continue.");
      if (battle.round && !battle.actors.some(actor=>isPlayerCharacter(actor) && actorIsUp(actor) && battle.order.includes(actor.id))) {
        battle.movement=null;
        battle.classReaction=null;
        endInitiative(battle);
      }
      if (isDelve(map)) finishDelve(battle,map,"defeated");
      pendingHubReturn = true;
    }, {cosmetic:true,retryMove:canWithdraw});
    return;
  }
  if (button?.dataset.play === "recover-stranded") {
    const actor=battle.actors.find(entry=>entry.id===button.dataset.id);
    if (!actor || actor.dead || actor.hp!==0 || battle.round || !canControl(actor) ||
      table && battle.controllers?.[actor.id]!==controller || partyHasRecoveryTurn(battle,actorPartyId(actor))) return;
    void interact(() => {
      recoverDownedCharacter(battle,actor,{assisted:isYpHub(map)});
      status = battle.log.at(-1);
    }, {cosmetic:true,remaining:0});
    return;
  }
  if (!button || pending) return;
  const { play, id } = button.dataset;
  if(play==="game-pause") {
    const connection=table,paused=!battle.pausedAt;
    if (!context?.game || connection && (!connection.canKick || connection.pausing)) return;
    if (!connection) {
      setGameplayPaused(battle,paused);
      if (paused) { clearTacticalInput(); queuedMove=null; }
      status="";
      saveBattle();
      redraw({soft:true});
      return;
    }
    connection.pausing=true;
    void pauseSession(connection.id,controller,paused).then(snapshot=>{
      if(table===connection)ingestLiveSnapshot(connection,snapshot);
    }).catch(error=>{
      if(table===connection){status=error.message;redraw({soft:true});}
    }).finally(()=>{connection.pausing=false;});
    return;
  }
  if (play === 'end') { requestEndTurn(button); return; }
  if (menu?.contains(button)) {
    if (document.activeElement === button) menu.querySelector("summary").focus({preventScroll:true});
    menu.open = false;
  }
  if (play === "delve-exit" || play === "delve-exit-cancel") {
    leaveDelve(play==="delve-exit-cancel");
    return;
  }
  if (play === "delve-boon") {
    const connection=table,sceneKey=map.key,actorId=button.dataset.actor;
    const hero=()=>battle.actors.find(entry=>entry.id===actorId);
    const canRetry=()=>table===connection && map.key===sceneKey && ownsForTravel(hero()) && boonPending(battle,map,hero());
    if(!canRetry())return;
    void interact(()=>{
      if(!canRetry())throw Error("That boon has already been settled.");
      takeBoon(battle,map,hero(),id);
      status=battle.log.at(-1);
    },{cosmetic:true,retryMove:canRetry});
    return;
  }
  if (play === "delve-summary-open") {
    summaryAsked=true;
    redraw({soft:true});
    return;
  }
  if (play === "delve-deeper") {
    const connection=table,sceneKey=map.key;
    const canRetry=()=>table===connection && map.key===sceneKey && canDelveDeeper(battle,map) && Boolean(delveExitView()?.actor);
    if(!canRetry())return;
    void interact(async ()=>{
      if(!canRetry())throw Error("Finish the fight and claim the boss chest before descending.");
      const actor=delveExitView().actor,online=table ? delvePresentPlayers(table.players) : undefined;
      if(!voteToDescend(battle,map,actor,online)){
        status="Waiting for the rest of the party to go deeper.";
        return;
      }
      await completeExpeditionTravel({travel:deeperDelveMap(battle,map)});
      status="The party descends. " + STAIRS_REST;
      playNotice("delve-stairs:" + map.key, "Down the stairs", STAIRS_REST);
    },{cosmetic:true,retryMove:canRetry});
    return;
  }
  if (play === "room-inspiration-use" || play === "room-inspiration-keep") {
    const pending = pendingRoomInspiration();
    if (!pending || pending.id !== id) return;
    const recipient = battle.actors.find(actor=>actor.id===pending.offer.actorId);
    if (!canControl(recipient) || table && battle.controllers?.[recipient.id] !== controller) return;
    const spend=play==="room-inspiration-use";
    const answer = pending.offer.kind==="empowered" ? spend ? await askToEmpowerDamage(pending.offer) : [] : spend;
    void interact(async () => {
      const current=pendingRoomInspiration();
      if (!current || current.id!==id) return;
      if (table && battle.controllers?.[current.offer.actorId]!==controller) return;
      if (battle.playerInspiration) {
        const committed=answerPlayerInspiration(battle,map,{answer,seat:table?.id ? controller : null});
        status=committed ? battle.log.at(-1) ?? status : battle.playerInspiration ? status : "The pending roll changed. Choose the action again.";
      } else if (await resolveEnemySweep({answer})===null) return {enemyResolutionCanceled:true};
    },{resolveRoll:true});
    return;
  }
  if(play==="party-sheet"){ inspectActor(id); return; }
  if(play==="party-portrait"){
    const previous=lastPortraitClick;
    const pointerClick=event.detail>0;
    // The first click can rebuild the roster, so a second click can land on a new button node.
    const consecutive=pointerClick && previous?.id===id && previous.scope===table &&
      event.timeStamp-previous.time<=430 && Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<=8;
    if(consecutive||event.detail===2){
      lastPortraitClick=null;
      inspectActor(id);
    }else{
      lastPortraitClick=pointerClick?{id,scope:table,time:event.timeStamp,x:event.clientX,y:event.clientY}:null;
      const actor=battle.actors.find(entry=>entry.id===id);
      if(!canSelectPartyMember(actor)) return;
      // Compact: tapping the selected character toggles the actions sheet (no table write needed).
      if(actor.id===selectedId){
        selectPartyMember(actor);
        redraw();
      }else{
        void interact(()=>selectPartyMember(actor));
      }
    }
    return;
  }
  lastPortraitClick=null;
  if (play === 'room-privacy') {
    const hidden = !button.dataset.private;
    button.disabled = true;
    void (async () => {
      try {
        await setRoomPrivacy(id, hidden);
        if (rooms.some(entry => entry.id === id)) rooms = rememberRooms([{ id, private: hidden }]);
        if (table?.id === id) table.private = hidden;
      } catch (error) {
        if (table?.id === id) tableMessage = error.message; else roomsError = error.message;
      } finally { redraw(); }
    })(); return;
  }
  if (play === 'delete-room') {
    if (deletingRoom) return;
    const roomId = id; ++roomListRequest; roomsLoading = false; deletingRoom = roomId; roomsError = ''; redraw();
    void (async () => {
      try {
        const snapshot = await readSession(roomId);
        const hub = snapshot.state.room?.kind === "hub" || snapshot.map?.module === "YPHub";
        const name = snapshot.state.room?.name || snapshot.map.title;
        if (!confirm(hub
          ? `Permanently delete this tavern?\n\nThis removes the shared Yawning Portal session and chat for everyone. This cannot be undone.`
          : `Permanently delete “${name}”?\n\nThis removes the saved adventure, chat, and uploaded room images for everyone. This cannot be undone.`)) return;
        await deleteRoom(roomId, snapshot.revision); rooms = forgetRoom(roomId); roomsError = hub ? 'Tavern deleted.' : 'Room deleted.';
      } catch (error) { if (error.status === 404) { rooms = forgetRoom(roomId); roomsError = 'Room removed.'; } else roomsError = error.message; }
      finally { deletingRoom = ''; if (context && !context.game) redraw(); }
    })(); return;
  }
  if (play === 'game-log') { partyOpen = false; toolsOpen = false; tableOpen = false; storyOpen = false; }
  if (play === 'game-log' && eventLogPlacement === 'hidden') { setEventLogMode('compact'); setActivityPlacement('chat'); return; }
  if (play === 'game-log' && eventLogPlacement === 'chat') {
    setEventLogMode('compact');
    const chat = table?.chat ?? localChat;
    if (chat && !chat.isOpen) chat.show();
    redraw();
    return;
  }
  if (['game-log', 'event-log-expand', 'event-log-toggle'].includes(play)) {
    const next = play === 'event-log-expand' ? eventLogMode === 'expanded' ? 'compact' : 'expanded' : eventLogMode === 'collapsed' ? 'compact' : 'collapsed';
    setEventLogMode(next);
    if (next === 'expanded') { toolsOpen = false; tableOpen = false; storyOpen = false; }
    redraw(); return;
  }
  if (play === 'hotbar-scroll') {
    const grid = root().querySelector('.hotbar-grid');
    grid?.scrollBy({ left: (id === 'back' ? -1 : 1) * Math.max(150, grid.clientWidth * .7), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    return;
  }
  if (play === 'hotbar-tools') { const open = !hotbarTools; resetActionSelection(); hotbarTools = open; category = 'move'; tool = 'move'; if (open && compactPlayUi()) actionsSheetOpen = true; redraw(); return; }
  if (play === 'hide-ui') { const menu = root()?.querySelector('.game-top-menu'); if (menu) menu.open = false; setCleanView(true); return; }
  if (play === 'keybinds') {
    const menu = root()?.querySelector('.game-top-menu'); if (menu) menu.open = false;
    const actor = selectedActor();
    // Closing hands focus back to the Menu button, where keys are ignored; let go of it.
    openKeybinds({who: actor?.name, onClose: () => { document.activeElement?.blur?.(); redraw(); },
      actions: actor && canControl(actor) ? hotbarEntries(actor).map(entry => ({id: 'action:' + entry.id, name: entry.name})) : []});
    return;
  }
  if (play === 'manual-dice') {
    const menu = root()?.querySelector('.game-top-menu'); if (menu) menu.open = false;
    manualDice = !manualDice;
    try { localStorage.setItem("wayfarer-manual-dice", manualDice ? "1" : "0"); } catch { /* storage unavailable */ }
    status = manualDice ? "Typing your own rolls. Actions will ask for each die." : "The game rolls the dice.";
    redraw(); return;
  }
  if (play === 'hotbar-expand') { hotbarExpanded = !hotbarExpanded; redraw(); return; }
  if (play === 'actions-open') { actionsSheetOpen = true; redraw(); return; }
  if (play === 'actions-close') { actionsSheetOpen = false; redraw(); return; }
  if (play === 'actions-back') {
    // Return to the actions sheet without canceling the current aim (selection stays highlighted).
    actionsSheetOpen = true;
    redraw();
    return;
  }
  if (play === 'hotbar-cancel') {
    resetActionSelection(); category = 'move'; tool = 'move';
    if (compactPlayUi()) actionsSheetOpen = true;
    redraw(); return;
  }
  if (play === 'hotbar-tab' || play === 'hotbar-filter') {
    resetActionSelection(); category = 'move'; tool = 'move';
    if (play === 'hotbar-tab') { hotbarTab = id; hotbarFilter = ''; if (id==='scroll') hotbarSearch=''; }
    else {
      hotbarFilter = toggleHotbarFilter(hotbarFilter, id);
      hotbarTab = parseHotbarFilters(hotbarFilter).some(part => /^(slot|pact):/.test(part)) ? 'spell' : 'all';
    }
    if (play === 'hotbar-tab' && id === 'weapon') {
      const first = hotbarEntries().find(entry => entry.mode === 'weapon' && entry.usable);
      if (first) { dmTool = dmMoving = ""; hotbarSelection = first.id; combatChoice = String(first.index); category = 'weapon'; }
    }
    redraw(); return;
  }
  if (play === 'identify-from-scroll') {
    const actor=selectedActor(), entry=hotbarEntries(actor).find(item=>item.id===hotbarSelection);
    if (!entry?.data.castUsage?.identify || entry.reason) return;
    const scrollKey=entry.data.castUsage.scroll;
    void interact(() => {
      manageRoomItem(battle.actors.find(item=>item.id===actor.id),id+':identify',{scrollKey});
      resetActionSelection(); category='move';
    }).then(saved=>{ if(saved)publishRoomItems(actor.id); });
    return;
  }
  if (play === 'hotbar-select') {
    const entry = hotbarEntries().find(entry => entry.id === id);
    if (!entry) return;
    if (entry.inspect) {
      const actor = selectedActor(); document.dispatchEvent(new CustomEvent('wayfarer:inspect', {
        detail: structuredClone({
          ...actor,
          tokenImage: partyTokenImage(actor), tokenSession: table?.id, sharedSheet: table ? battle.sheets?.[actor.id] : undefined
        })
      })); return;
    }
    // Choosing an action puts a DM tool away, so the next click on the map is the action’s.
    dmTool = dmMoving = "";
    if (entry.reason) {
      status = entry.reason;
      const actor = selectedActor();
      const sheet = actor && /attack bonus.*sheet/i.test(entry.reason)
        ? {label:'Open character sheet',run:()=>inspectActor(actor.id)} : undefined;
      playNotice('action-unavailable',entry.name,entry.reason,sheet);
      redraw({soft:true});
      return;
    }
    if (entry.actionId==='maneuver:talk') playHint('talk','Talking down a foe',
      'Choose Persuade or Intimidate, then pick a visible foe within 30 ft. Weaker, isolated and leaderless foes may listen.');
    if (entry.actionId === 'hatch') { openHatch(selectedActor(), entry.eggId); return; }
    resetActionSelection(); tool = 'move'; category = 'move';
    if (entry.instant) {
      interact(() => {
        const actor = selectedActor(); requireControl(actor);
        if (entry.actionId === 'hide') {
          hideAction(battle,actor,map);
          if (!battle.round && !condition(actor,'Hidden')) {
            const watcher=usesAdventureStealth(map) ? adventureObserver(actor) :
              battle.actors.find(enemy=>!ambushHoldingFire(battle,enemy) && enemySpotsExplorer(battle,map,actor,enemy));
            if (watcher) beginCombat(actor,watcher,true);
          }
        }
        else if (entry.mode === 'feature') {
          useClassAction(battle, actor, entry.actionId, { map });
          const surge=entry.actionId==='rage' && pendingWildSurgeAction(actor);
          if (surge) {
            hotbarSelection='feature:'+surge;
            featureChoice=surge;
            category='feature';
          }
        }
        else if (entry.mode === 'passive') {
          const reaction = reactionManeuvers.find(({id})=>entry.actionId==="maneuver-"+id);
          if (reaction) {
            const toggles = actor.maneuverReactions ??= {};
            toggles[reaction.id] = !toggles[reaction.id];
          }
          if (entry.actionId === 'deflect-energy') actor.deflectEnergyArmed = !actor.deflectEnergyArmed;
          if (entry.actionId === 'song-defense') actor.songDefenseArmed = !actor.songDefenseArmed;
          if (entry.actionId === 'deflect-hand') actor.freeHand = !actor.freeHand;
          if (entry.actionId === 'cutting-words') actor.cuttingWords = !actor.cuttingWords;
          if (entry.actionId === 'war-echoes') actor.warEchoesArmed = !actor.warEchoesArmed;
          if (entry.actionId === 'arm-inspiration') actor.inspirationArmed = !actor.inspirationArmed;
          if (entry.actionId === 'arm-power') actor.powerAttackArmed = !actor.powerAttackArmed;
          if (entry.actionId === 'arm-luck') actor.luckArmed = !actor.luckArmed;
          if (entry.actionId === 'arm-nonlethal') actor.nonlethal = !actor.nonlethal;
          if (entry.actionId === 'arm-stun') actor.stunArmed = !actor.stunArmed;
          if (entry.actionId === 'arm-mastery-of-death') actor.masteryOfDeathArmed = actor.masteryOfDeathArmed === false;
          if (entry.actionId === 'arm-verdant') actor.verdantArmed = !actor.verdantArmed;
          if (entry.actionId === 'arm-thundermonger') actor.thundermongerArmed = actor.thundermongerArmed === false;
          if (entry.actionId === 'arm-devastating') actor.devastatingBlastsArmed = actor.devastatingBlastsArmed === false;
          if (entry.actionId === 'arm-reaction' && entry.reactionRef) armReaction(actor, entry.reactionRef);
          if (entry.actionId === 'disarm-reaction' && entry.reactionRef) disarmReaction(actor, entry.reactionRef);
        }         else if (entry.actionId === 'help-up') helpUp(battle, actor, battle.actors.find(target => target.id === entry.targetId), map);
        else if (entry.actionId === 'wake') wakeCreature(battle, actor, battle.actors.find(target => target.id === entry.targetId));
        else if (entry.actionId === 'pocket-familiar') pocketFamiliar(battle,actor);
        else if (entry.actionId === 'pet') { callPet(battle,actor,entry.petKind); syncRewardSheets(battle); }
        else if (entry.actionId === 'sustain-spell') sustainCustomSpell(battle,actor,null,map);
        else if (entry.actionId === 'witch-bolt') sustainWitchBolt(battle, actor, map);
        else if (entry.actionId === 'end-concentration') endConcentration(battle, actor);
        else if (entry.actionId === 'search') {
          if (!resolveInspiredAction(actor,(state,random)=>searchRegion(state,state.actors.find(entry=>entry.id===actor.id),map,random))) return;
        }
        else if (entry.actionId.startsWith('maneuver:')) useManeuver(battle, actor, entry.actionId.slice(9), null, map);
        else turnAction(battle, actor, entry.actionId);
        status = battle.log.at(-1) ?? '';
      }, { cosmetic: entry.mode === 'passive' });
    } else {
      hotbarSelection = entry.id;
      if (entry.index != null) { combatChoice = String(entry.index); category = entry.data?.castUsage?.identify ? 'identify-scroll' : entry.mode; }
      if (entry.mode === 'feature') { featureChoice = entry.actionId; category = 'feature'; }
      if (entry.mode === 'dominate') category = 'dominate';
      if(entry.actionId==='control-spell-zone'){controlledZone=entry.zoneId;category='spell-zone';}
      if(['sustain-spell','recall-familiar','familiar-help'].includes(entry.actionId))category=entry.actionId;
      if(entry.actionId?.startsWith('maneuver:')){category='maneuver';pendingManeuver=entry.options&&entry.aimed?entry.options[0].id:entry.actionId.slice(9);}
      if(entry.actionId==='zone-beam'){controlledZone=entry.zoneId;category='zone-beam';}
      if(entry.mode==='spell'){spellSquare=null;spellEnd=null;spellWallForm='wall';const rule=customSpellRule(entry.data.reference||entry.data.key);spellHotSide=rule?.shape==='ring'||spellWallForm==='ring'?'inside':'left';}
      if(entry.controlZone){controlledZone=entry.controlZone;category='spell-zone-choice';}
      if (entry.actionId === 'interact') {
        category = 'interact';
        objectTarget = selectUnderfootObject(selectedActor());
        bodyPlacement = '';
      }
      if (entry.actionId === 'investigate') { category = 'investigate'; featureTargetId = ''; }
      if (entry.actionId === 'use-feature') { category = 'use-feature'; featureTargetId = ''; }
      if (entry.actionId === 'jump') { category = 'jump'; }
      if (entry.actionId === 'throw-flask') { category = 'flask'; spellSquare = null; }
      if (entry.mode === 'potion') potionUse = 'drink';
      if (entry.mode === 'spell') {
        const levelFilters = parseHotbarFilters(hotbarFilter).filter(part => /^(slot|pact):/.test(part));
        const exact = levelFilters.find(part => part.startsWith('slot:') && Number(part.slice(5)) === entry.level)
          || levelFilters.find(part => part.startsWith('pact:') && Number(part.slice(5)) >= entry.level);
        if (exact) castSlot = exact.startsWith('pact:') ? exact : exact.slice(5);
      }
      // Compact: leave the action sheet so the map stays clear while aiming/confirming.
      if (compactPlayUi()) actionsSheetOpen = false;
      redraw();
    }
    return;
  }
  if (play === "dice-effects") { combatCues.toggleDice(); redraw(); return; }
  if (play === "pixel-effects") { setPixelSettings({effects: nextOf(EFFECT_MODES, pixelSettings().effects)}); redraw(); return; }
  if (play === "pixel-ambient") { setPixelSettings({ambient: nextOf(AMBIENT_LEVELS, pixelSettings().ambient)}); redraw(); return; }
  if (play === "pixel-weather") {
    const weather = {...pixelSettings().weather};
    const next = nextOf(["", "off", ...Object.keys(PIXEL_WEATHER)], weather[map.key] ?? "");
    if (next) weather[map.key] = next; else delete weather[map.key];
    setPixelSettings({weather});
    redraw();
    return;
  }
  if (play === "emote-toggle") { emotes.toggle(button); return; }
  if (play === "dice-preview") { combatCues.previewDice(viewerSceneActor()?.id); return; }
  if (play === 'game-rest') {
    restOpen = !restOpen; partyOpen = false; toolsOpen = false; tableOpen = false; storyOpen = false; shopOpen = false;
    restDraft=undefined;
    const closeActions=restOpen && compactPlayUi() && actionsSheetOpen;
    if (closeActions) actionsSheetOpen=false;
    if (restOpen && restTableChoices(map).loading) {
      void loadRestEncounters().then(() => { if (root() && restOpen && !syncGameFlyout()) redraw(); })
        .catch((error) => { status = error.message; if (root()) redraw(); });
    }
    if (closeActions || interruptedCamp(battle,map,selectedActor())) redraw({soft:true});
    else if (!syncGameFlyout() || flyoutTouchesNearbyActions()) redraw();
    return;
  }
  if (play === 'short-rest' || play === 'long-rest') {
    void attemptRest(play==='long-rest',button.closest('.rest-flyout'));
    return;
  }
  if (play === 'rest-tiny-hut') {
    void interact(()=>{
      const actor=selectedActor(),spell=tinyHutRitual(actor);
      requireControl(actor);
      if (!spell) throw Error('Select a character who can cast Tiny Hut as a ritual.');
      castSpell(battle,actor,null,spell,0,{map,ritual:true});
      status=battle.log.at(-1);
    },{remaining:0});
    return;
  }
  if (play === 'try-again') {
    if (map.module !== "training") return;
    void interact(async () => {
      const leader = battle.actors.find((actor) => actor.side === 'party' && canControl(actor)) ?? selectedActor();
      requireControl(leader);
      battle = boardViewFor(map.key)?.setup(newBattle()) ?? await resetSceneBoard(battle, map, { populate: populateScene, training: trainingActors, reviveParty: true });
      tokenMotion.reset(); queuedMove = null; objectTarget = null; bodyPlacement = '';
      resetActionSelection(); category = 'move'; tool = 'move';
      selectedId = battle.actors.find((actor) => actor.side === 'party' && actorIsUp(actor) && canControl(actor))?.id
        ?? battle.actors.find((actor) => actor.side === 'party' && actorIsUp(actor))?.id ?? '';
      defeatedDismissed = false;
      status = 'Encounter reset. Try again.'; log(battle, status);
    }, { remaining: 0 });
    return;
  }
  if (play === 'game-chat') {
    restOpen = false; partyOpen = false; toolsOpen = false; tableOpen = false; storyOpen = false;
    if (eventLogPlacement === 'hidden') setActivityPlacement('chat');
    (table?.chat ?? localChat)?.toggle();
    redraw();
    return;
  }
  if (play === 'game-party') {
    restOpen = false; partyOpen = !partyOpen; toolsOpen = false; tableOpen = false; storyOpen = false; shopOpen = false;
    if (!syncGameFlyout() || flyoutTouchesNearbyActions()) redraw();
    return;
  }
  if (play === 'game-tools') {
    if (isYpHub(map)) return;
    restOpen = false; partyOpen = false; toolsOpen = !toolsOpen; tableOpen = false; storyOpen = false;
    const draftsCleared = !toolsOpen && (gridDraft || artFitDraft || tool !== 'move');
    if (!toolsOpen) { tool = 'move'; gridDraft = null; artFitDraft = null; }
    if (!syncGameFlyout({ paint: Boolean(draftsCleared) }) || flyoutTouchesNearbyActions()) redraw();
    return;
  }
  if (play === 'edit-walls') {
    if (isYpHub(map)) return;
    toolsOpen = false; tool = 'move'; resetActionSelection(); wallEditor.setMode('draw'); redraw(); return;
  }
  if(play==='flask-pick'){flaskChoice=id;redraw();return;}
  if(play==='flask-throw'){
    void interact(()=>{const actor=selectedActor();requireControl(actor);throwChosenFlask(actor);});
    return;
  }
  if(play==='maneuver-pick'){
    const entry=hotbarEntries(selectedActor()).find(entry=>entry.id===hotbarSelection);
    if(entry?.aimed){pendingManeuver=id;redraw();return;}
    void interact(()=>{
      const actor=selectedActor();
      requireControl(actor);
      useManeuver(battle,actor,id,null,map);
      status=battle.log.at(-1)??'';
      resetActionSelection();
      category='move';
    });
    return;
  }
  if(play==='sphere-control'){category='spell-zone';tool='move';pendingSquare=null;redraw();return;}
  if(play==='sphere-recast'){category='spell';controlledZone=null;spellSquare=null;redraw();return;}
  if (play === 'reset-fog-memory') { void interact(() => { forgetExploration(battle); delete battle.fogMemoryByActor; rememberVision(battle, map); saveExplored(battle, map); }, { cosmetic: true }); return; }
  if (play === "toggle-fog") {
    if (!canToggleFog()) {
      status = "Only a beta admin can turn fog off (for testing).";
      redraw();
      return;
    }
    void interact(() => { battle.fogEnabled = !(battle.fogEnabled ?? fogOfWarEnabled); }, { cosmetic: true }); return;
  }
  if (play === "altitude-up" || play === "altitude-down" || play === "altitude-land") {
    const actor = battle.actors.find(one => one.id === button.dataset.id) ?? selectedActor();
    if (!actor || !canControl(actor)) return;
    const force = hostRole() && !canFly(actor);
    void interact(() => {
      syncAbsoluteAltitude(battle, actor);
      const current = altitudeOf(actor);
      const next = play === "altitude-land" ? 0
        : play === "altitude-up" ? current + 5
        : Math.max(0, current - 5);
      changeAltitude(battle, actor, next, map, { force: force || play === "altitude-land" });
      clampAltitude(battle, map, actor);
    });
    return;
  }
  if (play === "toggle-dm-artwork") {
    void interact(() => {
      battle.showDmArtwork = !battle.showDmArtwork;
      loadArtwork(map);
    }, { cosmetic: true });
    return;
  }
  if (play === 'tactical-inspect') { if (tacticalAim?.enemy) inspectActor(tacticalAim.enemy.id); return; }
  if (play === 'tactical-confirm') {
    if (pendingSquare || touchAim?.confirm) {
      const {x,y,region}=pendingSquare ?? touchAim;
      pendingSquare=touchAim=null;
      return interactCell(x,y,region);
    }
    return;
  }
  if (play === 'tactical-ping' || play === 'tactical-ping-cancel') {
    if (play==='tactical-ping') sendTacticalPing(button.dataset.kind,pingPoint);
    pingPoint=null;
    updateTacticalReadout();
    return;
  }
  if (play === "commit-move") {
    if (pendingSquare) {
      const { x, y, region } = pendingSquare;
      pendingSquare = null;
      interactCell(x, y, region);
    }
    return;
  }
  if (play === "retry-session") { if (table?.error) connectTable(table); return; }
  if (play === "game-table") {
    restOpen = false; partyOpen = false; tableOpen = !tableOpen; shopOpen = false;
    const draftsCleared = tableOpen && (gridDraft || artFitDraft || tool !== "move");
    if (tableOpen) { toolsOpen = false; storyOpen = false; tool = "move"; gridDraft = null; artFitDraft = null; }
    if (!syncGameFlyout({ paint: Boolean(draftsCleared) }) || flyoutTouchesNearbyActions()) redraw();
    return;
  }
  if (play === "game-story") {
    restOpen = false; partyOpen = false; storyOpen = !storyOpen; shopOpen = false;
    const draftsCleared = storyOpen && (gridDraft || artFitDraft || tool !== "move");
    if (storyOpen) { toolsOpen = false; tableOpen = false; tool = "move"; gridDraft = null; artFitDraft = null; }
    if (!syncGameFlyout({ paint: Boolean(draftsCleared) }) || flyoutTouchesNearbyActions()) redraw();
    return;
  }
  if (play === "game-category") {
    category = id;
    tool = "move";
    resetActionSelection();
    redraw();
    return;
  }
  if (play === "host-session") { if (!table) hostTable(); return; }
  if ((play === "kick-player" || play === "kick-character") && table?.canKick) {
    const connection=table;
    const who = play === "kick-player" ? {target: id} : {actorId: id};
    const name = play === "kick-player"
      ? table.players?.find(entry => entry.id === id)?.username ?? "this player"
      : battle.actors.find(actor => actor.id === id)?.name ?? "this character";
    const delve=isDelve(map);
    if (!confirm(play === "kick-player"
      ? `Remove ${name} from this ${delve ? "delve" : "room"}? Their characters leave the party. They can use the room link to rejoin.`
      : `Remove ${name} from ${delve ? "this delve" : "the party"}?`)) return;
    void (async()=>{
      try {
        const result=await kickFromRoom(connection.id,controller,who);
        if (connection!==table) return;
        const snapshot=await retryRoomRequest(()=>readSession(connection.id,connection.revision));
        if (connection!==table) return;
        if (snapshot) ingestLiveSnapshot(connection,snapshot);
        if (who.target) connection.players=connection.players.filter(player=>player.id!==who.target);
        status=result.removed?.length ? result.removed.join(", ")+" removed." : name+" removed.";
        setTableMessage(status);
        if (!connection.writing) redraw({soft:true});
      } catch(error) {
        if (connection===table) {
          status=error.message;
          setTableMessage(status);
          if (!connection.writing && partyOpen) redraw({soft:true});
        }
      }
    })();
    return;
  }
  if (play === "copy-session" && table) {
    const input = root().querySelector("#session-link");
    Promise.resolve().then(() => navigator.clipboard.writeText(inviteURL(table.id)))
      .then(() => setTableMessage("Invite link copied."), () => { input.select(); setTableMessage("Copy the selected invite link."); });
    return;
  }
  if (play === "archive-picker") { root().querySelector("#play-archive-file").click(); return; }
  if (play === "art") { root().querySelector("#play-art").click(); return; }
  if (play === 'potion-use') { potionUse = id === 'throw' ? 'throw' : 'drink'; redraw(); return; }
  if (play === 'world-select') {
    interactionPosition = null; objectTarget = { type: button.dataset.type, id }; bodyPlacement = '';
    if (worldObject()?.sealed) playHint('sealed-chest','Opening a chest','Stand beside the chest and choose Open chest. Players nearby can claim the loot.');
    redraw();
    return;
  }
  if (play === 'feature-select') { featureTargetId = id; redraw(); return; }
  if (play === 'door-toggle') {
    performDoorToggle(id);
    return;
  }
  if (play === 'door-open-quietly') {
    performDoorToggle(id,null,{quiet:true});
    return;
  }
  if (play === 'door-listen') {
    const scope=combatPresentationScope();
    let heardMovement=false;
    void interact(()=>{
      const actor=selectedActor();
      requireControl(actor);
      const door=nearbyInteractableDoors(actor).find(entry=>entry.id===id);
      status=listenAtDoor(battle,map,actor,door,Math.random,()=>{heardMovement=true;});
    }).then(saved=>{
      if(saved!==false&&heardMovement&&context?.game&&!document.hidden&&scope===combatPresentationScope()){
        void playSound('door-listen',{volume:.34});
      }
    });
    return;
  }
  if (play === 'feature-investigate' || play === 'feature-use') {
    const kind = play === 'feature-investigate' ? 'investigate' : 'use-feature';
    void interact(() => {
      const actor = selectedActor();
      requireControl(actor);
      const feature = sceneFeatures().find((entry) => entry.id === featureTargetId);
      if (!feature) throw new Error("Choose something to interact with.");
      const inReach = featureReachCheck(feature, kind);
      if (approachThenAct(actor, inReach, { kind, featureId: feature.id })) return;
      if (!resolveFeatureInteraction(actor,feature,kind)) return;
      status = battle.log.at(-1) ?? '';
    });
    return;
  }
  if (['trade-start', 'trade-offer', 'trade-accept', 'trade-withdraw', 'trade-cancel'].includes(play)) { void runTradeAction(play, id); return; }
  if (play === 'loot-join' || play === 'loot-pass') {
    const roll=battle.lootRolls?.find(entry=>entry.id===id);
    if(!roll)return;
    void interact(() => {
      if(play==='loot-pass' || roll.eligible){
        const latest=battle.lootRolls?.find(entry=>entry.id===id);
        if(!latest)throw Error('That has already been handed out.');
        const ids=play==='loot-pass' ? latest.claimants : latest.eligible;
        const actor=battle.actors.find(entry=>ids?.includes(entry.id)&&ownsForTravel(entry));
        if(!actor)throw Error('That roll belongs to another player.');
        if(play==='loot-pass')passLootRoll(battle,actor,id);
        else joinLootRoll(battle,actor,id,map);
        status=battle.log.at(-1);
        return;
      }
      const actor = selectedActor(); requireControl(actor);
      const roll = battle.lootRolls?.find(entry => entry.id === id), source = roll && lootSource(battle, roll.sourceId);
      if (!source) throw new Error("That has already been handed out.");
      const inReach = who => worldReach(who, source);
      if (approachThenAct(actor, inReach, { kind: play, rollId: id, targetId: source.id, targetType: source.side ? 'body' : 'treasure' })) return;
      joinLootRoll(battle, actor, id, map);
      status = battle.log.at(-1);
    },{cosmetic:play==='loot-pass' || Boolean(roll.eligible),
      retryMove:()=>Boolean(battle.lootRolls?.some(entry=>entry.id===id))}); return;
  }
  if (['world-open', 'world-loot', 'world-loot-item', 'world-carry', 'world-drag', 'world-drop', 'world-place', 'world-throw', 'world-help'].includes(play)) {
    if (play === 'world-place' || play === 'world-throw') { bodyPlacement = play === 'world-throw' ? 'throw' : 'place'; status = 'Choose an open map square ' + (bodyPlacement === 'throw' ? 'within 20 feet.' : 'within 5 feet.'); redraw(); return; }
    void interact(() => {
      const actor = selectedActor(); requireControl(actor); const source = worldObject();
      if (!source) throw new Error("Choose a body or treasure.");
      // Drop / place actions are already attached — no approach needed.
      const needsReach = ['world-open', 'world-loot', 'world-loot-item', 'world-carry', 'world-drag', 'world-help'].includes(play);
      const lootIndex = play === 'world-loot-item' ? Number(button.dataset.index) : null;
      if (needsReach) {
        const inReach = (who) => worldReach(who, source)
          || (source.carriedBy === who.id || source.draggedBy === who.id);
        if (approachThenAct(actor, inReach, { kind: play, targetId: source.id, targetType: objectTarget?.type, index: lootIndex })) return;
      }
      if (play === 'world-open') openChest(battle, actor, source, map);
      if (play === 'world-loot' || play === 'world-loot-item') takeLoot(battle, actor, source, map, lootIndex);
      if (play === 'world-carry') carryBody(battle, actor, source, map);
      if (play === 'world-drag') dragBody(battle, actor, source, map);
      if (play === 'world-drop') dropBody(battle, actor, source, map);
      if (play === 'world-help') helpUp(battle, actor, source, map);
      status = battle.log.at(-1);
    }); return;
  }
  if (play === "inspect-marker") {
    const marker = battle.markers?.find((entry) => entry.id === id);
    if (marker) document.dispatchEvent(new CustomEvent("wayfarer:marker", { detail: marker }));
    return;
  }
  if (play === "inspect") { inspectActor(id); return; }
  if (play === "enter-game") {
    pending = true;
    redraw();
    launchGame().catch((error) => { status = error.message; }).finally(() => { pending = false; redraw(); });
    return;
  }
  if (["tavern-game","tavern-stake","tavern-bet","tavern-game-tab"].includes(play)) {
    playTavernGame(play,id);
    return;
  }
  if (play === "tavern-close") { stopSound("wheel"); tavernTalk = null; shopOpen = false; redraw(); return; }
  if (play === "shop-close") { closeQuartermaster(); return; }
  if (play === "locker-close") { closeFootlocker(); return; }
  if (play === "locker-move") { void moveFootlockerItem(button.dataset); return; }
  if (play === "shop-mode") {
    if (id !== shopMode && (id === "buy" || id === "sell")) {
      shopMode = id;
      redraw({soft:true});
      const panel = root()?.querySelector(".shop-flyout");
      if (panel) {
        panel.scrollTop = 0;
        panel.querySelector('[data-play="shop-mode"][aria-pressed="true"]')?.focus({preventScroll:true});
      }
    }
    return;
  }
  if (play === "shop-step") {
    const button = event.target.closest("[data-play]");
    if (button.getAttribute("aria-disabled") === "true") return;
    const row = button.closest("[data-shop-offer]");
    const current = Number(row.querySelector(".shop-qty").value) || 1;
    updateShopQuantity(row,current+Number(button.dataset.step),shopQuantities);
    return;
  }
  if (play === "shop-buy" || play === "shop-sell") {
    if(battle.pausedAt){status="The game is paused.";redraw({soft:true});return;}
    const button = event.target.closest("[data-play]");
    const row = button.closest("[data-shop-offer]");
    const quantity = updateShopQuantity(row,row.querySelector(".shop-qty").value,shopQuantities);
    void buyFromQuartermaster(play === "shop-buy" ? "buy" : "sell", id, quantity);
    return;
  }
  if (play === "level-up") {
    const actor = battle.actors.find(entry => entry.id === id);
    const record = importedCharacter(actor);
    if (!record || !levelOfferFor(actor)) return;
    document.dispatchEvent(new CustomEvent("wayfarer:request-level-up", {detail:{characterId:record.id}}));
    return;
  }
  if (play === "dismiss-fixture") { fixtureDismissed = button.dataset.id; valeAsked = ''; redraw(); return; }
  if (play === "quest-look") {
    // Swing the camera over to a place the party has heard of; nobody moves.
    const lead = questView(battle,map,selectedActor())?.leads.find(entry => entry.id === button.dataset.id);
    const home = cameraToken() ?? cameraActorPoint({x:map.pixel.quest.camp.x,y:map.pixel.quest.camp.z});
    camera?.control("token", lead ? cameraActorPoint({x:lead.x,y:lead.z}) : home);
    redraw({soft:true});
    return;
  }
  if (play === "fixture-use" && button.dataset.id.startsWith("egg|")) {
    const [, owner, egg] = button.dataset.id.split("|");
    return openHatch(battle.actors.find(actor => actor.id === owner), egg);
  }
  if (play === "fixture-use" && button.dataset.id.startsWith("chest|")) {
    const id = button.dataset.id.slice(6);
    return interact(() => {
      const actor = selectedActor();
      requireControl(actor);
      const source = visibleMarkers().find(marker => marker.id === id && marker.type === 'treasure');
      if (!source) throw new Error('That chest is gone.');
      openChest(battle, actor, source, map);
      status = battle.log.at(-1);
    });
  }
  if (play === "fixture-use" && button.dataset.id.startsWith("climb|")) {
    const id = button.dataset.id.slice(6), actor = selectedActor();
    const found = actor && climbsAt(battle, actor.x, actor.y).find(entry => entry.link.id === id);
    if (!found) return;
    // A ladder or a rope is just a walk to its other end; rock is a roll.
    if (climbsFreely(actor, found.link)) {
      resetActionSelection();
      category = "move";
      return interactCell(found.to.x, found.to.y, regionAt(map, ...cellCenter(map, found.to)) ?? null);
    }
    return interact(() => {
      const climber = selectedActor();
      requireControl(climber);
      climbRock(battle, climber, id, map);
      status = battle.log.at(-1);
    });
  }
  if (play === "fixture-use" && button.dataset.id.startsWith("drop|")) {
    const [x, y] = button.dataset.id.slice(5).split(":").map(Number);
    return interact(() => {
      const actor = selectedActor();
      requireControl(actor);
      dropDown(battle, actor, x, y, map);
      status = battle.log.at(-1);
    });
  }
  if (play === "fixture-use" && button.dataset.id.startsWith("road|")) {
    const choice = button.dataset.id.slice(5);
    return interact(() => {
      const actor = roadHero();
      requireControl(actor);
      const before = battle.log.at(-1), newsBefore = battle.delveNews?.length;
      const outcome = useRoad(battle, map, actor, choice);
      status = battle.log.at(-1);
      if (battle.delveNews?.length === newsBefore) delveNotice(actor.name, before);
      tellScenes();
      if (outcome?.ambush) beginCombat(outcome.ambush.hero, outcome.ambush.foe, !outcome.ambush.unaware);
    });
  }
  if (play === "fixture-use" && button.dataset.id.startsWith("vale|")) {
    const [, verb, arg = ""] = button.dataset.id.split("|");
    return useVale(verb, arg, event);
  }
  if (play === "vale-journal") return openValeJournal();
  if (play === "world-map") return openWorldSheet();
  if (play === "field-journal") return openRecords();
  if (play.startsWith("bout-")) return useBout(play, button.dataset);
  if (play === "fixture-use") {
    const [id, choice] = button.dataset.id.split("|");
    return interact(() => {
      const actor = selectedActor();
      requireControl(actor);
      const before = battle.log.at(-1), newsBefore = battle.delveNews?.length;
      useFixture(battle, map, actor, id, choice);
      status = battle.log.at(-1);
      // Whatever that woke starts its fight now, and says why.
      if(!tellOfSleepers() && battle.delveNews?.length===newsBefore)delveNotice(actor.name, before);
    });
  }
  if (play === "delve-snooze") { delveSnoozed = button.dataset.id; redraw({soft:true}); return; }
  if (play === "delve-cancel" || play === "delve-vote") {
    const chosen = selectedActor();
    const who = chosen && ownsForTravel(chosen) ? chosen : battle.actors.find(other => other.side === "party" && ownsForTravel(other));
    if (!who) return;
    const actorId = who.id, vote = button.dataset.id;
    const check = delveCheck(battle, who, delveBoardScope()), planBefore = delvePlan(battle, actorPartyId(who))?.id;
    const sameCheck = () => {
      const latest = delveCheck(battle, battle.actors.find(other => other.id === actorId), delveBoardScope());
      return check.step === latest.step && check.theme === latest.theme && sameDelveRoster(check.roster, latest.roster) &&
        delvePlan(battle, actorPartyId(who))?.id === planBefore;
    };
    void interact(async () => {
      const actor = battle.actors.find(other => other.id === actorId);
      requireControl(actor);
      if (play === "delve-cancel") { cancelDelveCall(battle, actor); status = "You called off the delve."; return; }
      const plan = setDelveReady(battle, actor, vote === "delve-ready", Math.random, delveBoardScope());
      status = plan ? "Everyone is ready. The floor opens." : "";
      if (!plan) { scheduleSoftRedraw(); return; }
      const destinationMap = delveDeparture(battle, actor, plan);
      if (table) pendingHubDepart = { destinationMap, plan, fresh: true };
      else {
        await sendParty(plan);
        await completeExpeditionTravel({ travelExpedition: destinationMap });
      }
    }, { remaining: 6, retryMove: sameCheck, cosmetic: true,
      command: play === "delve-vote" && table ? createActionCommand("delve-ready", actorId, { vote, step: check.step }) : undefined });
    return;
  }
  if (play === "monster-style") { setMonsterSprites(!monsterSprites()); redraw(); return; }
  if (play === "ui-skin") { chooseSkin(skinChosen() === "carved" ? "plain" : "carved"); redraw(); return; }
  if (play === "first-person") {
    const switchView = root()?.querySelector('#play-grid')?.switchView;
    if (switchView) switchView(); else chooseFirstPerson(!firstPersonChosen());
    return;
  }
  if (play === "dungeon-view" && hasDungeonView(map)) { setDungeonView(!dungeonView); redraw(); return; }
  if (play === "turn-alerts") {
    void turnNudge.toggle().then(state => {
      status = state === 'on' ? "You'll get a silent notification when it's your turn in a background tab." :
        state === 'blocked' ? "Notifications are blocked by your browser. The tab title will still flag your turn." : "Turn alerts off.";
      redraw();
    });
    return;
  }
  if (play === "session-chronicle") {
    chronicleOffer = compileSessionChronicle(battle, map, {partyId: adventureViewerParty()});
    redraw();
    return;
  }
  if (play === "dismiss-chronicle") {
    const seen=table?.chronicleAt;
    chronicleOffer=null;
    redraw({soft:true});
    if(table&&seen)localStorage.setItem('wayfarer-chronicle:'+controller+':'+table.id,String(seen));
    return;
  }
  if (play === "hub-action" && id.startsWith("talk-patron:") && openTavernTalk(id.slice(12))) return;
  if (play === "hub-action" && id === "cellar-cask" && openTavernTalk("cellar-cask")) return;
  if (play === "hub-action" && id === "delve-board" && openTavernTalk("delve-board")) return;
  if (play === "hub-action" && id === "footlocker") { openFootlocker(); return; }
  if (play === "hub-action" && id === "bar-ledger") {
    if (accountLedger()) openLedger();
    else { status = "Sign in with Google to keep a Ledger."; redraw(); }
    return;
  }
  if (play === "hub-action" && (id === "talk-durnan" || id === "homecoming")) { greetDurnan(); return; }
  if (play === "tavern-choice") {
    if (id === "quartermaster" && tavernTalkModel(selectedActor()) && canControl(selectedActor())) {
      shopOpen = true; townShop = ''; restOpen = false; storyOpen = false; partyOpen = false; toolsOpen = false; tableOpen = false;
      actionsSheetOpen = false;
      shopMode = "buy";
      shopQuantities.clear();
      status = "";
      redraw({soft:true});
      root()?.querySelector('.shop-flyout [data-play="shop-close"]')?.focus({preventScroll:true});
      return;
    }
    const talk = tavernTalk;
    if (!talk || !tavernTalkModel(selectedActor())) return;
    if (id === "christmas-done") { talk.remembering = false; talk.reply = ""; redraw(); return; }
    if(talk.place==='obaya'&&id.startsWith('identify:')){
      void interact(()=>manageRoomItem(selectedActor(),id.slice('identify:'.length)+':identify'));
      return;
    }
    let waiting = false;
    const readyVote = talk.place==="delve-board" && ["delve-ready","delve-unready"].includes(id);
    const check = readyVote && delveCheck(battle,selectedActor(),delveBoardScope());
    const planAtClick = delvePlan(battle,actorPartyId(selectedActor()))?.id;
    const retryConversation = () => {
      const actor=selectedActor();
      return tavernTalk===talk && actor?.id===talk.actorId &&
        tavernTalkModel(actor)?.choices.some(choice=>choice.id===id);
    };
    const retryReady = () => {
      const actor=selectedActor();
      if (!actor || !tavernTalkModel(actor)?.choices.some(choice=>choice.id===id) ||
          delvePlan(battle,actorPartyId(actor))?.id!==planAtClick) return false;
      const latest=delveCheck(battle,actor,delveBoardScope());
      return check.step===latest.step && check.theme===latest.theme && sameDelveRoster(check.roster,latest.roster);
    };
    void interact(async () => {
      const actor = selectedActor();
      requireControl(actor);
      const planBefore = delvePlan(battle,actorPartyId(actor))?.id;
      const complete = reply => {
        status = reply;
        // Asking about anything else moves the talk on from old Christmases.
        if (tavernTalk === talk) Object.assign(talk,{reply,remembering:id === "ask:christmas"});
      };
      if (["cask-repair","tally-forgery","tally-question"].includes(id)) {
        waiting = !resolveInspiredAction(actor,(state,random)=>performTavernChoice(state,map,
          state.actors.find(entry=>entry.id===actor.id),talk.place,id,button.dataset.label,random),complete);
      } else complete(performTavernChoice(battle,map,actor,talk.place,id,button.dataset.label,Math.random,
        talk.place==="delve-board"?delveBoardScope():undefined));
      // The last to ready opens the delve; the rest of the party is brought along once it exists.
      const plan = talk.place === "delve-board" && delvePlan(battle,actorPartyId(actor));
      if (readyVote && (!plan || plan.id === planBefore)) scheduleSoftRedraw();
      if (plan && (id === "delve-rejoin" || plan.id !== planBefore)) {
        const destinationMap = delveDeparture(battle,actor,plan);
        const fresh = plan.id !== planBefore;
        if (table) pendingHubDepart = {destinationMap, plan, fresh};
        else {
          if (fresh) await sendParty(plan);
          await completeExpeditionTravel({travelExpedition: destinationMap});
        }
      }
    },{remaining:readyVote || talk.place!=="delve-board" ? 6 : 0,retryMove:readyVote ? retryReady : retryConversation,
      cosmetic:talk.place==="delve-board",
      command:readyVote&&table?createActionCommand("delve-ready",talk.actorId,{vote:id,step:check.step}):undefined}).then(saved => {
      if (saved !== false && id === "request-song" && tavernTalk === talk) playAneirin();
      if (saved === false && !waiting && tavernTalk === talk) {
        talk.reply = status;
        redraw();
      }
    });
    return;
  }
  if (play === 'parley-choice') {
    const connection=table, sceneKey=map.key, actor=selectedActor(), party=actorPartyId(actor);
    const initial=sceneParley(battle,map,party);
    if (!initial?.node.choices?.some(choice=>choice.id===id)) return;
    const sameReply=()=>{
      if (table!==connection || map.key!==sceneKey || battle.round || selectedActor()?.id!==actor.id) return false;
      const current=sceneParley(battle,map,party);
      return current?.entry.graph===initial.entry.graph && current.entry.node===initial.entry.node &&
        current.entry.history.length===initial.entry.history.length;
    };
    void interact(()=>{
      if (!sameReply()) throw Error('The conversation moved on. Choose a reply to the latest line.');
      const current=selectedActor();
      requireControl(current);
      chooseParley(battle,map,current,id,connection ? controller : 'local');
    },{retryMove:sameReply});
    return;
  }
  if (play === "party-depart" && table && isYpHub(map)) {
    const hub = table, partyId = button.dataset.party;
    const actorId=hubDepartureActor(partyId)?.id;
    const departureActor=()=>battle.actors.find(actor=>actor.id===actorId && actorPartyId(actor)===partyId &&
      actorIsUp(actor) && battle.controllers?.[actor.id]===controller);
    const retry = () => table===hub && isYpHub(map) && !battle.round && Boolean(departureActor());
    if (hub.openingExpedition) return;
    if (!retry()) return;
    void interact(() => {
      const actor = departureActor();
      if (!actor) throw new Error("Claim a character in that party before departing.");
      const result = runHubAction(id,battle,map,actor,{hubSessionId:hub.id,partyPanel:true,parties:hubPartyIds()});
      if (result.discovery) storyToasts.show(result.discovery);
      if (result.status) status=result.status;
      if (result.travelExpedition) pendingHubDepart={destinationMap:result.travelExpedition,plan:result.plan};
    },{cosmetic:true,retryMove:retry,command:createActionCommand("hub-depart",actorId,{departure:id,party:partyId})});
    return;
  }
  if (play === "hub-actions-hide") {
    hubActionsHiddenSignature = hubActionSignature;
    redraw();
    return;
  }
  if (play === "hub-actions-open") {
    hubActionsHiddenSignature = "";
    partyOpen = storyOpen = restOpen = toolsOpen = tableOpen = false;
    redraw();
    return;
  }
  const wellTravel = play === "hub-action" && ["descend-undermountain","ascend-undermountain"].includes(id);
  const delveReturn = play === "hub-action" && id === "delve-return" && isDelve(map);
  const clearBeforeReturn = delveReturn && delveWon(battle,map);
  // Withdrawing from the entrance gives the delve up just the same, so it asks first.
  if (delveReturn && !delveResult(battle) && !clearBeforeReturn && !confirm(GIVE_UP_DELVE)) return;
  if (delveReturn && delveResult(battle) && table?.state?.room?.hubSession) {
    void interact(() => { pendingHubReturn=true; },{cosmetic:true});
    return;
  }
  const hubActor = play === "hub-action" && table && (wellTravel || delveReturn || isYpHub(map) &&
    ["ready-depart","depart-together","stairs-up","stairs-down","read-board"].includes(id)) ? selectedActor() : null;
  const hubTable = table, hubFloor = map.key;
  const departure = hubActor && isYpHub(map) && ["ready-depart","depart-together","descend-undermountain"].includes(id);
  if (departure && hubTable.openingExpedition) return;
  const retryHubAction = hubActor ? () => {
    const actor = selectedActor();
    return table===hubTable && map.key===hubFloor && !battle.round && actor?.id===hubActor.id &&
      actor.x===hubActor.x && actor.y===hubActor.y && canControl(actor) &&
      (!delveReturn || delveResult(battle) || delveWon(battle,map)===clearBeforeReturn);
  } : undefined;
  const departureCommand = departure ? createActionCommand("hub-depart",hubActor.id,{departure:id}) : undefined;
  interact(async () => {
    switch (play) {
      case "reset-art-fit":
        artFitDraft = null;
        delete battle.artworkFit;
        if (art && !battle.gridManual) alignImage(art);
        status = "Image placement reset. Rooms stay where the adventure put them.";
        break;
      case "reset-grid":
        gridDraft = null;
        if (!setAlignment(detectedGrid ?? map.sourceGrid) && !setAlignment(map.sourceGrid)) {
          throw new Error("The automatic grid would leave saved pieces outside the map.");
        }
        delete battle.gridManual;
        status = "Automatic grid restored.";
        break;
      case "reveal-marker": {
        const marker = battle.markers?.find((entry) => entry.id === id);
        if (marker) {
          marker.revealed = true;
          marker.hidden = false;
          const feature = sceneFeatures().find((entry) => entry.id === marker.id || entry.id === marker.featureId);
          if (feature) {
            setFeatureState(feature, "revealed");
            syncMarkerForFeature(battle, feature);
            recordFeatureDiscovery(battle, map, feature);
          }
          status = marker.name + " revealed.";
        }
        break;
      }
      case "reveal-feature": {
        const feature = sceneFeatures().find((entry) => entry.id === id);
        if (feature) {
          setFeatureState(feature, "revealed");
          syncMarkerForFeature(battle, feature);
          recordFeatureDiscovery(battle, map, feature);
          status = feature.name + " revealed.";
        }
        break;
      }
      case "release-wolves":
        if (!battle.round && map.module === "LMoP" && map.id === "1ab" && room?.id === "021") {
          for (const entry of battle.actors.filter((actor) => actor.origin === areaKey(room) && actor.kennelWolf && !actor.kennelAlly && !actor.dead)) {
            entry.side = "hostile";
            entry.chained = false;
          }
          if (context.game) battle.actors.filter((actor) => actor.side === "party").some(detectNearby);
        }
        break;
      case "party-follow":
        toggleStaying(button.dataset.id);
        redraw();
        break;
      case "control-party":
        selectPartyMember(battle.actors.find(entry=>entry.id===id));
        break;
      case "switch-hub-party": {
        const actor = battle.actors.find(entry => entry.id === id);
        const destination = switchableHubParty(actor);
        if (!destination) throw new Error("That party has no open spots.");
        assignParty(actor, destination.id);
        status = actor.name + " joined " + destination.name + ".";
        break;
      }
      case "claim-party": {
        const claimTarget = battle.actors.find((actor) => actor.id === id && actor.side === "party");
        if (!table || !claimTarget) break;
        if (claimTarget.dead) throw new Error("Fallen characters keep their original party seat until replaced.");
        if (claimTarget.kennelAlly || claimTarget.summonOwnTurn || companionInitiativeOwner(claimTarget)) throw new Error("Companions act on their own and cannot be claimed.");
        const controllers = battle.controllers ??= {};
        if (controllers[id] && controllers[id] !== controller) throw new Error("Another player claimed this character.");
        if (controllers[id] === controller) delete controllers[id];
        else {
          // Multi-claim: keep any other characters this player already controls.
          controllers[id] = controller;
          selectedId = id;
          rememberPreferredFromActor(claimTarget);
          resetActionSelection();
        }
        break;
      }
      case "rescue-sildar":
        requireControl(selectedActor());
        status=runAdventureHooks('use',battle,map,{actor:selectedActor(),action:'rescue-sildar'})[0]?.status ?? status;
        break;
      case "hub-action": {
        requireControl(selectedActor());
        if (id.startsWith('parley:')) {
          beginParley(battle,map,selectedActor(),id.slice(7),table ? controller : 'local');
          break;
        }
        if (id === "listen-winch") {
          status = performTavernChoice(battle,map,selectedActor(),"well","bells-listen","Listen at the winch");
          storyToasts.show(status,{force:true});
          break;
        }
        if (id==="kennel-calm" || id==="kennel-calm-meat") {
          const actor=selectedActor();
          resolveInspiredAction(actor,(state,random)=>runAdventureHooks('use',state,map,{
            action:id,actor:state.actors.find(entry=>entry.id===actor.id),random,
          })[0],presentKennelResult);
          break;
        }
        const [kennel]=runAdventureHooks('use',battle,map,{action:id,actor:selectedActor()});
        if (kennel) {
          presentKennelResult(kennel);
          if (kennel.travel) await completeExpeditionTravel(kennel);
          else if (kennel.kind==='undermountain') {
            const actor=selectedActor();
            if (actor && occupies(actor)) discoverStory(battle,map,actor);
            rememberVision(battle,map);
          }
          break;
        }
        const ambushAct = runAmbushAction(id, battle, map, selectedActor());
        if (ambushAct?.withdraw) {
          if (ambushAct.status) status = ambushAct.status;
          pendingHubReturn = true;
          break;
        }
        const hubSessionId = isYpHub(map) ? table?.id : table?.state?.room?.hubSession;
        if (hubSessionId && (wellTravel || ["ready-depart", "depart-together"].includes(id)) &&
            battle.controllers?.[selectedActor()?.id] !== controller) {
          throw new Error(wellTravel ? "Claim this character before using the winch." : "Claim a character in that party before departing.");
        }
        const result = ambushAct ?? runHubAction(id, battle, map, selectedActor(), {
          hubSessionId,parties:hubPartyIds(),roster:table?.state?.battle.actors ?? battle.actors,
          online:table?(delveReturn?delvePresentPlayers(table.players):onlinePlayerIds(table.players)):undefined,
        });
        if (result.discovery) storyToasts.show(result.discovery);
        if (result.speech?.actorId) speechBubbles.say(result.speech.actorId, result.speech.lines, { name: result.speech.name });
        if (result.status) status = result.status;
        const roomKind = table?.state?.room?.kind ?? (isYpHub(map) ? "hub" : "campaign");
        // Hub ↔ campaign are separate sessions; stairs stay in-session.
        if (table && result.travelExpedition && roomKind === "hub" && !isYpHub(result.travelExpedition)) {
          pendingHubDepart = {destinationMap: structuredClone(result.travelExpedition), plan: structuredClone(result.plan)};
          break;
        }
        if (table && result.travelExpedition && roomKind === "campaign" && isYpHub(result.travelExpedition)) {
          pendingHubReturn = true;
          break;
        }
        if (result.travelActor) return completeYpFloorTravel(selectedActor(), result);
        if (result.travel || result.travelExpedition) {
          await completeExpeditionTravel(result);
        }
        break;
      }
      case "archive-local": {
        pending = true;
        status = "Opening the supplied archive…";
        redraw();
        const response = await fetch("local-archive").finally(() => { pending = false; });
        if (!response.ok) throw new Error("The supplied archive could not be opened.");
        await loadFile(await response.blob(), context.localArchive);
        break;
      }
      case "token":
        if (battle.round) targetId = id;
        else {
          selectedId = id;
          tool = "move";
          if (isYpHub(map) && (table?.state || previewState)) {
            const picked = battle.actors.find((entry) => entry.id === id);
            if (picked?.side === "party" && (picked.sceneKey ?? map.key) !== map.key) {
              await adoptViewerFloor(table?.state ?? previewState, picked, { resetCamera: true });
            }
          }
        }
        break;
      case "add-party": {
        const character = context.characters.find((entry) => entry.id === selectedParty);
        const spawnId = root()?.querySelector("#play-spawn")?.value || selectedSpawnId || "";
        if (character) {
          const actor=partyActor(character);
          add(actor,room ?? startingRegion(map),DEFAULT_PARTY_ID,spawnId || null);
        }
        selectedParty = "";
        break;
      }
      case "remove-spawn": {
        if (removeSpawnMarker(battle, id)) {
          if (selectedSpawnId === id) selectedSpawnId = "";
          status = "Spawn point removed.";
        }
        break;
      }
      case "refresh-party-token": {
        if (battle.round) break;
        const actor = selectedActor();
        const character = importedCharacter(actor);
        if (!character) break;
        if (!ownsRoomSheet(actor)) throw Error("Only this character’s owner can refresh their sheet from the library.");
        refreshPartyToken(actor, character);
        if (battle.sheets) battle.sheets[actor.id] = sharedSheet(character);
        status = actor.name + " updated from the character sheet.";
        break;
      }
      case "add-room-monster": {
        if (battle.round || !room) return;
        const roster = roomRoster(map, room);
        const records = [roster[selectedCreature]].filter(Boolean).map((entry) => ({ ...entry, count: 1 }));
        const count = await loadRoster(records, room);
        tool = "room";
        status = plural(count, "token") + " placed.";
        break;
      }
      case "add-homebrew-monster": {
        if (battle.round || !room) return;
        const entry = listHomebrew("monsters")[selectedHomebrew];
        if (!entry) throw new Error("Choose a homebrew creature.");
        const data = monsterStatBlock(entry);
        const actor = await creatureActor({
          name: entry.name,
          source: "HB",
          side: entry.side ?? "hostile",
          data,
        });
        add(actor, room);
        tool = "room";
        status = entry.name + " placed.";
        break;
      }
      case "dm-sheet-link":
        status = "Players’ sheet link copied: " + playerSheetLink();
        break;
      case "table-mode":
        if (!amDm() || battle.round) break;
        setTableMode(battle, true);
        dmTool = "move"; dmMoving = "";
        break;
      case "dm-pace":
        if (!amDm()) break;
        if (battle.dmPace === false) delete battle.dmPace;
        else { battle.dmPace = false; delete battle.dmHold; }
        status = pacedRolls() ? "The game stops on each roll for you." : "Rolls run straight through.";
        break;
      case "dm-seat":
        if (dmRun(battle)) { if (amDm()) delete battle.dm; dmTool = dmMoving = ""; }
        else if (!table || table.canKick) battle.dm = table ? controller : "solo";
        break;
      case "dm-ability": {
        const actor = currentActor(battle);
        if (!amDm() || !actor) break;
        useDmAbility(battle, map, actor, id, targetId);
        status = battle.log.at(-1);
        break;
      }
      case "dm-reveal": {
        const actor = battle.actors.find(entry => entry.id === id);
        if (!amDm() || !actor) break;
        setRevealed(battle, actor, unrevealed(actor));
        if (!unrevealed(actor) && battle.round && actor.side === "hostile") joinInitiative(battle, actor);
        break;
      }
      case "dm-damage":
      case "dm-heal":
      case "dm-set-hp":
      case "dm-max-hp": {
        const actor = battle.actors.find(entry => entry.id === id);
        if (!amDm() || !actor || battle.movement || battle.classReaction) break;
        const kind = {"dm-damage":"damage", "dm-heal":"heal", "dm-set-hp":"set", "dm-max-hp":"max"}[play];
        dmChangeHp(battle, actor, kind, dmAmount.trim() ? Number(dmAmount) : NaN, {map});
        // A creature that drops on its own turn has nothing left to do with it.
        if (actor.dead && battle.round && currentActor(battle) === actor) endTurn(battle, Math.random, actor);
        status = actor.name + " · " + actor.hp + " / " + actor.maxHp + " HP" + (actor.dead ? " · defeated" : "");
        break;
      }
      case "dm-remove": {
        const actor = battle.actors.find(entry => entry.id === id);
        if (!amDm() || !actor) break;
        dropFromInitiative(battle, actor);
        battle.actors = battle.actors.filter(entry => entry !== actor);
        selectedId = dmMoving = "";
        dmPicked = null;
        break;
      }
      case "remove-token":
        if (!battle.round) battle.actors = battle.actors.filter((actor) => actor.id !== selectedId);
        selectedId = "";
        break;
      case "start":
        if (!canRollInitiative()) throw new Error("Place a party member and a hostile creature — or two rival parties — to roll initiative.");
        startInitiative(battle,undefined,null,map); resetActionSelection(); tool = "move"; break;
      case "end-initiative": if (battle.boutId && !boutStuck()) throw new Error("A bout ends when a side falls or yields, or both agree to a draw."); endInitiative(battle); clearPendingStrike(); combatChoice = ""; targetId = ""; tool = "move"; break;
      case "truce-accept":
      case "truce-decline": {
        const truce = truceOffer();
        if (!truce) throw new Error("No truce is on offer.");
        if (play === "truce-decline") declineTruce(battle, truce.answering[0] ?? truce.offering[0]);
        else for (const actor of truce.answering) {
          if (requestTruce(battle, actor) === 'ended') { combatChoice = ""; targetId = ""; tool = "move"; }
        }
        status = battle.log.at(-1);
        break;
      }
      case "leave-combat": {
        const actor = selectedActor();
        requireControl(actor);
        if (!isPvpCombat(battle)) {
          const result = leaveCombat(battle, map, actor);
          status = result === 'ended' ? actor.name + " got away. Free movement restored." : actor.name + " left the fight.";
          clearPendingStrike(); combatChoice = ""; targetId = ""; tool = "move";
          break;
        }
        const result = requestTruce(battle, actor);
        status = result === 'ended' ? "Truce accepted. Free movement restored." : battle.log.at(-1);
        if (result === 'ended') { combatChoice = ""; targetId = ""; tool = "move"; }
        break;
      }
      case "create-party": {
        ensureParties(battle);
        const party = createParty(battle);
        status = party.name + " is ready. Add characters to it from this panel.";
        partyOpen = true;
        break;
      }
      case "death": {
        const actor = selectedActor();
        requireControl(actor);
        resolveInspiredAction(actor,
          (state,random) => deathSave(state,state.actors.find(entry=>entry.id===actor.id),random),
          () => {
            // A save that leaves the character down, stable, or dead uses the whole turn;
            // only a natural 20 (1 HP) leaves anything to do.
            const current = battle.actors.find(entry => entry.id === actor.id);
            if (!finishDeathSaveTurn(battle, current)) return;
            clearPendingStrike();
            resetActionSelection();
            category = "move";
            tool = "move";
          });
        break;
      }
      case "arm-thundermonger": {
        const actor=selectedActor();requireControl(actor);
        if (!actor.thundersmith) break;
        actor.thundermongerArmed=actor.thundermongerArmed===false;
        status=actor.thundermongerArmed ? "Thundermonger armed." : "Thundermonger held.";
        break;
      }
      case "arm-inspiration": {
        const actor = selectedActor();
        requireControl(actor);
        if (actor.inspiration) actor.inspirationArmed = !actor.inspirationArmed;
        break;
      }
      case "cutting-words": {
        const actor = selectedActor();
        requireControl(actor);
        if (hasFeature(actor, "Cutting Words")) actor.cuttingWords = !actor.cuttingWords;
        break;
      }
      case "arm-reaction": {
        const actor = selectedActor(); requireControl(actor);
        if (!id || !customSpellRule(id, battle.spellRules)) throw new Error("Choose a reaction spell to arm.");
        armReaction(actor, id); status = actor.name + " arms " + (customSpellRule(id, battle.spellRules)?.name || id) + ".";
        break;
      }
      case "disarm-reaction": {
        const actor = selectedActor(); requireControl(actor);
        disarmReaction(actor, id); status = actor.name + " stops holding " + (customSpellRule(id, battle.spellRules)?.name || id) + ".";
        break;
      }
      case "deflect-hand": {
        const actor = selectedActor(); requireControl(actor);
        if (hasFeature(actor, "Deflect Missiles")) actor.freeHand = !actor.freeHand;
        break;
      }
      case "finish-deflect": requireControl(selectedActor()); resolveDeflection(battle, selectedActor(), null); break;
      case "manage-light": {
        const actor=selectedActor();requireControl(actor);
        changeHandLight(battle,map,actor,id);
        status=battle.log.at(-1);
        // A fresh flame can be what gives the party away.
        if(!battle.round&&map.module==='Delve')detectNearby(actor);
        break;
      }
      case "rest-barricade": {
        const actor=selectedActor();requireControl(actor);
        toggleBarricade(battle,map,actor,id);
        status=battle.log.at(-1);break;
      }
      case "hit-die": {
        const [memberId,die]=id.split('|');
        const actor=battle.actors.find(entry=>entry.id===memberId);requireControl(actor);
        spendHitDie(battle,actor,die);
        status=battle.log.at(-1);break;
      }
      case "ring-store": {
        const actor=selectedActor();requireControl(actor);
        if (battle.round) throw new Error('Store spells outside combat.');
        const entry=storeInRing(actor,id);
        syncItemSpells(actor);
        log(battle,actor.name+' stores '+entry.name+' in the Ring of Spell Storing.');
        status=battle.log.at(-1);break;
      }
      case "exhaustion": {
        const actor=selectedActor();requireControl(actor);
        if (battle.round) throw new Error('Adjust exhaustion outside combat.');
        const level=setExhaustion(actor,exhaustionLevel(actor)+Number(id));
        log(battle,actor.name+(level>=6?' dies of exhaustion.':' is at exhaustion level '+level+'.'));
        status=battle.log.at(-1);break;
      }
      case "downtime": {
        const actor=selectedActor();requireControl(actor);
        if (battle.round) throw new Error('Downtime waits until the fight is over.');
        const outcome=performDowntime(actor,id,(bonus,label)=>d20(bonus,{actor,check:true,label}));
        const days=downtimeElapse(battle,actor,outcome.days);
        if (days) advanceTime(battle,days*86400);
        closeDowntime(battle);
        log(battle,outcome.message);
        status=outcome.message;break;
      }
      case "magic-item": manageRoomItem(selectedActor(),id); break;
      case "witch-bolt": requireControl(selectedActor()); sustainWitchBolt(battle, selectedActor(), map); break;
      case "wake": requireControl(selectedActor()); wakeCreature(battle, selectedActor(), battle.actors.find((actor) => actor.id === id)); break;
      case "pass-reaction": requireControl(opportunity(battle)?.foe); resolveOpportunity(battle, null, undefined, map); presentLedgeResult(takeLedgeResult(battle)); break;
      case "dash": case "dodge": case "disengage": case "bonus-disengage": case "stand":
        requireControl(selectedActor()); turnAction(battle, selectedActor(), play); break;
      case "reset":
        if (battle.boutId) throw new Error("Finish the bout first.");
        if (window.confirm("Reset this map’s encounter and board? Monsters and treasure will be restored, terrain and combat cleared. Party HP, inventory, XP, character sheets, fog walls, and other maps will be kept.")) {
          requireControl(selectedActor());
          battle = boardViewFor(map.key)?.setup(newBattle()) ?? await resetSceneBoard(battle, map, { populate: populateScene, training: trainingActors });
          tokenMotion.reset(); queuedMove = null; objectTarget = null; bodyPlacement = '';
          clearPendingStrike(); resetActionSelection(); category = 'move'; tool = 'move';
          status = 'Encounter and board reset.'; log(battle, status);
        }
        break;
    }
  }, {cosmetic:delveReturn || wellTravel && Boolean(table),retryMove: retryHubAction, remaining: play==="reset" ? 0 : 6, command: departureCommand});
});

// A held key walks at an even pace of its own: the keyboard's repeat waits half a second, then stutters.
// The pace is just under a token's stride (token-motion), so one square runs into the next.
const WALK_KEYS = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] };
const WALK_AFTER = 230, WALK_EVERY = 205, KEYS_AHEAD = 3;
let walkKey = '', walkTimer;
const walkName = event => event.key.length === 1 ? event.key.toLowerCase() : event.key;
const walkShut = target => Boolean(!context?.game || !root() || ['wall', 'door', 'erase-wall'].includes(tool) || document.querySelector('dialog[open]') ||
  target?.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),.game-chat,.game-flyout,.game-event-slot,.dice-theatre,.game-top-menu,.game-voice-channel,[role="menu"]'));

/** While the keys are steering, a preview under a resting pointer only flashes "Can't move here". */
function dropHoverPreview() {
  clearTimeout(explorationPreview);
  tacticalPoint = null;
  if (!cursor?.movement) return;
  cursor = null;
  pathPreview = tacticalMove = null;
  previewMessage = '';
  updateMovementPreviewMessage();
  paintBoardPreview();
}

/** One square for the chosen character. False when they are in no state to walk at all. */
function walkStep([dx, dy]) {
  const actor = battle.actors.find(actor => actor.id === selectedId) ?? selectedActor();
  if (!actor || !canControl(actor) || !actorIsUp(actor) || !occupies(actor) || incapacitated(actor) || battle.movement || battle.classReaction ||
    !canMoveThisTurn(battle,actor)) return false;
  dropHoverPreview();
  // With a save in flight the next steps are lined up past it, so a held key keeps walking instead of waiting.
  const lined = table?.writing && !battle.round && !dmTool && queuedMove?.keys && queuedMove.actor === actor.id ? queuedMove : null;
  const from = lined ?? actor;
  const x = from.x + dx, y = from.y + dy;
  // In a boat the same keys pull the oars, and a key toward the shore gets you out.
  if (isWild(map) && boatOf(battle, actor)) {
    if (battle.round) return false;
    selectedId = actor.id;
    if (boatable(x, y) || walkable(x, y)) { camera?.reveal(mapPoint({ x, y })); rowTo(x, y); }
    return true;
  }
  if (previewMovement(battle, lined ? { ...actor, x: from.x, y: from.y } : actor, x, y, map)?.path.length !== 1) return true;
  // No further than a few squares past what is saved, however slow the line is.
  if (lined && Math.max(Math.abs(x - actor.x), Math.abs(y - actor.y)) > KEYS_AHEAD) return true;
  selectedId = actor.id;
  if (category !== 'interact') { resetActionSelection(); category = 'move'; }
  tool = 'move';
  camera?.reveal(mapPoint({ x, y }));
  if (lined) {
    queuedMove = { ...lined, x, y, step: Math.max(Math.abs(x - actor.x), Math.abs(y - actor.y)) === 1, held: false };
    tokenMotion.predict(actor.id, { x, y });
    return true;
  }
  interactCell(x, y, regionAt(map, ...cellCenter(map, { x, y })), { step: true });
  if (queuedMove?.step && queuedMove.actor === actor.id) queuedMove.keys = true;
  return true;
}

// Outside a fight the chosen character walks freely: held keys steer a body with a little weight, and
// each square it reaches is handed to the rules, which save behind it without holding it up.
/** How far a walk may run ahead of what the rules have been told while a save is slow. */
const ROAM_AHEAD = 8;
/** Through a character's eyes, how fast a sidestep is beside a walk ahead. */
const SIDESTEP = .55;
const roamKeys = new Map();
// Two keys are seldom let go on the same instant. One let go while the other is still down counts for this
// long yet, so a diagonal does not hook sideways as it ends.
const ROAM_LINGER = 90;
// The last key that walked freely, remembered until it is let go: if a fight cuts the walk short, its
// repeats must not go on to spend movement in the fight.
let roam = null, roamKey = '';
/** The shortest a leap takes, the same as a hop; and until when whoever is played is off the ground. */
const LEAP_MS = 420;
let airUntil = 0;

function roamActor() {
  const actor = battle.actors.find(actor => actor.id === selectedId) ?? selectedActor();
  return context?.game && !walksFromSheet() && !battle.round && !battle.pausedAt && !dmTool && actor && canControl(actor) && actorIsUp(actor) && occupies(actor) &&
    !incapacitated(actor) && !battle.movement && !battle.classReaction && !enemyResolution && !pendingRoomInspiration() &&
    canMoveThisTurn(battle,actor) && !(isWild(map) && boatOf(battle, actor)) ? actor : null;
}

function startRoam() {
  const actor = roamActor();
  if (!actor) return false;
  selectedId = actor.id;
  dropHoverPreview();
  queuedMove = null;
  if (category !== 'interact') { resetActionSelection(); category = 'move'; }
  tool = 'move';
  if (roam?.id !== actor.id) {
    endRoam();
    const drawn = tokenMotion.positions.get(actor.id);
    const near = drawn && Math.hypot(drawn.x - actor.x, drawn.y - actor.y) < .8;
    // Still on the way from a click: the rules already have them at the far end, so stop where they are
    // on screen, steer from there, and tell the rules to bring them back to it.
    const halted = drawn && !near && tokenMotion.remaining(actor.id) > 0 ? squareUnder(actor, drawn) : null;
    roam = { id: actor.id, mapKey: map.key, walk: freeWalk(near || halted ? drawn : actor, halted ?? actor), saved: { x: actor.x, y: actor.y },
      path: halted ? [halted] : [], ways: new Map(), frame: 0, last: null, strode: 0, sending: false, looked: 0 };
  }
  roam.ways.clear();
  if (!roam.frame) { roam.last = null; roam.frame = requestAnimationFrame(roamFrame); }
  return true;
}

/** The square to stand on for a body drawn between squares: the nearest one free to stand on. */
function squareUnder(actor, point) {
  const around = [Math.floor, Math.ceil].flatMap(across => [Math.floor, Math.ceil].map(down => ({ x: across(point.x), y: down(point.y) })))
    .sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y));
  return around.find(square => canStand(battle, actor, square.x, square.y, map)) ?? { x: Math.round(point.x), y: Math.round(point.y) };
}

/** Let go of the walk. The token stays where it is drawn until something else moves it. */
function endRoam() {
  if (!roam) return;
  cancelAnimationFrame(roam.frame);
  tokenMotion.unsteer(roam.id);
  roam = null;
}

/** Your own characters do not block you out of a fight: you slip past, and only stop on open floor. */
function roamOpen(actor, from, to) {
  const key = from.x + ',' + from.y + '>' + to.x + ',' + to.y;
  let open = roam.ways.get(key);
  if (open === undefined) roam.ways.set(key, open = stepOpen(actor, from, to));
  return open;
}

/** Whether one square can be walked to from the next, out of a fight. */
function stepOpen(actor, from, to) {
  const at = { ...actor, x: from.x, y: from.y }, held = stuckCells(battle, at, map);
  if (!canUseMapSquare(to.x, to.y)) return false;
  if (canStand(battle, at, to.x, to.y, map, held)) return previewMovement(battle, at, to.x, to.y, map)?.path.length === 1;
  // Somebody there who can be slipped past: your own side, or a creature far bigger or smaller than you.
  const others = battle.actors.filter(other => other.id === actor.id ||
    !(ownsForTravel(other) || other.side === actor.side || Math.abs(sizeRank(other) - sizeRank(actor)) >= 2));
  if (others.length === battle.actors.length || !canStand({ ...battle, actors: others }, at, to.x, to.y, map, held)) return false;
  return previewMovement({ ...battle, actors: others }, at, to.x, to.y, map)?.path.length === 1;
}

/** Space through a character's eyes: a hop, or a true leap where the way ahead cannot be walked. */
function jumpKey() {
  const actor = roamActor(), grid = root()?.querySelector('#play-grid');
  // Still in the air from the last leap, or the rules have yet to hear of it.
  if (!actor || !grid?.walkVector || roam?.leap) return;
  selectedId = actor.id;
  const walking = roam?.id === actor.id;
  const from = walking ? roam.walk.square : actor;
  const [dx, dy] = grid.walkVector([0, -1]).map(part => Math.abs(part) > .38 ? Math.sign(part) : 0);
  const at = far => ({ x: from.x + dx * far, y: from.y + dy * far });
  // At a run the gap is seen one square sooner.
  const blocked = !stepOpen(actor, from, at(1)) ? 1 : walking && !atRest(roam.walk) && !stepOpen(actor, at(1), at(2)) ? 2 : 0;
  if (blocked) for (let far = blocked + 1; far * 5 <= jumpReachFt(actor); far++) {
    if (previewMovement(battle, { ...actor, x: from.x, y: from.y }, at(far).x, at(far).y, map, { jump: true })) return leapTo(actor.id, at(far));
  }
  const lands = grid.hop?.();
  if (!lands) return;
  airUntil = performance.now() + lands;
  // Heard where they come down, which on the run is further on.
  setTimeout(() => playFootsteps([{ actor: actor.id, point: tokenMotion.positions.get(actor.id) ?? { x: from.x, y: from.y } }]), lands);
}

/** A leap onto a square. The body goes at once, run-up and all; the Jump is told to the rules as they land. */
function leapTo(id, land) {
  if (!startRoam() || roam?.id !== id) return;
  const { walk } = roam, far = Math.hypot(land.x - walk.x, land.y - walk.y);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ms = still ? 0 : Math.min(900, Math.max(LEAP_MS, far / TOP_SPEED * 1000));
  // `behind`: squares walked before take off, which the rules hear of first.
  roam.leap = { land, from: { x: walk.x, y: walk.y }, started: performance.now(), ms, landed: false, behind: roam.path.length };
  airUntil = roam.leap.started + ms;
  root()?.querySelector('#play-grid')?.hop?.(ms);
}

/** Carry a leaping body along; coming down, a key still held keeps its pace and with none held they stop dead.
 *  Returns how much of this frame is left to walk. */
function leapFrame(walking, input, now, dt) {
  const { leap, walk } = walking;
  const along = leap.ms ? Math.max(0, Math.min(1, (now - leap.started) / leap.ms)) : 1;
  walk.x = leap.from.x + (leap.land.x - leap.from.x) * along;
  walk.y = leap.from.y + (leap.land.y - leap.from.y) * along;
  if (along < 1) return 0;
  leap.landed = true;
  walk.square = { x: leap.land.x, y: leap.land.y };
  const length = Math.max(1, Math.hypot(input.x, input.y));
  walk.vx = input.x / length * TOP_SPEED;
  walk.vy = input.y / length * TOP_SPEED;
  walking.strode = 0;
  playFootsteps([{ actor: walking.id, point: { x: walk.x, y: walk.y } }]);
  return Math.max(0, Math.min(dt, (now - leap.started - leap.ms) / 1000));
}

/** Tell the rules about a leap already taken on screen, once the walk up to it is saved. */
function flushLeap() {
  const walking = roam, leap = walking?.leap;
  if (!leap?.landed || walking.sending || table?.writing || table && !table.state || enemyResolution || battle.playerInspiration) return;
  const actor = battle.actors.find(actor => actor.id === walking.id);
  if (!actor || roamActor() !== actor) return;
  const held = stuckCells(battle, actor, map);
  if (walking.path.slice(0, leap.behind).some(square => canStand(battle, actor, square.x, square.y, map, held))) return;
  walking.path.splice(0, leap.behind);
  leap.behind = 0;
  const { land } = leap, region = regionAt(map, ...cellCenter(map, land));
  const asJump = step => {
    const kept = [category, tool];
    selectedId = walking.id; category = 'jump'; tool = 'move';
    try { return step(); } finally { [category, tool] = kept; }
  };
  const command = table ? asJump(() => commandForBoardClick(null, land.x, land.y)) : undefined;
  walking.sending = true;
  void interact(() => asJump(() => checkCell(land.x, land.y, region)), { command, remaining: 6 }).finally(() => {
    walking.sending = false;
    walking.leap = null;
    walking.ways.clear();
    if (roam !== walking) return;
    const landed = battle.actors.find(entry => entry.id === walking.id);
    if (landed?.x === land.x && landed.y === land.y) { walking.saved = { x: land.x, y: land.y }; return; }
    // The rules would not have it (a fight broke out first, somebody in the way): back to where they say.
    if (landed) tokenMotion.steer(walking.id, { x: landed.x, y: landed.y });
    roamKeys.clear();
    endRoam();
    paintBoard();
  });
}

function roamFrame(now) {
  const walking = roam;
  walking.frame = 0;
  const actor = battle.actors.find(actor => actor.id === walking.id);
  if (walkShut(document.activeElement)) roamKeys.clear();
  // A fight, another floor, or anything else that moved them ends the walk where the rules say they are.
  // While a save is out, its own retries may step them back and forward again.
  if (map.key !== walking.mapKey || !actor || roamActor() !== actor ||
      !walking.sending && (actor.x !== walking.saved.x || actor.y !== walking.saved.y)) {
    // Caught in mid air: down where the rules have them.
    if (walking.leap && actor) tokenMotion.steer(walking.id, { x: actor.x, y: actor.y });
    endRoam();
    if (context?.game && root()) {
      if (battle.round) tokenMotion.sync(table?.id ?? map.key, battle);
      paintBoard();
    }
    return;
  }
  // Doors open and creatures move: what led where is only remembered briefly.
  if (now - walking.looked > 300) { walking.looked = now; walking.ways.clear(); }
  const dt = walking.last === null ? 1 / 60 : (now - walking.last) / 1000;
  walking.last = now;
  const heading = root()?.querySelector('#play-grid')?.walkVector;
  const input = { x: 0, y: 0 };
  if (![...roamKeys.values()].some(held => !held.up)) roamKeys.clear();
  for (const [key, { step, up }] of roamKeys) {
    if (up && now - up > ROAM_LINGER) { roamKeys.delete(key); continue; }
    const [dx, dy] = heading?.(step) ?? step;
    input.x += dx; input.y += dy;
  }
  // Through their eyes the keys are ahead, back and aside: the sidestep is taken down before turning.
  if (root()?.querySelector('.board-frame.eyes')) {
    const aside = [0, 0];
    for (const { step } of roamKeys.values()) { aside[0] += step[0] * SIDESTEP; aside[1] += step[1]; }
    [input.x, input.y] = heading?.(aside) ?? aside;
  }
  const { walk } = walking, was = { x: walk.x, y: walk.y };
  // The frame that lands a leap walks on with whatever is left of it, so the pace does not dip.
  const step = walking.leap && !walking.leap.landed ? leapFrame(walking, input, now, dt) : dt;
  const entered = step ? walkFrame(walk, input, step, (from, to) => walking.path.length < ROAM_AHEAD && roamOpen(actor, from, to),
    tokenSize(actor) > 1 ? tokenSize(actor) : 0) : [];
  walking.path.push(...entered);
  // Stopped on top of a friend: step back off them.
  if (!walking.leap && atRest(walk) && !roamKeys.size && !canStand(battle, actor, walk.square.x, walk.square.y, map, stuckCells(battle, actor, map))) {
    walking.path.length = 0;
    walk.square = { ...walking.saved };
    const back = Math.min(1, dt * 12);
    walk.x += (walk.square.x - walk.x) * back; walk.y += (walk.square.y - walk.y) * back;
    if (Math.hypot(walk.square.x - walk.x, walk.square.y - walk.y) < .02) Object.assign(walk, walk.square);
  }
  const moved = Math.hypot(walk.x - was.x, walk.y - was.y);
  if (moved) {
    tokenMotion.steer(walking.id, walk);
    walking.strode += moved;
    // No footfalls off the ground.
    if (walking.strode > .62) { walking.strode = 0; if (now >= airUntil) playFootsteps([{ actor: walking.id, point: { x: walk.x, y: walk.y } }]); }
  }
  if (entered.length && !map.pixel) camera?.reveal(mapPoint(walk.square));
  flushRoam();
  flushLeap();
  if (roam !== walking) return;
  if (roamKeys.size || !atRest(walk) || moved || walking.path.length || walking.sending || walking.leap) walking.frame = requestAnimationFrame(roamFrame);
  else endRoam();
}

/** Tell the rules about the squares walked since they were last told, up to the last one free to stand on. */
function flushRoam() {
  const walking = roam;
  if (!walking?.path.length || walking.sending || table?.writing || table && !table.state || enemyResolution || battle.playerInspiration) return;
  const actor = battle.actors.find(actor => actor.id === walking.id);
  if (!actor || roamActor() !== actor) return;
  // With a leap to tell of, what was walked after landing waits its turn.
  let end = walking.leap ? walking.leap.behind : walking.path.length;
  const held = stuckCells(battle, actor, map);
  while (end && !canStand(battle, actor, walking.path[end - 1].x, walking.path[end - 1].y, map, held)) end--;
  if (!end) return;
  if (walking.leap) walking.leap.behind -= end;
  const path = walking.path.splice(0, end), from = { ...walking.saved }, goal = path.at(-1);
  const command = table ? createMoveCommand(actor.id, goal.x, goal.y, { step: true }) : undefined;
  const run = () => {
    const kept = [category, tool];
    selectedId = walking.id; category = category === 'interact' ? category : 'move'; tool = 'move';
    try {
      for (const square of path) {
        const mover = selectedActor();
        if (battle.round || mover?.id !== walking.id) break;
        if (mover.x === square.x && mover.y === square.y || !canStand(battle, mover, square.x, square.y, map, stuckCells(battle, mover, map))) continue;
        const travel = checkCell(square.x, square.y, regionAt(map, ...cellCenter(map, square)), { step: true });
        if (travel) return travel;
        const now = battle.actors.find(entry => entry.id === walking.id);
        // A trap, a locked way or somebody with something to say: the walk stops there.
        if (now?.x !== square.x || now?.y !== square.y) {
          roamKeys.clear();
          if (roam === walking) endRoam();
          break;
        }
        walking.saved = { x: now.x, y: now.y };
      }
    } finally {
      [category, tool] = kept;
      walking.ways.clear();
    }
  };
  walking.sending = true;
  void interact(run, { command, remaining: 6, retryMove: () => {
    const current = selectedActor();
    return current?.id === walking.id && current.x === from.x && current.y === from.y && canControl(current) && !battle.round && !battle.movement;
  } }).finally(() => { walking.sending = false; });
}

function moveWithKey(event) {
  const key = walkName(event);
  let direction = WALKS[commandFor(combo(event), Object.keys(WALKS))] ?? WALK_KEYS[key];
  if (!direction || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || walkShut(event.target)) return false;
  // Already walking on this key: the keyboard's repeats add nothing.
  if (event.repeat && (key === walkKey || roamKeys.has(key) || key === roamKey)) { event.preventDefault(); return true; }
  if (roamActor()) {
    roamKeys.set(key, { step: direction, up: 0 });
    roamKey = key;
    if (startRoam()) { event.preventDefault(); return true; }
    roamKeys.delete(key);
  }
  const round = battle.round;
  // Seen from first person, the keys are ahead, back and aside: the board turns them into grid steps.
  direction = root()?.querySelector('#play-grid')?.walkHeading?.(direction) ?? direction;
  if (!walkStep(direction)) return false;
  event.preventDefault();
  clearTimeout(walkTimer);
  walkKey = key;
  const walker = selectedId;
  const again = () => {
    // A fight breaking out stops the walk, so a held key never spends combat movement.
    if (walkKey !== key || battle.round !== round || selectedId !== walker || walkShut(document.activeElement)) return;
    // Timed from the start of a step, so the work a step takes does not stretch the gap to the next.
    walkTimer = setTimeout(again, WALK_EVERY);
    if (!walkStep(direction)) return clearTimeout(walkTimer);
    if (queuedMove?.step) queuedMove.held = true;
  };
  walkTimer = setTimeout(again, WALK_AFTER);
  return true;
}

function stopKeyWalk() {
  clearTimeout(walkTimer);
  walkKey = '';
  // Let go and you stop: a step the walk had queued behind a save is dropped.
  // A step already on screen is seen through; one only waiting in line is dropped.
  if (queuedMove?.held && (battle.round || !queuedMove.keys)) queuedMove = null;
}
// For a flyer a held key climbs or comes down. The view moves evenly for as long as it is held,
// and the rules are told five feet at a time as the line allows.
const CLIMB_FT_PER_SECOND = 20, TAKE_OFF_AFTER = 240;
let soar = null, spaceHeld = null;

/** Whoever is being moved by hand, if they can fly and may move now. */
function flyer() {
  if (!context?.game || battle.pausedAt || dmTool || !root()?.querySelector('#play-grid')) return null;
  const actor = battle.round ? selectedActor() : roamActor();
  return actor && canControl(actor) && canFly(actor) && actorIsUp(actor) && occupies(actor) && !incapacitated(actor) &&
    !battle.movement && !battle.classReaction && canMoveThisTurn(battle, actor) ? actor : null;
}

function startSoar(actor, way, key) {
  if (soar && soar.id !== actor.id) endSoar();
  const from = soar ? soar.feet : altitudeOf(actor);
  const ground = groundUnder(battle, actor), ceiling = ceilingOverActor(battle, map, actor);
  const top = Number.isFinite(ceiling) ? Math.max(altitudeOf(actor), Math.floor((ceiling - ground) / 5) * 5) : 500;
  if (soar) return Object.assign(soar, { way, key, from, top, final: null });
  soar = { id: actor.id, way, key, from, feet: from, top, final: null, sending: false, refused: false,
    last: performance.now(), frame: requestAnimationFrame(soarFrame) };
}

/** Let go: level off at the next five feet, and at least one step for a tap. */
function releaseSoar(key) {
  if (!soar || soar.key !== key || soar.final !== null) return;
  const { way, feet, from, top } = soar;
  soar.final = way > 0 ? Math.min(top, Math.max(Math.floor(from / 5) * 5 + 5, Math.ceil(feet / 5 - .2) * 5))
    : Math.max(0, Math.min(Math.ceil(from / 5) * 5 - 5, Math.floor(feet / 5 + .2) * 5));
}

function soarFrame(now) {
  const flight = soar, actor = flight && battle.actors.find(actor => actor.id === flight.id);
  if (!flight) return;
  if (!actor || !root() || flight.refused) return endSoar();
  const dt = Math.max(0, Math.min(.1, (now - flight.last) / 1000));
  flight.last = now;
  const goal = flight.final ?? (flight.way > 0 ? flight.top : 0);
  flight.feet += Math.sign(goal - flight.feet) * Math.min(Math.abs(goal - flight.feet), CLIMB_FT_PER_SECOND * dt);
  root().querySelector('#play-grid')?.soar?.(flight.feet);
  const want = flight.final ?? (flight.way > 0 ? Math.floor(flight.feet / 5) * 5 : Math.ceil(flight.feet / 5) * 5);
  const have = altitudeOf(actor);
  const behind = flight.way > 0 ? want > have : want < have;
  if (!flight.sending && behind && !table?.writing) sendAltitude(flight, want);
  else if (!flight.sending && !behind && flight.final !== null && flight.feet === flight.final) return endSoar();
  flight.frame = requestAnimationFrame(soarFrame);
}

function sendAltitude(flight, want) {
  flight.sending = true;
  void interact(() => {
    const actor = battle.actors.find(actor => actor.id === flight.id);
    if (!actor) return;
    syncAbsoluteAltitude(battle, actor);
    changeAltitude(battle, actor, want, map);
    clampAltitude(battle, map, actor);
  }, { remaining: 3 }).finally(() => {
    flight.sending = false;
    const actor = battle.actors.find(actor => actor.id === flight.id);
    // No room, or no movement left: stay where the rules have them.
    if (!actor || altitudeOf(actor) !== want) flight.refused = true;
  });
}

function endSoar() {
  if (!soar) return;
  cancelAnimationFrame(soar.frame);
  soar = null;
  root()?.querySelector('#play-grid')?.soar?.(null);
}

/** Space for a flyer: a tap is the hop (or, in a fight, ends the turn as before); held, it takes off. */
function takeOff(actor) {
  const fighting = Boolean(battle.round), up = altitudeOf(actor) > 0;
  clearTimeout(spaceHeld?.timer);
  if (!fighting && !up && root()?.querySelector('.board-frame.eyes')) jumpKey();
  const press = spaceHeld = { fighting, flew: false, timer: setTimeout(() => {
    press.flew = true;
    if (flyer()?.id === actor.id) startSoar(actor, 1, ' ');
  }, !fighting && up ? 90 : TAKE_OFF_AFTER) };
}

function landSpace() {
  const press = spaceHeld;
  if (!press) return;
  spaceHeld = null;
  clearTimeout(press.timer);
  if (press.flew) releaseSoar(' ');
  else if (press.fighting && battle.round) root()?.querySelector('.game-hud [data-play="end"]:enabled')?.click();
}

/** The fly keys: held for a flyer, otherwise a press of the board's button. */
function flyKey(command, key) {
  const actor = flyer();
  if (!actor) return pressFlight(command);
  startSoar(actor, command === 'fly-up' ? 1 : -1, key);
  return true;
}

/** Presses the board's fly button, if it is there to be pressed. */
function pressFlight(command) {
  const button = root()?.querySelector(`.game-flight [data-play="${command === 'fly-up' ? 'altitude-up' : 'altitude-down'}"]:enabled`);
  button?.click();
  return Boolean(button);
}

/** A key the player set for an action or a command, ahead of anything built in. */
addEventListener('keydown', event => {
  const key = combo(event);
  if (!key || event.repeat || !context?.game || !root()?.querySelector('.game-screen') || walkShut(event.target)) return;
  const actor = selectedActor();
  let command = commandFor(key, ['end-turn', 'hide-ui', 'fly-up', 'fly-down']);
  const action = command || !actor || !canControl(actor) ? null :
    commandFor(key, hotbarEntries(actor).map(entry => 'action:' + entry.id));
  if (!command && !action) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (command === 'hide-ui') setCleanView(!cleanView());
  else if (command === 'end-turn') root().querySelector('.game-hud [data-play="end"]:enabled')?.click();
  else if (command === 'fly-up' || command === 'fly-down') flyKey(command, walkName(event));
  else pressPlay('hotbar-select', action.slice('action:'.length));
}, true);
document.addEventListener('keyup', event => {
  const key = walkName(event);
  releaseSoar(key);
  const held = roamKeys.get(key);
  if (held) held.up = performance.now();
  if (key === roamKey) roamKey = '';
  if (key === walkKey) stopKeyWalk();
});
addEventListener('blur', () => {
  roamKeys.clear(); roamKey = ''; stopKeyWalk();
  clearTimeout(spaceHeld?.timer); spaceHeld = null; releaseSoar(soar?.key);
});
// The pixel board's own keys pan its camera, which would slide a stale preview about with it.
document.addEventListener('board-pan', dropHoverPreview);

document.addEventListener("keydown", (event) => {
  const portrait=event.target.closest?.('[data-play="party-portrait"]');
  if(portrait && root()?.contains(portrait) && event.key==="Enter" && event.shiftKey && !event.repeat){
    event.preventDefault();
    inspectActor(portrait.dataset.id);
    return;
  }
  if (event.key === " " && context?.game && battle?.round && !event.defaultPrevented &&
      !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
      !document.querySelector('dialog[open]') &&
      !event.target.closest?.('input,select,textarea,button,a,summary,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="menu"],[role="listbox"],.game-chat,.game-flyout,.game-event-slot,.dice-theatre')) {
    event.preventDefault();
    if (!event.repeat && !pending) root()?.querySelector('.game-hud [data-play="end"]:enabled')?.click();
    return;
  }
  if (moveWithKey(event)) return;
  if (event.defaultPrevented || event.target.id !== "play-grid") return;
  // With the mouse looking about there is no board cursor to act on: Enter is for chat.
  if (event.key === "Enter" && document.pointerLockElement) return;
  const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const viewKey = { "+": "in", "=": "in", "-": "out", "0": "fit" }[event.key];
  if (viewKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    camera?.control(viewKey);
    return;
  }
  if (!keys[event.key] && event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  const initial = selectedActor();
  cursor ||= initial?.x != null ? { x: initial.x, y: initial.y } : { x: 0, y: 0 };
  if (keys[event.key]) {
    const [dx, dy] = keys[event.key];
    if (event.shiftKey) { camera?.pan(dx, dy); return; }
    cursor.x = Math.max(0, Math.min(map.cols - 1, cursor.x + dx));
    cursor.y = Math.max(0, Math.min(map.rows - 1, cursor.y + dy));
    camera?.reveal(mapPoint(cursor));
    if (dmAiming()) { cursor={x:cursor.x,y:cursor.y,placing:true}; paintBoard(); }
    else if (context.game && ["move", "interact", "jump"].includes(category) && tool === "move") movePreview(cursor.x, cursor.y);
    else { tacticalPoint={x:cursor.x,y:cursor.y}; paintBoard(); }
    event.target.setAttribute("aria-label", "Square " + (cursor.x + 1) + ", " + (cursor.y + 1) + ((cursor.movement || cursor.placing) && previewMessage ? ". " + previewMessage : ""));
  } else if (event.altKey && context?.game && tool==='move') {
    const target=tacticalTarget(cursor,visibleTokens(),currentTacticalSight());
    sendTacticalPing(event.shiftKey ? 'alert' : target ? 'target' : 'move',cursor);
  } else if (event.shiftKey && context?.game && tool==='move') {
    const target=tacticalTarget(cursor,visibleTokens(),currentTacticalSight());
    if (target && isCombatFoe(selectedActor(),target)) inspectActor(target.id);
  } else interactCell(cursor.x, cursor.y, regionAt(map, ...cellCenter(map, cursor)));
});

function updateMovementPreviewMessage() {
  const line=root()?.querySelector('#game-move-preview');
  if (line) {
    if(line.textContent!==previewMessage) line.textContent=previewMessage;
    line.toggleAttribute('data-danger',Boolean(previewMessage && tacticalMove?.oaThreats.length));
  }
}

let explorationPreview;

function refreshMovementPreview(request,sight) {
  const actor=selectedActor(),{x,y}=request;
  request.previewBattle=battle;
  request.tacticalSight=sight;
  const jumping=category==='jump';
  const known=canUseMapSquare(x,y);
  // The square they stand on is not somewhere they "can't move": mark nothing there.
  request.known=known && !containsCell(actor,x,y);
  const mode=Boolean(battle.round),verb=jumping?'Jump':'Move';
  // Beside a pot the click breaks it, so say that instead of offering a walk.
  const breaking=!jumping && smashClick(x,y) ? BREAKABLE[breakableAt(battle,map,x,y).kind] : null;
  const kindleHere=!jumping && !breaking ? kindleClick(x,y) : null, lighting=kindleHere ? (kindleHere.kick ? 'burning brazier' : 'cold brazier') : '';
  const smashable=breaking ? breaking.name.toLowerCase() : lighting, smashVerb=breaking?.topple ? 'Topple' : kindleHere?.kick ? 'Kick over' : lighting ? 'Light' : 'Break';
  const route=!smashable && canControl(actor) && known && (actor.x!==x || actor.y!==y)
    ? moveCache.read([battle,map,sight],JSON.stringify([actor.id,x,y,jumping]),()=>{
      const end=perfBegin('tacticalMove');
      try {
        const vision=tacticalEnemies(visibleTokens(sight),sight);
        return moveTactics(battle,map,actor,x,y,{jump:jumping,visible:vision});
      } finally { end(); }
    }) : null;
  tacticalMove=route;
  const talk=route || jumping || smashable ? null : talkableAt(x,y);
  request.blocked=!route && !talk && !smashable;
  request.label=route ? route.cost+' ft' : talk ? 'Talk' : smashable ? smashVerb : '';
  request.warning=route?.oaThreats.length ? 'Opportunity attack' : '';
  pathPreview=route?.path.length ? [actor,...route.path.map(cell=>({...cell,creatureSize:request.creatureSize}))] : null;
  const threats=route?.oaThreats.map(({enemyId})=>battle.actors.find(enemy=>enemy.id===enemyId)?.name).filter(Boolean);
  previewMessage=route ? verb+' '+actor.name+' · '+route.cost+' ft'+(mode && route.remaining!=null ? ' · '+route.remaining+' ft movement left' : '')+
    (route.difficult.length ? ' · Difficult terrain' : '')+(threats.length ? ' · Opportunity attack: '+threats.join(', ') : '') :
    talk ? 'Talk to '+talk.name : smashable ? smashVerb+' the '+smashable :
    !known ? 'Choose a seen square for '+actor.name+'.' : actor.x===x && actor.y===y ? 'Choose a destination for '+actor.name+'.' :
    "Can't "+verb.toLowerCase()+" "+actor.name+" here · "+(jumping?jumpReason(battle,actor)||'out of range, behind a wall, or occupied':mode?'blocked or beyond remaining movement':'blocked or unreachable');
  updateMovementPreviewMessage();
  return route;
}

function movePreview(x,y,{pointer=false}={}){
  clearTimeout(explorationPreview);
  const actor=selectedActor();
  if(!canControl(actor) || dmAiming())return null;
  // Feet have no say in a boat, so no route is drawn from one.
  if(isWild(map)&&boatOf(battle,actor)){cursor=null;pathPreview=tacticalMove=null;previewMessage='';updateMovementPreviewMessage();paintBoardPreview();return null;}
  const sight=animatedBoard?.options.tacticalSight ?? currentTacticalSight();
  const request={x,y,creatureSize:creatureSize(actor),movement:true,jump:category==='jump',known:true,blocked:false,pointer,label:'',
    previewBattle:battle,tacticalSight:sight};
  cursor=request;
  tacticalMove=null;
  pathPreview=null;
  const show=()=>{
    if (cursor!==request || !canControl(selectedActor())) return null;
    const route=refreshMovementPreview(request,animatedBoard?.options.tacticalSight ?? currentTacticalSight());
    paintBoardPreview();
    return route;
  };
  if (category==='jump' || battle.round || !pointer || !canUseMapSquare(x,y) || !canStand(battle,actor,x,y,map)) return show();
  // Exploration routes can span large maps. Wait for the pointer to settle.
  request.label='Checking route…';
  previewMessage='Finding a route for '+actor.name+'…';
  updateMovementPreviewMessage();
  paintBoardPreview();
  explorationPreview=setTimeout(show,90);
  return null;
}

function paintBoardPreview() {
  if (animatedBoard?.camera!==camera || !camera || !context?.game) { paintBoard(); return; }
  const {options}=animatedBoard;
  const hovered=tokenHover.hovered;
  const previousChance=hovered && targetChance(hovered);
  updateBoardTactics(options.visible,options.tacticalSight);
  if (hovered && targetChance(hovered)!==previousChance) tokenHover.refresh();
  options.cursor=cursor;
  options.path=pathPreview;
  options.movementTactics=tacticalMove;
  options.footprint=tacticalAim?.footprint ?? options.committedFootprint;
  paintAnimationFrame();
}

document.addEventListener('pointermove', event => {
  if (wallEditor.active || !context?.game || camera?.gesturing() ||
      ((gridDraft || artFitDraft) && root()?.querySelector('#grid-settings')?.open) || event.target.id!=='play-grid') return;
  if (tool==='wall' || tool==='door' || tool==='erase-wall') {
    const pos=gridPosition(map,event.target,event);
    cursor={x:pos.x,y:pos.y,edge:pos.edge,tool};
    paintBoard();
    return;
  }
  if (tool!=='move' || event.pointerType==='touch' || event.buttons || waitingTurn()) return;
  if (dmAiming()) {
    const {x,y}=gridPosition(map,event.target,event);
    if (tacticalPoint?.x===x && tacticalPoint.y===y) return;
    tacticalPoint={x,y};
    touchAim=null;
    cursor={x,y,placing:true};
    paintBoard();
    return;
  }
  if (tokenHover.holdingCard) return;
  if (tokenHover.hovered?.startsWith('door:') && ['move','interact'].includes(category)) {
    clearTimeout(explorationPreview);
    tacticalPoint=null;
    if (cursor?.movement) {
      cursor=null;
      pathPreview=tacticalMove=null;
      previewMessage='';
      updateMovementPreviewMessage();
      paintBoardPreview();
    }
    return;
  }
  const {x,y}=gridPosition(map,event.target,event);
  if (tacticalPoint?.x===x && tacticalPoint.y===y) return;
  const measure=perfBegin('tacticalHover');
  tacticalPoint={x,y};
  touchAim=null;
  // Where a click does not walk, no walk is drawn under it; what it would break or light still is.
  if (clicksAct() && !smashClick(x,y) && !kindleClick(x,y)) {
    clearTimeout(explorationPreview);
    cursor=null;
    pathPreview=tacticalMove=null;
    previewMessage='';
    updateMovementPreviewMessage();
    paintBoardPreview();
  } else if (['move','interact','jump'].includes(category) && !bodyPlacement) {
    movePreview(x,y,{pointer:true});
  } else if (wallAimRule()) {
    cursor={x,y,aim:true};
    paintBoard();
  } else paintBoardPreview();
  measure();
});

document.addEventListener('pointerout',event=>{
  const leavingCard=tokenHover.contains(event.target);
  if ((!leavingCard && event.target.id!=='play-grid') || !tacticalPoint || tokenHover.contains(event.relatedTarget) ||
      leavingCard && event.relatedTarget?.id==='play-grid') return;
  tacticalPoint=null;
  if (cursor?.placing) { cursor=null; paintBoard(); return; }
  if (cursor?.pointer && !pendingSquare) {
    clearTimeout(explorationPreview);
    cursor=null;
    pathPreview=tacticalMove=null;
    previewMessage='';
    updateMovementPreviewMessage();
  }
  if (cursor?.aim) cursor=null;
  paintBoardPreview();
});

let pingPress, pingTimer, heldPingAt=-Infinity;

function stopPingPress() {
  clearTimeout(pingTimer);
  pingPress=null;
}

document.addEventListener('pointerdown',event=>{
  stopPingPress();
  if (!event.isPrimary || event.target.id!=='play-grid' || event.pointerType!=='touch' || !context?.game || wallEditor.active || tool!=='move') return;
  const point=gridPosition(map,event.target,event);
  pingPress={id:event.pointerId,startX:event.clientX,startY:event.clientY};
  pingTimer=setTimeout(()=>{
    if (!pingPress || root()?.querySelector('.board-panning') || !tacticalViewer() || !currentTacticalSight().has(keyAt(point.x,point.y))) return;
    pingPoint=point;
    heldPingAt=performance.now();
    updateTacticalReadout();
  },500);
},true);
window.addEventListener('pointermove',event=>{
  if (pingPress?.id===event.pointerId && Math.hypot(event.clientX-pingPress.startX,event.clientY-pingPress.startY)>10) stopPingPress();
},true);
for (const name of ['pointerup','pointercancel']) window.addEventListener(name,event=>{
  if (pingPress?.id===event.pointerId && pingPoint) heldPingAt=performance.now();
  stopPingPress();
},true);
document.addEventListener('contextmenu',event=>{
  if (event.target.id==='play-grid' && (pingPress || performance.now()-heldPingAt<750)) event.preventDefault();
},true);

function positionHotbarTooltip(event) {
  const tile = event.target.closest?.('.hotbar-tile');
  if (!tile || !root()?.contains(tile)) return;
  const tooltip = tile.querySelector('.hotbar-tooltip'); if (!tooltip) return;
  const bounds = tile.getBoundingClientRect();
  tooltip.style.left = Math.max(10, Math.min(innerWidth - tooltip.offsetWidth - 10, bounds.left + bounds.width / 2 - tooltip.offsetWidth / 2)) + 'px';
  tooltip.style.top = Math.max(8, bounds.top - tooltip.offsetHeight - 10) + 'px';
}
document.addEventListener('pointerover', positionHotbarTooltip);
document.addEventListener('focusin', positionHotbarTooltip);

function featureEntriesFor(name, features) {
  if (!name || !features?.length) return null;
  const needle = String(name).replace(/ \(.*\)$/, "").toLowerCase();
  for (const feature of features) {
    if (String(feature.name || "").replace(/ \(.*\)$/, "").toLowerCase() === needle) return feature.entries ?? null;
    const nested = featureEntriesFor(name, feature.entries ?? feature.items);
    if (nested) return nested;
  }
  return null;
}

function openHotbarDetail(entry) {
  if (!entry) return;
  const actor = selectedActor();
  if (entry.inspect) {
    if (!actor) return;
    document.dispatchEvent(new CustomEvent('wayfarer:inspect', {
      detail: structuredClone({
        ...actor,
        tokenImage: partyTokenImage(actor), tokenSession: table?.id, sharedSheet: table ? battle.sheets?.[actor.id] : undefined
      })
    }));
    return;
  }
  const sheet = actor ? (importedCharacter(actor) ?? battle.sheets?.[actor.id]) : null;
  const features = sheet?.rulesDetails?.classDetails?.features ?? [];
  const model = hotbarDetailModel(entry, actor ?? {}, {
    entries: featureEntriesFor(entry.data?.feature || entry.name, features),
  });
  if (!model) return;
  document.dispatchEvent(new CustomEvent('wayfarer:hotbar-detail', { detail: model }));
}

/** What F reaches for through a character's eyes: the first button of the card on screen. Nothing else, so a
 *  stray press never walks anyone off somewhere. */
const EYES_REACH = ['.game-notices [data-play="fixture-use"]', '.game-notices .game-darkness [data-play="manage-light"]',
  '.game-notices .game-stuck [data-play="hotbar-select"]'];

/** Keys for what would otherwise want the cursor, while the mouse is busy looking about. */
function eyesKey(event) {
  if (!root().querySelector('.board-frame.eyes')) return false;
  const key = event.key.toLowerCase(), press = selector => {
    const button = root().querySelector(selector);
    button?.click();
    return Boolean(button);
  };
  if (key === 'f') {
    if (battle.pausedAt) return false;
    // Off the ground, F is still the way down.
    const wings = flyer();
    return !(wings && altitudeOf(wings) > 0) && EYES_REACH.some(selector => press(selector + ':enabled'));
  }
  if (key === 'p') return press('[data-play="game-pause"]:enabled');
  if (key === 'j') return press('[data-play="vale-journal"]') || press('[data-play="field-journal"]');
  if (key === 'c') {
    const actor = selectedActor();
    if (actor) inspectActor(actor.id);
    return Boolean(actor);
  }
  // Without the mouse captured, whatever has focus keeps its Enter.
  if (event.key !== 'Enter' || !document.pointerLockElement && event.target.closest?.('button,a,summary,[role="button"],#play-grid')) return false;
  const chat = table?.chat ?? localChat;
  if (!chat) return false;
  if (!chat.isOpen) press('[data-play="game-chat"]');
  root().querySelector('.game-chat-slot textarea')?.focus({preventScroll: true});
  return true;
}

document.addEventListener('contextmenu', event => {
  const tile = event.target.closest?.('.hotbar-tile');
  if (!tile || !root()?.contains(tile)) return;
  event.preventDefault();
  const entry = hotbarEntries().find(item => item.id === tile.dataset.id);
  openHotbarDetail(entry);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && context?.game && !document.querySelector('dialog[open]')) {
    const menu = root()?.querySelector(".game-top-menu[open]");
    if (menu) {
      event.preventDefault();
      menu.querySelector("summary").focus({preventScroll:true});
      menu.open = false;
      return;
    }
    if (shopOpen) {
      event.preventDefault();
      closeQuartermaster();
      return;
    }
    if (lockerOpen) {
      event.preventDefault();
      closeFootlocker();
      return;
    }
  }
  if (!context?.game || !root() || event.altKey || event.ctrlKey || event.metaKey || event.repeat ||
    event.target.closest?.('input,select,textarea,[contenteditable="true"],.game-event-slot,.game-top-menu,.game-voice-channel') || document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape' && tavernTalk) { event.preventDefault(); stopSound("wheel"); tavernTalk = null; redraw(); return; }
  if (event.key === 'Escape' && (hotbarSelection || hotbarTools || pendingSquare || touchAim || pingPoint)) { event.preventDefault(); resetActionSelection(); category = 'move'; tool = 'move'; redraw(); return; }
  if (event.key.toLowerCase() === 'h' && root().querySelector('[data-play="hide-ui"]')) { event.preventDefault(); setCleanView(true); return; }
  if (!event.shiftKey && eyesKey(event)) { event.preventDefault(); return; }
  const fly = {r: 'fly-up', f: 'fly-down'}[event.key.toLowerCase()];
  if (fly && !event.shiftKey && flyKey(fly, walkName(event))) { event.preventDefault(); return; }
  if (!/^\d$/.test(event.key)) return;
  const tile = root().querySelector('[data-hotbar-shortcut="' + event.key + '"]');
  if (tile && tile.getAttribute('aria-disabled') !== 'true') { event.preventDefault(); tile.click(); }
});
document.addEventListener('wheel', event => {
  const grid = event.target.closest?.('.game-hotbar:not(.expanded) .hotbar-grid, .hotbar-resources');
  if (!grid || event.ctrlKey || event.metaKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || grid.scrollWidth <= grid.clientWidth) return;
  event.preventDefault();
  grid.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? grid.clientWidth : 1);
}, { passive: false });

document.addEventListener("input", (event) => {
  if (!root()?.contains(event.target)) return;
  if (event.target.matches(".shop-qty")) {
    const {value} = event.target;
    if (value !== "") updateShopQuantity(event.target.closest("[data-shop-offer]"),value,shopQuantities);
    return;
  }
  if (event.target.id === 'hotbar-search' || event.target.dataset.play === 'hotbar-search') {
    hotbarSearch = event.target.value;
    const start = event.target.selectionStart, end = event.target.selectionEnd;
    redraw();
    const field = root()?.querySelector('#hotbar-search');
    if (field) { field.focus({ preventScroll: true }); try { field.setSelectionRange(start, end); } catch {} }
    return;
  }
  if (event.target.id === 'new-room-private') { roomDraft.private = event.target.checked; return; }
  if (event.target.id === 'new-room-name') { roomDraft.name = event.target.value; return; }
  if (event.target.id === 'new-room-username' || event.target.id === "hub-username") { roomDraft.username = event.target.value; return; }
  if (event.target.id === 'new-room-dm') { roomDraft.dm = event.target.checked; redraw(); return; }
  if (event.target.id === 'new-room-table') { roomDraft.atTable = event.target.checked; return; }
  if (event.target.id === 'new-room-dm') { roomDraft.dm = event.target.checked; redraw(); return; }
  if (event.target.id === 'new-room-prepared') { roomDraft.prepared = event.target.checked; redraw(); return; }
  if (event.target.id === 'spawn-point-name') { spawnNameDraft = event.target.value; return; }
  if (event.target.id === 'play-spawn' || event.target.id === 'session-spawn') { selectedSpawnId = event.target.value; return; }
  if (event.target.name === 'room-character') {
    const checked = [...root().querySelectorAll('[name="room-character"]:checked')];
    if (checked.length > MAX_PARTY_SIZE) {
      event.target.checked = false;
      status = `Choose up to ${MAX_PARTY_SIZE} starting characters.`;
      const note = root().querySelector('.room-create-status');
      if (note) note.textContent = status;
    }
    roomDraft.party = new Set([...root().querySelectorAll('[name="room-character"]:checked')].map(input => input.value));
    for (const tile of root().querySelectorAll('.room-party-tile')) {
      const on = tile.querySelector('input')?.checked;
      tile.classList.toggle('is-selected', Boolean(on));
    }
    const count = root().querySelector('.room-party-count');
    if (count) count.textContent = roomDraft.party.size + ' selected';
    const brief = root().querySelector('.adventure-brief');
    if (brief) brief.outerHTML = adventureBriefing(roomDraft.party);
    return;
  }
  if (event.target.id === "session-username" && table?.needsUsername) {
    table.usernameDraft = event.target.value;
    return;
  }
  if (event.target.id.startsWith("art-fit-")) {
    previewArtworkFit(readArtworkFit() ?? currentArtworkFit());
    return;
  }
  if (event.target.id === "grid-align-scale") {
    const scale = event.target.valueAsNumber;
    if (!Number.isFinite(scale) || scale <= 0) {
      const feedback = root().querySelector("#grid-align-feedback");
      if (feedback) feedback.textContent = "Enter a positive scale percentage.";
      return;
    }
    previewAlignment(alignmentFromScale(scale), { from: "scale" });
    return;
  }
  if (!event.target.id.startsWith("grid-align-")) return;
  previewAlignment(readAlignment(), { from: "fields" });
});

document.addEventListener("toggle", (event) => {
  if (event.target.id !== "grid-settings" || !root()?.contains(event.target) || event.target.open) return;
  let redrawBoard = false;
  if (gridDraft) {
    gridDraft = null;
    updateAlignmentFields();
    redrawBoard = true;
  }
  if (artFitDraft) {
    artFitDraft = null;
    redrawBoard = true;
  }
  if (redrawBoard) paintBoard();
}, true);

document.addEventListener("change", (event) => {
  if (!root()?.contains(event.target)) return;
  if (event.target.matches('input[name="dice-style"]')) {
    saveDiceStyle(event.target.value);
    return;
  }
  if (event.target.matches('input[name="dice-world"]')) {
    setDiceInWorld(event.target.checked);
    return;
  }
  if (event.target.matches(".shop-qty")) {
    updateShopQuantity(event.target.closest("[data-shop-offer]"),event.target.value,shopQuantities);
    return;
  }
  const { id, value } = event.target;
  if (id.startsWith("extra-target-")) {
    extraTargets.set(Number(id.slice("extra-target-".length)), value);
    redraw();
    return;
  }
  switch (id) {
    case "play-archive-file": loadFile(event.target.files[0], event.target.files[0]?.name); return;
    case "play-module":
      roomDraft.adventure=value;
      if(value===CUSTOM)roomDraft.dm=true;
      roomDraft.prepared=false;
      status="";
      if(isBuiltinModule(value)||hasArchive())void selectModule(value);else redraw();
      return;
    case 'room-map':{const entry=maps.find(entry=>entry.key===value);if(entry)void changeRoomMap(entry);return;}
    case "play-map": { const entry = maps.find(({ key }) => key === value); if (entry) useMap(entry); break; }
    case "play-room": selectRoom(map.regions.find((region) => areaKey(region) === value)); tool = "room"; break;
    case 'rest-downtime': {
      const draft=currentCampChoices(event.target.closest('.rest-flyout'));
      if (draft) {draft.downtime=value;redraw({soft:true});}
      return;
    }
    case 'rest-confirm': case 'rest-watch': case 'rest-ration': {
      const panel=event.target.closest('.rest-flyout');
      const draft=currentCampChoices(panel);
      if (!draft) return;
      if (id==='rest-watch') {
        draft.watchId=value;
      } else {
        draft[id==='rest-confirm'?'confirmed':'spendRation']=event.target.checked;
        event.target.defaultChecked=event.target.checked;
      }
      if (id==='rest-confirm') updateRestButtons(panel);
      return;
    }
    case 'rest-table': {if(!restTableChoices(map).policies.some(p=>p.id===value))return;void interact(()=>{battle.rest??={};(battle.rest.tableChoices??={})[map.key]=value;},{cosmetic:true});return;}
    case "activity-placement": if (value !== "hidden") setEventLogMode("compact"); setActivityPlacement(value); return;
    case "grid-tool": tool = value; if (value === "spawn" && !spawnNameDraft) spawnNameDraft = "Party 1 start"; break;
    case "grid-overlay": interact(() => { battle.gridOverlay = value; }); return;
    case "grid-square-ft": {
      const next = Number(value) === 10 ? 10 : 5;
      interact(() => {
        const previous = currentSquareFt();
        if (next === previous) return;
        battle.gridSquareFt = next;
        const alignment = battle.gridManual ?? detectedGrid ?? map.printedGrid ?? map.sourceGrid;
        if (!setAlignment(alignment)) {
          battle.gridSquareFt = previous === defaultSquareFeet(map.sourceGrid) ? undefined : previous;
          throw new Error("That square size would push tokens off the map. Move them first or reset alignment.");
        }
        // Re-fit artwork to the new printed scale when using automatic alignment.
        if (!battle.gridManual && art) {
          try { detectedGrid = alignArtwork(art, map, next, currentArtworkFit()); } catch { detectedGrid = null; }
          if (detectedGrid) setAlignment(detectedGrid);
        }
        updateAlignmentFields();
      });
      return;
    }
    case "room-creature": selectedCreature = Number(value); break;
    case "homebrew-creature": selectedHomebrew = Number(value); break;
    case "play-party": selectedParty = value; break;
    case "play-spawn":
    case "session-spawn": selectedSpawnId = value; break;
    case 'spell-hot-side':spellHotSide=value;break;
    case 'spell-wall-form':spellWallForm=value==='ring'?'ring':'wall';spellEnd=null;spellHotSide=spellWallForm==='ring'?'inside':'left';break;
    case "combat-choice": combatChoice = value; spellSquare = null; castSlot = ""; extraTargets.clear(); break;
    case "sustain-meteors": meteorVolley = Number(value); meteorSpot = null; break;
    case "cast-slot": castSlot = value; break;
    case "spell-secondary": secondarySpellTarget=value; return;
    case "spell-chaos-type": chaosSpellType=value; return;
    case "spell-cure-condition": cureSpellCondition=value; return;
    case "spell-beast": beastChoice=value; return;
    case "spell-wish": wishSpellChoice=value; return;
    case "spell-metamagic": metamagic = value; break;
    case "metamagic-heightened": heightenedTarget=value; paintBoardPreview(); return;
    case "metamagic-type": transmuteType = value; paintBoardPreview(); return;
    case "metamagic-empower": empowerDamage = event.target.checked; paintBoardPreview(); return;
    case "metamagic-seek": seekAttack = event.target.checked; paintBoardPreview(); return;
    case "metamagic-careful": carefulTargets = [...event.target.selectedOptions].map(entry=>entry.value); paintBoardPreview(); return;
    case "attack-maneuver": maneuver=value; paintBoardPreview(); return;
    case "focused-aim":
    case "spell-weapon": paintBoardPreview(); return;
    case "breath-type": breathType = value; return;
    case "feature-select": featureChoice = value; break;
    case "target-select": targetId = value; extraTargets.clear(); secondarySpellTarget=""; break;
    case "roll-mode": rollMode = value; break;
    case "cover": cover = value; break;
    case "play-art": {
      const file = event.target.files[0];
      if (file) loadArtwork(map, file);
      return;
    }
    case "custom-bonus": customWeapon.bonus = value; return;
    case "custom-damage": customWeapon.damage = value; return;
    case "custom-range": customWeapon.normalRange = value; return;
    case "custom-reach": customWeapon.reach = value; return;
    default: return;
  }
  redraw();
});


function executeCombatSelection(form, guessedSquare) {
  const value = id => form?.querySelector("#" + id)?.value;

  const actor = selectedActor();
  requireControl(actor);
  const { choice, target: creatureTarget } = combatSelection(actor, visibleTokens());
  const effect = choice?.mode === "spell" && choice.usable ? supportedSpell(choice.data.reference || choice.data.key) : null;
  const target = guessedSquare || effect?.area || effect?.cone || effect?.teleport ? null : creatureTarget;
  const meleeWeapons = classWeapons(actor, battle).filter(weapon => !weapon.normalRange && Number.isFinite(weapon.bonus));
  const weaponPick = Number(value("spell-weapon"));
  const options = {
    mode: rollMode, cover, square: spellSquare, guessedSquare, map, metamagic: value("spell-metamagic") || undefined,
    empoweredExtra:form.querySelector("#metamagic-empower")?.checked,seekingExtra:form.querySelector("#metamagic-seek")?.checked,
    transmuteType:value("metamagic-type")||undefined,heightenedTarget:value("metamagic-heightened")||undefined,carefulTargets:[...(form.querySelector("#metamagic-careful")?.selectedOptions ?? [])].map(entry=>entry.value),
    damageType: breathType,end:spellEnd,points:aimPoints(),hotSide:spellHotSide,jumpPassenger:value("storm-jump-passenger") || undefined,stormElement:value("storm-element") || undefined,
    form: effect?.custom&&allowsWallRing(effect.definition)?spellWallForm:undefined,
    slotPool: (value("cast-slot") ?? "").startsWith("pact:") ? "pact" : slotRank(value("cast-slot")) > 0 ? "spellcasting" : undefined,
    summonForm:value("summon-form") || undefined,summonType:value("summon-type") || undefined,
    secondaryTarget:value("spell-secondary") || undefined,chaosType:value("spell-chaos-type") || undefined,
    cureCondition:value("spell-cure-condition") || undefined,equipment:value("spell-equipment") || undefined,illusion:value("spell-illusion") || undefined,disguise:value("spell-disguise") || undefined,resize:value("spell-resize") || undefined,eyebite:value("spell-eyebite") || undefined,beast:value("spell-beast") || undefined,wish:value("spell-wish") || undefined,
    focusedAim: Number(value("focused-aim")) || 0,
    maneuver: value("attack-maneuver") || undefined,
    stun: form.querySelector("#stunning-strike")?.checked,
    verdant: form.querySelector("#verdant-shot")?.checked,
    keepTemp: form.querySelector("#keep-temp")?.checked,
    weapon: effect?.definition?.weaponAttack ? meleeWeapons[Number.isFinite(weaponPick) ? weaponPick : 0] : undefined,
    targets: [...form.querySelectorAll('[id^="extra-target-"]')].map((field) =>
      battle.actors.find((entry) => entry.id === field.value))
  };
  if (!choice?.usable) {
    if (choice?.manual) {
      recordSpell(battle, actor, choice.data, slotRank(value("cast-slot")), options);
      status = battle.log.at(-1);
    }
    return;
  }
  if (!guessedSquare && !battle.round && !canProvokeKennel(actor,target) && (choice.mode === "weapon" || choice.mode === "custom" ||
    (choice.mode === "spell" && !effect?.exploration && target && isCombatFoe(actor, target)))) {
    const enemy = target && isCombatFoe(actor, target) ? target : (effect?.area || effect?.cone) && spellSquare
      ? battle.actors.find((entry) => entry.side === "hostile" && actorIsUp(entry) && (noticesEnemy(battle, map, actor, entry) ||
        // Loosing a spell over a sleeper is a way to start on it.
        slumbers(entry) && inSight(battle, map, actor, entry))) : null;
    if (!beginCombat(actor, enemy, false)) throw new Error("Choose an enemy or player character to start combat.");
    return;
  }
  // Status-only buffs (Fly, etc.) have no damage[]; use ?. so exploration casts do not toast.
  if(choice.mode==='spell'&&effect?.custom&&!effect.area&&!battle.round&&effect.definition.effects.some(block=>block.kind!=='healing'&&(block.damage?.length||block.condition||block.save))){
    const foe=battle.actors.find(enemy=>isCombatFoe(actor,enemy)&&actorIsUp(enemy)&&(target?.id===enemy.id||options.targets?.some(entry=>entry?.id===enemy.id)));
    if(foe){beginCombat(actor,foe,false);if(!canTakeTurn(battle,actor))return;}
  }
  if (choice.mode === "spell") {
    const slot = slotRank(value("cast-slot"));
    const recipe = playerRollRecipe("spell",actor,target,{spell:choice.data,slot},options);
    const resolve = (state,random) => executePlayerRoll(state,map,recipe,random);
    const afterCast = () => {
      if(effect?.custom&&['sphere','movable'].includes(effect.definition.shape)){const zone=battle.spellZones?.find(zone=>zone.custom&&zone.caster===actor.id&&zone.rule.reference===choice.data.reference);if(zone){controlledZone=zone.id;hotbarSelection='spell:'+(choice.data.reference||choice.data.key);category='spell-zone-choice';}}
      status = battle.log.at(-1);
      if (!battle.round && !effect?.teleport) {
        const hitIds = new Set((battle.actionEvents?.at(-1)?.impacts ?? []).map(impact => impact.actor));
        const foe = battle.actors.find(enemy => isCombatFoe(actor, enemy) && actorIsUp(enemy) && hitIds.has(enemy.id));
        if (foe) beginCombat(actor, foe, false);
      }
      if (!battle.round && effect?.teleport) detectNearby(battle.actors.find(entry=>entry.id===actor.id));
      const caster = battle.actors.find(entry => entry.id === actor.id);
      if (meteorsFree(battle, caster?.concentration?.sustain)) {
        hotbarSelection = 'common:sustain-spell'; category = 'sustain-spell';
        status = 'Meteors ready. Click where the first one lands.';
      }
    };
    resolveInspiredAction(actor,resolve,afterCast,{damageChoice:options.metamagic==="empowered"||options.empoweredExtra,recipe});
  }
  else if (choice.mode === "potion") { if (potionUse === 'throw' && choice.data.formula) throwHealingPotion(battle, actor, target, choice.data, map); else drinkPotion(battle, actor, choice.data); }
  else {
    const weapon = choice.mode === "weapon" ? choice.data : {
      name: "Custom strike", bonus: value("custom-bonus") === "" ? null : Number(value("custom-bonus")),
      damage: value("custom-damage"), normalRange: Number(value("custom-range")) || undefined,
      reach: Number(value("custom-reach")) || 5,
    };
    if (guessedSquare) resolveGuessedStrike(actor,weapon,options);
    else performWeaponStrike(actor, target, weapon, options);
  }

}

function queuePendingStrike(actor, target, weapon, options) {
  pendingStrike = {
    actorId: actor.id,
    targetId: target.id,
    weapon: structuredClone(weapon),
    options: {
      mode: options.mode,
      cover: options.cover,
      stun: options.stun,
      verdant: options.verdant,
      focusedAim: options.focusedAim,
      maneuver: options.maneuver,
      bonusStrike: options.bonusStrike,
      kiFueled: options.kiFueled,
      classStrike: options.classStrike,
      openHand:options.openHand,stormElement:options.stormElement,
    },
    mapKey: map.key,
    round: battle.round,
  };
}

function clearPendingStrike() {
  pendingStrike = null;
  pendingInteract = null;
}

function clearPendingInteract() {
  pendingInteract = null;
}

function queuePendingInteract(job) {
  pendingInteract = {
    ...job,
    actorId: job.actorId,
    mapKey: map.key,
    round: battle.round,
  };
}

/** Reach check for investigate (≤10 ft) vs use (adjacent). */
function featureReachCheck(feature, kind) {
  return (who) => {
    if (feature?.wall) return doorWithinReach(who,feature.wall,kind==='investigate' ? 10 : 5);
    if (!feature || !Number.isInteger(feature.x)) return true;
    if (withinReach(battle, who, feature, map)) return true;
    if (kind === "investigate" && distanceFt(who, feature) <= 10) return true;
    return false;
  };
}

/**
 * Move into reach like attack approach. Returns true when the follow-up was queued
 * for after movement / opportunity attacks.
 */
/** A standing truce offer, and whether this player owes it an answer. */
function truceOffer() {
  const votes = battle.truceVotes ?? {};
  const people = pvpParticipants(battle);
  const offered = people.filter(actor => votes[actor.id]);
  if (!offered.length) return null;
  const waiting = people.filter(actor => !votes[actor.id]);
  const names = list => list.map(actor => actor.name).join(", ");
  const answer = waiting.filter(ownsForTravel);
  return {offered: names(offered), plural: offered.length > 1, waiting: names(waiting), answer: answer.length > 0,
    answering: answer, withdraw: offered.some(ownsForTravel), offering: offered.filter(ownsForTravel)};
}

/** {title, body} while the table is stuck on this player, for the tab badge and notification. */
function turnWaiting() {
  if (!context?.game || !battle?.round) return null;
  const mine = battle.actors.filter(ownsForTravel);
  const reaction = opportunity(battle)?.foe ?? battle.actors.find(actor => actor.id === battle.classReaction?.actor);
  if (reaction && mine.some(actor => actor.id === reaction.id)) return {title: "Your reaction", body: reaction.name};
  const truce = truceOffer();
  if (truce?.answer) return {title: "Truce offered", body: truce.offered};
  if (reaction) return null;
  const ready = mine.filter(actor => canTakeTurn(battle, actor) && occupies(actor) && !exploringMovement(battle, actor) &&
    (actorIsUp(actor) || needsDeathSave(battle, actor)));
  return ready.length ? {title: "Your turn", body: ready.map(actor => actor.name).join(" · ")} : null;
}

// Each client times a roll from when it first saw it, so players' clocks need not agree.
const lootSeen = new Map();
let lootTimer = 0;
let lootAwardTimer = 0;
const lootRollLeft = roll => (lootSeen.get(roll.id) ?? gameplayTime(battle)) + LOOT_ROLL_MS - gameplayTime(battle);
const claimantsOf = roll => roll.claimants.map(id => battle.actors.find(actor => actor.id === id)).filter(Boolean);

function scheduleLootRolls() {
  clearTimeout(lootTimer);
  clearTimeout(lootAwardTimer);
  if (context?.game) {
    const now=Date.now(), awards=visibleLootAwards(now);
    if (awards.length) {
      const expires=Math.min(...awards.map(award=>award.time+LOOT_AWARD_MS));
      lootAwardTimer=setTimeout(()=>redraw({soft:true}), Math.max(0,expires-now));
    }
  }
  const rolls = context?.game ? battle?.lootRolls ?? [] : [];
  for (const id of lootSeen.keys()) if (!rolls.some(roll => roll.id === id)) lootSeen.delete(id);
  if (!rolls.length) return;
  const waits = rolls.map(roll => {
    if (!lootSeen.has(roll.id)) lootSeen.set(roll.id, gameplayTime(battle));
    // Whoever reached first settles it; the others only step in if that player has gone.
    const first = claimantsOf(roll)[0];
    return lootRollLeft(roll) + (first && ownsForTravel(first) ? 0 : 6000);
  });
  if (!battle.pausedAt) lootTimer = setTimeout(resolveDueLoot, Math.max(250, Math.min(...waits)));
}

function resolveDueLoot() {
  if (battle?.pausedAt) return;
  const due = (battle?.lootRolls ?? []).filter(roll => lootRollLeft(roll) <= 0).map(roll => roll.id);
  lootTimer = setTimeout(scheduleLootRolls, 1500);
  if (!due.length || table?.writing || battle.movement || battle.classReaction) return;
  void interact(() => { resolveLootRolls(battle, due); status = battle.log.at(-1); });
}

/** Claims still open to this player's party. */
// A hero without darkvision in an unlit square sees almost nothing, and the hotbar's
// light buttons sit in a drawer. Say so where the player is looking.
function darknessCard() {
  const actor = selectedActor();
  if (!actor || !canControl(actor) || actor.x == null || !actorIsUp(actor) || incapacitated(actor) || actor.wildShape ||
      (actor.sceneKey ?? map.key) !== map.key || sceneLighting(battle, map).mode !== 'authored') return null;
  const seat = map.key + ':' + actor.id;
  if (perceivedLight(battle, map, actor, actor) !== 'dark') {
    if (darknessDismissed === seat) darknessDismissed = "";
    return null;
  }
  // A torch can't pierce magical darkness, so don't offer one there.
  if (darknessDismissed === seat || sceneLightReader(battle, map)(actor) === 'magicalDark') return null;
  const sources = [canLightTorch(actor) && {id: 'torch', label: 'Light torch'}, canLightLantern(actor) && {id: 'lantern', label: 'Light lantern'}].filter(Boolean);
  const handsFull = occupiedEquipmentHands(actor) === 2 || handsOccupied(actor);
  const waiting = Boolean(battle.round) && !canTakeTurn(battle, actor);
  const hint = !sources.length ? "No torch or lantern. Stay near someone with a light, or have them cast Light."
    : handsFull ? "Free a hand to light a torch or lantern."
    : waiting ? "You can light one on your turn."
    : "You need a light to see.";
  return {seat, name: actor.name, hint, actions: handsFull ? [] : sources, waiting};
}

/** A weapon caught on a sticky shield is a choice, so it is put in front of whoever it happened to. */
function stuckCard() {
  const actor = selectedActor();
  const held = actor?.conditions?.find(effect => effect.stuck);
  if (!held || !battle.round || !canControl(actor) || !actorIsUp(actor) || incapacitated(actor)) return null;
  const bearer = battle.actors.find(other => other.id === (held.grappler ?? held.stuckOn));
  if (!bearer || held.stuckOn && distanceFt(actor, bearer) > 5) return null;
  const budget = turnView(battle, actor), waiting = !canTakeTurn(battle, actor), used = waiting || Boolean(budget.action);
  const pull = escapeOf(actor) === held && {id: 'common:escape', label: held.stuckOn ? 'Pull it free' : 'Break free', disabled: used};
  return {name: actor.name, weapon: held.stuck, bearer: bearer.name, held: Boolean(held.grappler),
    hint: waiting ? "You can choose on your turn." : held.grappler
      ? "You can't move while you hold on. Letting go is free."
      : "Pulling it free takes your action.",
    actions: [pull, held.grappler && {id: 'common:let-go', label: 'Let go', disabled: waiting}].filter(Boolean)};
}

/** Say on screen what a delve's furniture or floor just did, not only in the log. */
/** Shows what a sleeper just heard, and starts the fight if that woke it. True when a fight began. */
function tellOfSleepers() {
  let began = false;
  for (const sleeper of battle.actors) {
    const heard = sleeper.sleeper;
    if (!heard?.news) continue;
    storyToasts.show({ key: "sleeper:" + crypto.randomUUID(), label: "Delve", name: "Quietly now", entries: [heard.news] }, { force: true, duration: 8000 });
    delete heard.news;
    const waker = battle.actors.find(actor => actor.id === heard.wokenBy);
    delete heard.wokenBy;
    if (waker && !battle.round) began = beginCombat(waker, sleeper, true) || began;
  }
  return began;
}

function delveNotice(name, before) {
  const lines = battle.log.slice(battle.log.lastIndexOf(before) + 1);
  if (lines.length) storyToasts.show({ key: "delve:" + crypto.randomUUID(), label: "Delve", name, entries: lines }, { duration: 7000 });
}

/** Who answers for the road: the picked character if it is yours, otherwise the first of yours. */
function roadHero() {
  const picked = selectedActor();
  return picked && canControl(picked) ? picked : battle.actors.find(actor => actor.side === "party" && actorIsUp(actor) && canControl(actor));
}

/** An egg of one of your characters that is ready to hatch, said where nobody can miss it. */
function eggCard() {
  if (battle.round) return null;
  const actor = [selectedActor(), ...battle.actors].find(entry => entry && !entry.summoner && canControl(entry) && eggsOf(entry).some(eggReady));
  if (!actor) return null;
  const egg = eggsOf(actor).find(eggReady);
  return {seat: actor.id + ':egg:' + egg.instanceId, title: actor.name + '’s egg is cracking', text: 'It has come through enough delves. Draw what is inside.',
    actions: [{id: 'egg|' + actor.id + '|' + egg.instanceId, label: 'Hatch it'}]};
}
const shownEggCard = () => { const card = eggCard(); return card?.seat === fixtureDismissed ? null : card; };

/** Draw what comes out; the egg becomes that pet. */
function openHatch(actor, eggId) {
  if (!actor || !canControl(actor) || battle.round) return;
  openPetStudio({egg: eggId, owner: actor.name, onHatch: async design => {
    let problem;
    const hatched = await interact(() => {
      const hero = battle.actors.find(entry => entry.id === actor.id);
      requireControl(hero);
      const pet = petById(hero, hatchPet(battle, hero, eggId, design));
      syncRewardSheets(battle);
      log(battle, hero.name + '’s egg hatches. Say hello to ' + pet.name + '.');
      status = battle.log.at(-1);
      recordTale(battle, hero, 'Egg hatched', status);
    }, {onError: failure => { problem = failure; }});
    if (!hatched) throw problem ?? Error('The table is busy. Try again in a moment.');
    playNotice('pet-hatched:' + eggId, 'The egg hatches', status);
  }});
}

/** What the selected character can do with the shrine, spring, peddler or guarded chest beside them. */
function delveCard() {
  const actor = selectedActor();
  if (isWild(map)) return valeHud();
  if (!isDelve(map)) return shownEggCard();
  // Something on the road waits on the whole party, so it shows with nobody picked.
  const road = roadHero() ? roadCard(battle, map, roadHero()) : null, near = road?.actions.some(action => !action.disabled);
  if (!actor || !canControl(actor)) return road ?? shownEggCard();
  // A chest card waved away must not take the ladder beside it with it.
  const chest = chestCard(actor);
  // What is met on the road comes first while it can be answered from here.
  const card = (near ? road : null) ?? fixtureCard(battle, map, actor) ?? (chest?.seat === fixtureDismissed ? null : chest) ?? climbCard(actor) ?? ledgeCard(actor) ?? road ?? eggCard();
  if (!card) { if (!chest) fixtureDismissed = ""; return null; }
  return fixtureDismissed === card.seat ? null : card;
}

// ---------- Glasswater Vale ----------
const inVale = actor => actor?.side === 'party' && (actor.sceneKey ?? map.key) === map.key;
/** What the vale offers beside the selected hero: a chest, then whatever the ground has, then a climb. */
function valeHud() {
  // A fight, a fall or a step away puts the rod down and brings the eyes back to the board.
  const angler = angling.actorId && battle.actors.find(entry => entry.id === angling.actorId);
  if (angling.actorId && (battle.round || !angler || !actorIsUp(angler) || !angling.stillAt(angler))) queueMicrotask(() => angling.stop());
  if (looking && battle.round) queueMicrotask(lookBack);
  if (battle.round) closeValeView();
  if (valeWiped(battle)) return valeCard(battle, map, battle.actors.find(inVale));
  if (looking) return {seat: 'vale:look', fixed: true,
    title: looking === 'summit' ? 'The Summit of the Greyback' : looking === 'overlook' ? 'Bellwater from Lantern Hill' : 'Sunset on Glasswater',
    text: looking === 'summit' ? 'You climb up on the cairn. All of Glasswater lies below.' :
      looking === 'overlook' ? 'Red roofs, the Mere and the mountains. Drag to look around.' : 'Drag to look around while the sun goes down.',
    actions: [{id: 'vale|back', label: 'Back to the board'}]};
  // The rod has its own panel at the foot of the board.
  if (angling.actorId) return null;
  const actor = selectedActor();
  // Only for your own heroes: a villager's token picked up by a click has nothing to gather or sell.
  if (!inVale(actor) || !canControl(actor)) return shownEggCard();
  const chest = chestCard(actor), here = valeCard(battle, map, actor), climb = climbCard(actor);
  // What is merely to hand waits behind its marker until asked for, so walking about stays uncovered.
  if (valeAsked && here?.seat !== valeAsked) valeAsked = '';
  const open = here && (here.fixed || here.seat === valeAsked || valeTelling) ? here : null;
  let card = (chest?.seat === fixtureDismissed ? null : chest) ??
    (open && climb ? {...open, actions: [...open.actions, ...climb.actions]} : open ?? climb) ?? ledgeCard(actor) ?? eggCard();
  // A step away, or closing the card, ends the reminiscing.
  if (valeTelling && (card?.seat !== valeTelling.seat || fixtureDismissed === valeTelling.seat)) valeTelling = null;
  if (!card) { if (!chest) fixtureDismissed = ""; return null; }
  // Looking through their eyes, they can already see it.
  if (card.view && firstPersonChosen()) card = {...card, view: null};
  if (valeTelling) card = {...card, title: valeTelling.who, text: valeTelling.words,
    actions: [{id: 'vale|farewell', label: 'Wish ' + valeTelling.who + ' a merry Christmas'},
      ...card.actions.filter(entry => entry.id !== 'vale|memory|' + valeTelling.arg)]};
  return fixtureDismissed === card.seat ? null : card;
}

/** Whether this hero stands near enough the open shop's keeper to deal. */
function atTownShop(actor) {
  return Boolean(inVale(actor) && !battle.round &&
    valeCard(battle, map, actor)?.actions.some(action => action.id === 'vale|shop|' + townShop));
}
function openTownShop(actor, id) {
  townShop = id;
  if (!atTownShop(actor)) return;
  shopOpen = true; shopMode = 'buy'; shopQuantities.clear(); status = '';
  restOpen = storyOpen = partyOpen = toolsOpen = tableOpen = false;
  lockerOpen = null; valeAsked = '';
  redraw();
  root()?.querySelector('.shop-flyout [data-play="shop-close"]')?.focus({preventScroll:true});
}

/** The marker over whatever the selected hero could do something with, while its card is put away. */
function valeMarks() {
  if (!isWild(map) || battle.round || looking || angling.actorId) return [];
  const actor = selectedActor();
  if (!inVale(actor) || !canControl(actor)) return [];
  const card = valeCard(battle, map, actor);
  if (!card?.at || card.fixed || card.seat === valeAsked) return [];
  return [{action: 'vale-open', label: card.title, vale: card.seat, quiet: true, ...card.at}];
}
function openValeCard(seat) {
  fixtureDismissed = '';
  valeAsked = seat;
  redraw();
}
/** A click on the thing itself, when it is not ground to walk on, asks for its card too. */
function valeThingClick(x, y) {
  if (!context?.game || !['move', 'interact'].includes(category) || tool !== 'move' || areaOf(map)?.walkable(x, y)) return false;
  const [mark] = valeMarks();
  if (mark?.square?.x !== x || mark.square.y !== y) return false;
  dropHoverPreview();
  openValeCard(mark.vale);
  return true;
}

/** After anything done out there: places go in the journal, the trail throws something up, camps empty. */
function tendVale(cursor) {
  tidyBoats(battle);
  // Boarding, a rescue and the like move people without a walk; the journal keeps up with those too.
  for (const actor of battle.actors) if (inVale(actor)) noteVale(battle, actor);
  const walks = (battle.actionEvents ?? []).filter(event => event.id > cursor && event.kind === 'move' && event.side === 'party');
  for (const event of walks) {
    const actor = battle.actors.find(entry => entry.id === event.actor);
    if (!inVale(actor) || !canControl(actor)) continue;
    // The places announce themselves as any story passage does; this keeps the field journal and the trails.
    const news = valeMoved(battle, map, actor, {path: event.path ?? [], sailing: Boolean(event.sailing)});
    if (!news.meeting) continue;
    playNotice('vale-meeting:' + event.id, news.meeting.title, news.meeting.text);
    if (news.meeting.fight) {
      beginCombat(actor, battle.actors.find(entry => entry.origin === 'vale-trail' && actorIsUp(entry)), true);
      break;
    }
  }
  for (const name of settleCamps(battle))
    playNotice('vale-camp:' + name + ':' + Date.now(), name, 'The camp is quiet. Whatever they kept is yours for the taking.');
}

let lastPet = 0;
/** A hand out to an animal near the chosen hero: everyone beside them sees it come over, hearts and all. */
document.addEventListener('pet-wanted', event => {
  const animal = event.detail, actor = selectedActor();
  if (!context?.game || battle.round || !inVale(actor) || !canControl(actor) || !actorIsUp(actor)) return;
  if (Math.hypot(animal.x - actor.x - .5, animal.z - actor.y - .5) > PET_REACH + .3) return;
  event.preventDefault();
  if (performance.now() - lastPet < 900) return;
  lastPet = performance.now();
  showPet(actor.id, animal.herd, animal.n, petLine(animal.kind));
  const viewer = table ? syncTacticalScope() : null;
  if (viewer) table.live?.send({type: 'pet', herd: animal.herd, n: animal.n, actorId: viewer.actorId, revision: table.revision});
});
function showPet(actorId, herd, n, line = '') {
  document.dispatchEvent(new CustomEvent('wayfarer:pet', {detail: {actorId, herd, n, line}}));
}

/** One thing chosen from a vale card. The rod and the looks around are this player's screen only. */
function useVale(verb, arg, event) {
  if (verb === 'rescue') return interact(() => { status = valeUse(battle, map, null, 'rescue').status; });
  if (verb === 'back') return lookBack();
  if (verb === 'farewell') { valeTelling = null; return redraw(); }
  if (verb !== 'memory') valeTelling = null;
  const actor = selectedActor();
  if (!inVale(actor) || !canControl(actor)) return;
  if (verb === 'home') return void walkHome(actor);
  if (verb === 'delve') return askSite(actor, arg);
  if (verb === 'shop') return openTownShop(actor, arg);
  if (verb === 'bouts') { boutDraft = null; return openBout(); }
  if (verb === 'fish') {
    const spot = castSpot(actor);
    return spot && startFishing(actor, spot);
  }
  angling.stop();
  // A signpost in another area of the country: the table moves the party once the walk is called.
  let onward = null;
  return interact(() => {
    const hero = selectedActor();
    requireControl(hero);
    const followers = verb === 'board' || verb === 'travel' ? partyFollowers(battle, map, hero,
      {owns: ownsForTravel, staying: other => stayingHeroes().has(other.id)}) : [];
    const result = valeUse(battle, map, hero, verb, arg, {followers});
    status = result.status;
    if (result.go) { onward = {travelActor: structuredClone(result.go.map), landing: result.go.landing, together: true, status: result.status}; return; }
    if (result.memory) valeTelling = {...result.memory, arg, seat: valeCard(battle, map, hero)?.seat};
    else if (result.speech) speechBubbles.say(result.speech.actorId, result.speech.lines, {name: result.speech.name});
    // Getting in and out shows for itself.
    else if (!result.moved) playNotice('vale:' + verb + ':' + Date.now(), result.title ?? 'Glasswater Vale', result.status);
    if (result.fight) beginCombat(hero, battle.actors.find(entry => entry.origin === 'vale-camp-owlbear'), true);
  }).then(() => {
    if (onward) return void interact(() => completeYpFloorTravel(selectedActor(), onward));
    // A signpost carries a hero a long way at once: take the view with them.
    const there = verb === 'travel' && selectedActor();
    if (there) camera?.control('token', cameraActorPoint(there));
  });
}

/**
 * A hero at a way down asks to go in. Everyone in the party is asked, as at the delve board, and the floor
 * opens when the last of them says yes.
 */
function askSite(actor, site) {
  return interact(async () => {
    const hero = battle.actors.find(entry => entry.id === actor.id);
    requireControl(hero);
    setDelveSite(battle, hero, site);
    const plan = setDelveReady(battle, hero, true, Math.random, delveBoardScope());
    if (!plan) { status = "Waiting for the rest of the party to agree."; scheduleSoftRedraw(); return; }
    status = "The way down opens.";
    const destinationMap = delveDeparture(battle, hero, plan);
    if (table) pendingHubDepart = {destinationMap, plan, fresh: true};
    else {
      await sendParty(plan);
      await completeExpeditionTravel({travelExpedition: destinationMap});
    }
  }, {remaining: 6, cosmetic: true});
}

function startFishing(actor, spot) {
  const near = watersAt(spot.x, spot.y, actor.sceneKey), ground = areaOfActor(actor, map);
  angling.start({actorId: actor.id, spot, at: {x: actor.x, y: actor.y}, phase: () => skyAt(Date.now()).phase,
    // Out in a boat you are over the deeps.
    waters: near === 'shore' && boatOf(battle, actor) ? 'deep' : near,
    cells: castCells(actor), isWater: (x, z) => ground.waterAt(x, z) && !ground.walkable(x, z)});
}

/** A click on water within reach is a cast there: again, or to take the rod out. */
function castClick(x, y) {
  if (!context?.game || !isWild(map) || battle.round || looking || !['move', 'interact'].includes(category) || tool !== 'move') return false;
  const actor = selectedActor();
  if (!actor || !canControl(actor) || !actorIsUp(actor) || !canCast(actor, {x, y})) return false;
  // In a boat a click rows, until the rod is out.
  if (angling.actorId !== actor.id && boatOf(battle, actor)) return false;
  dropHoverPreview();
  if (angling.actorId === actor.id) angling.aim({x, y});
  else startFishing(actor, {x, y});
  return true;
}

/** Pull for a square: water is rowed to, land is rowed up to and stepped out on. */
function rowTo(x, y) {
  angling.stop();
  return interact(() => {
    const hero = selectedActor();
    requireControl(hero);
    const rowed = sail(battle, map, hero, {x, y});
    if (rowed.ashore) status = hero.name + ' steps ashore.';
    else if (rowed.short && !rowed.moved) status = 'The boat can’t get any nearer to that.';
  });
}

/** A click on the board that is meant for a boat rather than for feet. True when it has been dealt with. */
function boatClick(x, y) {
  if (!context?.game || !isWild(map) || battle.round || !['move', 'interact'].includes(category) || tool !== 'move') return false;
  const actor = selectedActor();
  if (!actor || !canControl(actor) || !actorIsUp(actor)) return false;
  const boat = boatOf(battle, actor);
  if (!boat) {
    // A click on a boat within reach climbs into it: its square, or the planks either side.
    const beside = boatBeside(battle, actor);
    if (!beside || x !== beside.x || Math.abs(y - beside.z) > 1) return false;
    dropHoverPreview();
    useVale('board', beside.id);
    return true;
  }
  // Whoever is clicked is picked, and a chest within reach is opened, as anywhere else.
  const chest = chestClick(x, y);
  if (tokenAt(x, y, pickedAt(x, y), false) || chest && withinChestReach(battle, actor, chest, map)) return false;
  dropHoverPreview();
  rowTo(x, y);
  return true;
}

function lookAround(kind, actor) {
  const grid = root()?.querySelector('#play-grid');
  if (!grid?.lookOut) return;
  angling.stop();
  looking = kind;
  // From the summit, down over the lake; from the water, across it to the Greyback and the sinking sun.
  // From Lantern Hill, north-west over the city to the Mere and the mountains.
  const toward = kind === 'summit' ? {x: 42, y: 36, pitch: -.3, swing: 0, lift: 5} :
    kind === 'overlook' ? {x: 100, y: 70, pitch: -.13, swing: 0, lift: 7} : {x: 6, y: 6, pitch: .06, swing: -.3, lift: 0};
  // Late afternoon through to dusk over most of a minute, by this screen's clock alone.
  const from = performance.now();
  grid.skyClock?.(() => DAY_MS * (.44 + .085 * Math.min(1, (performance.now() - from) / 50000)));
  grid.lookOut(Math.atan2(toward.x - actor.x, actor.y - toward.y) + toward.swing, toward.pitch, actor.id, toward.lift);
  redraw({soft: true});
}
function lookBack() {
  if (!looking) return;
  looking = null;
  const grid = root()?.querySelector('#play-grid');
  grid?.skyClock?.(null);
  grid?.lookBack?.();
  redraw({soft: true});
}
function leaveValeScreens() {
  angling.stop();
  lookBack();
}
// At a viewpoint, V (or the eye button) shows that view rather than only the hero's own eyes.
document.addEventListener('view-wanted', event => {
  const actor = isWild(map) && !looking && !battle.round && !angling.actorId ? selectedActor() : null;
  const view = actor && inVale(actor) && canControl(actor) && valeCard(battle, map, actor)?.view;
  if (!view) return;
  event.preventDefault();
  lookAround(view, actor);
});
// Turning back with V ends the look as surely as the button does.
document.addEventListener('look-ended', lookBack);
// Space works the rod, and Escape puts it down or looks back.
document.addEventListener('keydown', event => {
  if (!angling.actorId && !looking || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]') ||
      event.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),.game-chat')) return;
  if (event.key === 'Escape') leaveValeScreens();
  else if (event.key === ' ' && angling.actorId) { if (!event.repeat) angling.press(); }
  else return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
document.addEventListener('keyup', event => { if (event.key === ' ') { angling.release(); landSpace(); } }, true);

// Through a character's eyes Space jumps, and held it takes a flyer up from either view. It never presses whatever the mouse last left focus on; a
// control reached with Tab is being worked from the keyboard, and keeps its Space.
const SPACE_KEPT = '[role="dialog"],[role="alertdialog"],[role="listbox"],aside.tavern-conversation,aside.game-parley,aside.equipment-panel,.delve-summary,.chest-reveal,.trade-panel,.rest-panel-body';
let tabbedTo = false;
document.addEventListener('keydown', event => { if (event.key === 'Tab') tabbedTo = true; }, true);
document.addEventListener('pointerdown', () => { tabbedTo = false; }, true);
document.addEventListener('keydown', event => {
  if (event.key !== ' ' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !context?.game || angling.actorId || looking || walkShut(event.target) || event.target.closest?.(SPACE_KEPT)) return;
  const eyes = root()?.querySelector('.board-frame.eyes'), wings = flyer();
  if (!eyes && !wings) return;
  const control = event.target.closest?.('button,a,summary,[role="button"]');
  // In a fight Space still ends the turn, from anywhere but a focused control; a flyer's waits for the
  // key to come up, since holding it takes off.
  if (control ? tabbedTo : battle.round && !wings) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  control?.blur();
  if (event.repeat) return;
  if (wings) takeOff(wings);
  else if (!battle.round) jumpKey();
}, true);

/** Home by the signpost or the journal: out of the boat first. */
async function walkHome(actor) {
  leaveValeScreens();
  const boat = boatOf(battle, actor);
  if (boat) await valeWrite(() => { for (const one of crewOf(battle, boat)) leaveBoat(battle, one); });
  selectedId = actor.id;
  pressPlay('hub-action', 'walk-home');
}

/** A change made by the rod or the journal waits its turn rather than being dropped. */
async function valeWrite(run) {
  for (let tries = 0; tries < 30; tries++) {
    let ran = false;
    await interact(() => { ran = true; run(); }, {quietError: true});
    if (ran) return true;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  return false;
}

// A price that may wrap between coins, but never between a number and its coin.
const unbroken = copper => coinValueText(copper).replace(/ (?=[cseg]p)/g, '\u00a0');

/** Everything found so far in the vale, and the two things a table may want from anywhere in it. */
/** The Field Journal, opened on the hero in hand. Only your own characters are offered. */
// ---------- PvP bouts ----------
const boutRoom = () => table ? table.state : previewState;
const boutFighters = () => (boutRoom()?.battle.actors ?? battle.actors)
  .filter(actor => isPlayerCharacter(actor) && !actor.dead && !actor.removedByHost);
/** A bout is called from the Colosseum in Bellwater, by a hero standing in it. */
function atColosseum(actor) {
  return Boolean(inVale(actor) && canControl(actor) && !battle.round && !battle.boutId && !dmRun(battle) &&
    valeCard(battle, map, actor)?.actions.some(action => action.id === 'vale|bouts'));
}
const boutOffered = () => atColosseum(selectedActor()) && boutFighters().length > 1;
const boutSide = actor => actor.partyId === "party-1" ? 1 : actor.partyId === "party-2" ? 2 : 0;
/** Nobody walks out of a bout from the tools, bets and all. It is called off only when a fighter's player has gone. */
const boutStuck = () => {
  if (!table) return true;
  const here = onlinePlayerIds(table.players);
  return battle.actors.some(actor => boutSide(actor) && battle.controllers?.[actor.id] && !here.has(battle.controllers[actor.id]));
};
const seatName = id => table?.players?.find(entry => entry.id === id)?.username ?? "another player";

/** Everyone who has been given a side in the panel. */
function boutChosen() {
  const here = new Set(boutFighters().map(actor => actor.id));
  return Object.fromEntries(Object.entries(boutDraft.sides).filter(([id, side]) => side && here.has(id)));
}

function openBout() {
  if (boutDraft) { boutDraft = null; redraw(); return; }
  if (!boutOffered()) return;
  const fighters = boutFighters();
  // Whoever has come to the Colosseum is up for it; if only one has, anyone in the room may be named.
  const came = fighters.filter(actor => inVale(actor) && inColosseum(actor.x, actor.y));
  const keen = came.length > 1 ? came : fighters, parties = [...new Set(keen.map(actorPartyId))];
  // Two parties are the two sides already; one party is dealt out turn about.
  boutDraft = {theme: "random", stakes: {1: 0, 2: 0}, sides: Object.fromEntries(fighters.map(actor => {
    const party = parties.indexOf(actorPartyId(actor)), index = keen.indexOf(actor);
    return [actor.id, index < 0 ? 0 : parties.length > 1 ? party < 2 ? party + 1 : 0 : index % 2 + 1];
  }))};
  restOpen = partyOpen = toolsOpen = tableOpen = storyOpen = shopOpen = false;
  tavernTalk = null;
  valeAsked = '';
  redraw();
  root()?.querySelector('.bout-flyout [data-play="bout-open"]')?.focus({preventScroll: true});
}

function boutPanel() {
  const fighters = boutFighters(), chosen = boutChosen();
  const controllers = boutRoom()?.battle.controllers ?? {};
  const purses = {actors: fighters, controllers};
  const problem = boutProblem(purses, chosen, boutDraft.stakes);
  const asks = table ? boutAsks({controllers}, {sides: chosen, by: controller}) : [];
  const pick = (play, data, label, on) => `<button type="button" class="game-button bout-pick" data-play="${play}" ${data} aria-pressed="${on}">${label}</button>`;
  const count = side => Object.values(chosen).filter(value => value === side).length;
  return `<h2>PvP bout</h2>
 <p class="party-help">A new arena every time, with the two sides out of each other’s sight. Both come in rested. Nobody dies, and HP, spells and items are put back afterwards.</p>
 <h3>Arena</h3>
 <div class="bout-row" role="group" aria-label="Arena">${[["random", "Surprise us"], ...Object.entries(ARENAS).map(([key, arena]) => [key, arena.name])]
    .map(([key, name]) => pick("bout-theme", `data-id="${key}"`, escape(name), boutDraft.theme === key)).join("")}</div>
 <h3>Sides</h3>
 <ul class="bout-fighters">${fighters.map(actor => {
    const level = Object.values(actor.classRules?.levels ?? {}).reduce((total, value) => total + Number(value || 0), 0);
    const owner = controllers[actor.id];
    const note = [level ? "Level " + level : "", table ? owner === controller ? "yours" : owner ? seatName(owner) : "unclaimed" : ""].filter(Boolean).join(" · ");
    return `<li><span><strong>${escape(actor.name)}</strong><small>${escape(note)}</small></span>
   <span class="bout-row" role="group" aria-label="Side for ${escape(actor.name)}">${[[1, "Blue"], [2, "Red"], [0, "Out"]]
      .map(([side, label]) => pick("bout-side", `data-id="${escape(actor.id)}" data-side="${side}"`, label, (boutDraft.sides[actor.id] ?? 0) === side)).join("")}</span></li>`;
  }).join("")}</ul>
 <h3>Bets</h3>
 <p class="party-help">The winner takes what the other side bet. A draw moves nothing.</p>
 ${[1, 2].map(side => betRow("bout-stake", side, boutDraft.stakes[side], boutPurse(purses, chosen, side))).join("")}
 <p class="party-help" role="status">${escape(problem || count(1) + " against " + count(2) + (asks.length ? " · " + asks.map(seatName).join(" and ") + " must accept" : ""))}</p>
 <button type="button" class="button primary" data-play="bout-send"${problem || table?.writing ? " disabled" : ""}>${asks.length ? "Send the challenge" : "Start the bout"}</button>
 <button type="button" class="button outline small" data-play="bout-open">Close</button>`;
}

/** One side's bet, raised and lowered a gold piece or ten at a time. */
function betRow(play, side, stake, purse) {
  const step = (by, label) => `<button type="button" class="game-button bout-pick" data-play="${play}" data-side="${side}" data-step="${by}" aria-label="${by > 0 ? "Raise" : "Lower"} the ${side === 1 ? "Blue" : "Red"} bet by ${Math.abs(by)}"${by < 0 ? stake <= 0 ? " disabled" : "" : stake >= purse ? " disabled" : ""}>${label}</button>`;
  return `<div class="bout-bet" role="group" aria-label="${side === 1 ? "Blue" : "Red"} bet">
   <span><strong>${side === 1 ? "Blue" : "Red"} bets ${stake} gp</strong><small>of ${purse} gp</small></span>
   <span class="bout-row">${step(-10, "−10")}${step(-1, "−1")}${step(1, "+1")}${step(10, "+10")}</span></div>`;
}
const stepped = (stake, step, purse) => Math.max(0, Math.min(purse, stake + Number(step)));
const betText = stakes => stakes?.[1] || stakes?.[2] ? "Blue bets " + (stakes[1] ?? 0) + " gp · Red bets " + (stakes[2] ?? 0) + " gp" : "Nothing bet";

/** The card across the top: a challenge waiting on an answer, or the bout under way. */
function boutNotice() {
  if (!context?.game) return null;
  if (battle.boutId) {
    const status = boutStatus(battle), over = !battle.round;
    const mine = battle.actors.filter(actor => isPlayerCharacter(actor) && boutSide(actor) && ownsForTravel(actor));
    return {inBout: true, over, winner: over ? battle.boutResult?.winner ?? status.winner ?? 0 : null, counts: status.counts,
      arena: map.title, canYield: !over && mine.some(actorIsUp), armed: boutYieldArmed, stakes: boutRoom()?.bout?.stakes,
      // What yielding would cost: the bet of whichever side of yours is up.
      forfeit: boutRoom()?.bout?.stakes?.[boutSide(mine.find(actor => actor.id === currentActor(battle)?.id) ?? mine.find(actorIsUp) ?? {})] ?? 0,
      canLeave: over && (!table || mine.length > 0), back: "the Colosseum"};
  }
  const call = boutCall(battle);
  if (!call) return null;
  const controllers = boutRoom()?.battle.controllers ?? battle.controllers ?? {};
  const asked = boutAsks({controllers}, call);
  if (call.by === controller) return {mine: true, bet: betText(call.stakes), waiting: asked.filter(id => !call.accepted.includes(id)).map(seatName).join(" and ")};
  if (!asked.includes(controller)) return null;
  const names = side => boutFighters().filter(actor => call.sides[actor.id] === side).map(actor => actor.name).join(", ");
  // Your own side's bet can be changed before you agree; that sends the challenge back the other way.
  const stakes = boutCounter?.id === call.id ? boutCounter.stakes : call.stakes;
  const own = [1, 2].filter(side => boutFighters().some(actor => call.sides[actor.id] === side && controllers[actor.id] === controller));
  const changed = own.some(side => stakes[side] !== call.stakes[side]);
  const accepted = call.accepted.includes(controller);
  return {id: call.id, challenger: call.name, arena: ARENAS[call.theme]?.name ?? "an arena", blue: names(1), red: names(2),
    accepted, changed, bet: betText(call.stakes), rows: accepted ? "" : own.map(side =>
      betRow("bout-raise", side, stakes[side], boutPurse({actors: boutFighters(), controllers}, call.sides, side))).join("")};
}

/** The room as it will be with the fight laid out in a new arena. */
function enterBout(previous, sides, theme, seed, stakes) {
  const largest = Math.max(...[1, 2].map(side => Object.values(sides).filter(value => value === side).length));
  return startBout(previous, boutMap({theme, seed, largest}), {sides, stakes});
}

function useBout(play, data) {
  if (play === "bout-open") return openBout();
  if (play === "bout-theme" || play === "bout-side") {
    if (!boutDraft) return;
    if (play === "bout-theme") boutDraft.theme = data.id;
    else boutDraft.sides[data.id] = Number(data.side);
    redraw();
    return;
  }
  if (play === "bout-stake") {
    if (!boutDraft) return;
    const controllers = boutRoom()?.battle.controllers ?? {}, side = Number(data.side);
    boutDraft.stakes[side] = stepped(boutDraft.stakes[side], data.step, boutPurse({actors: boutFighters(), controllers}, boutChosen(), side));
    redraw();
    return;
  }
  if (play === "bout-raise") {
    const call = boutCall(battle), side = Number(data.side);
    if (!call) return;
    if (boutCounter?.id !== call.id) boutCounter = {id: call.id, stakes: {...call.stakes}};
    const controllers = boutRoom()?.battle.controllers ?? {};
    boutCounter.stakes[side] = stepped(boutCounter.stakes[side], data.step, boutPurse({actors: boutFighters(), controllers}, call.sides, side));
    redraw();
    return;
  }
  if (play === "bout-yield" && !boutYieldArmed) { boutYieldArmed = true; redraw(); return; }
  const me = table?.players?.find(entry => entry.id === controller)?.username ?? "A player";
  const options = {cosmetic: true};
  let run;
  if (play === "bout-send") {
    if (!boutDraft) return;
    const sides = boutChosen(), themes = Object.keys(ARENAS);
    const theme = boutDraft.theme === "random" ? themes[Math.floor(Math.random() * themes.length)] : boutDraft.theme;
    const seed = 1 + Math.floor(Math.random() * 0x7ffffff0), stakes = {...boutDraft.stakes};
    options.retryMove = boutOffered;
    run = () => {
      const previous = tableState(), everyone = previous.battle.actors;
      boutDraft = null;
      if (table && boutAsks({controllers: battle.controllers}, {sides, by: controller}).length) {
        battle.story ??= {};
        callBout({actors: everyone, controllers: battle.controllers, story: battle.story, round: battle.round}, {sides, theme, seed, stakes}, controller, me);
        status = "Challenge sent.";
        return;
      }
      return {floorTravel: enterBout(previous, sides, theme, seed, stakes)};
    };
  } else if (play === "bout-counter") {
    const counter = boutCounter;
    if (!counter) return;
    options.retryMove = () => boutCall(battle)?.id === counter.id;
    run = () => {
      const call = boutCall(battle);
      if (call?.id !== counter.id) throw new Error("The challenge changed. Look again.");
      callBout({actors: tableState().battle.actors, controllers: battle.controllers, story: battle.story, round: battle.round},
        {...call, stakes: counter.stakes}, controller, me);
      boutCounter = null;
      status = "Sent back with your bet.";
    };
  } else if (play === "bout-accept" || play === "bout-decline") {
    // An answer is to the challenge as it was shown: a bet changed meanwhile has to be seen first.
    const shown = data.id;
    options.retryMove = () => Boolean(boutCall(battle));
    run = () => {
      const call = boutCall(battle);
      if (!call) throw Error("That challenge has lapsed.");
      if (play === "bout-accept" && call.id !== shown) throw Error("The challenge changed. Look again.");
      const answer = answerBout({story: battle.story, controllers: battle.controllers, log: battle.log}, controller, play === "bout-accept", me);
      if (answer === "ready") return {floorTravel: enterBout(tableState(), call.sides, call.theme, call.seed, call.stakes)};
    };
  } else if (play === "bout-yield") {
    boutYieldArmed = false;
    options.cosmetic = false;
    run = () => {
      // Your fighters bow out: down but unhurt, the same as being dropped.
      const mine = battle.actors.filter(actor => isPlayerCharacter(actor) && boutSide(actor) && ownsForTravel(actor) && actorIsUp(actor));
      // Holding fighters on both sides, you yield for whichever of them is up.
      const up = currentActor(battle), side = boutSide(mine.find(actor => actor.id === up?.id) ?? mine[0] ?? {});
      for (const actor of mine.filter(actor => boutSide(actor) === side)) {
        Object.assign(actor, {hp: 0, stable: true, prone: true});
        log(battle, actor.name + " yields.");
      }
    };
  } else if (play === "bout-return") {
    boutYieldArmed = false;
    options.retryMove = () => Boolean(battle.boutId && !battle.round);
    run = () => ({floorTravel: endBout(tableState())});
  } else return;
  return interact(run, options).then(() => {
    if (battle.boutId && battle.round) {
      const up = currentActor(battle);
      if (up && ownsForTravel(up)) selectedId = up.id;
    } else if (!battle.actors.some(actor => actor.id === selectedId)) {
      selectedId = battle.actors.find(actor => actor.side === "party" && canControl(actor))?.id ?? "";
    }
    redraw();
  });
}

function openRecords() {
  const mine = battle.actors.filter(actor => isPlayerCharacter(actor) && canControl(actor));
  const picked = selectedActor();
  document.dispatchEvent(new CustomEvent("wayfarer:field-journal", {
    detail: {roomHeroes: mine, current: mine.includes(picked) ? picked.id : mine[0]?.id},
  }));
}

/** The world map for the party you are playing: what it has walked, and where its heroes are. */
function openWorldSheet() {
  const party = adventureViewerParty() ?? actorPartyId(selectedActor() ?? battle.actors.find(actor => actor.side === 'party' && canControl(actor)));
  const heroes = battle.actors.filter(actor => actor.side === 'party' && actor.hubId === undefined && !actor.dead && actorPartyId(actor) === party);
  openWorldMap(worldMapView({places: valeState(battle).places, heroes, map,
    cleared: PLACE_IDS.filter(place => clearsOf(battle, party, place) > 0)}));
}
function openValeJournal() {
  const state = valeState(battle), picked = selectedActor();
  const actor = inVale(picked) ? picked : battle.actors.find(entry => inVale(entry) && canControl(entry));
  const bag = actor && bagOf(battle, actor);
  const known = (list, have, name, unknown) => list.map(entry => have(entry) ? name(entry) : {name: unknown, known: false});
  openJournal({
    title: 'Glasswater field journal',
    intro: state.quiet ? 'The trails are peaceful: nothing comes looking for you.' : 'Away from the fires, the trails can bring trouble.',
    sections: [
      {title: 'Places (' + state.places.length + ' of ' + PLACE_COUNT + ')', items:
        known(ALL_PLACES, room => state.places.includes(room.name), room => ({name: room.name}), 'Not yet found')},
      {title: 'Animals', items: known(ANIMALS, animal => state.animals.includes(animal.id), animal => ({name: animal.name}), 'Not yet seen')},
      {title: 'Biggest catch', items: known(Object.entries(FISH).filter(([, fish]) => !fish.junk), ([key]) => state.fish[key],
        ([key, fish]) => ({name: fish.name, detail: state.fish[key] + ' cm'}), 'Not yet caught')},
      ...(bag ? [{title: actor.name + '’s satchel', items: [
        ...Object.entries(FORAGE_NAMES).map(([key, name]) => ({name: name[0].toUpperCase() + name.slice(1), detail: String(bag[key])})),
      ]}, {title: actor.name + '’s creel (' + bag.fish.length + ' of ' + CREEL + ')', items: bag.fish.length ? [
        ...[...bag.fish].sort((a, b) => fishPrice(b.id, b.cm) - fishPrice(a.id, a.cm)).map(one => ({name: fishName(one.id) + ', ' + one.cm + ' cm', detail: unbroken(fishPrice(one.id, one.cm))})),
        {name: 'All of it, to Hob or Mme Roseanne', detail: unbroken(creelWorth(bag.fish))},
      ] : [{name: 'Empty'}]}] : []),
      {title: 'Errands', items: [
        {name: 'Old Perrin wants a trout', detail: state.errands.perrin ? 'done' : ''},
        {name: 'Mother Sorrel wants a moonberry', detail: state.errands.sorrel ? 'done' : ''},
        {name: 'Hob wants the goblins gone', detail: state.errands.hob ? 'done' : ''},
      ]},
      {title: 'Camps and lairs', items: ALL_CAMPS.map(camp => ({name: camp.name, detail: state.camps[camp.id]?.cleared ? 'quiet' : 'held'}))},
    ],
    actions: actor && canControl(actor) ? [
      {label: 'Your Field Journal', press: openRecords},
      {label: state.quiet ? 'Let trouble find us again' : 'Keep the trails peaceful',
        press: () => void valeWrite(() => { valeState(battle).quiet = !valeState(battle).quiet; })},
      {label: 'Walk home to the Driftwood', press: () => void walkHome(actor)},
    ] : [],
  });
}

/** A shut chest within 5 ft: open it from here, without standing on it. */
function chestCard(actor) {
  if (actor.x == null || !actorIsUp(actor) || incapacitated(actor)) return null;
  const chest = visibleMarkers().find(marker => marker.type === 'treasure' && marker.sealed && !marker.drop && !marker.looted &&
    (!fogActive() || displayVision().has(keyAt(marker.x, marker.y))) && withinChestReach(battle, actor, marker, map));
  if (!chest) return null;
  const blocked = delveLootBlock(battle, map, chest);
  const coins = Object.entries(lootContents(chest).currency).map(([unit, n]) => n + ' ' + unit).join(', ');
  const growl = chest.mimic && hasPet(actor, 'hound') ? ' Your hound growls at it.' : '';
  return {seat: actor.id + ':chest:' + chest.id, title: chest.name, text: blocked || chest.rolls + ' rolls' + (coins && ' · ' + coins) + growl,
    actions: blocked ? [] : [{id: 'chest|' + chest.id, label: 'Open chest'}]};
}

/** The way up or down from where the selected character stands: a ladder, a rope or a rock face. */
function climbCard(actor) {
  if (actor.x == null || !actorIsUp(actor) || incapacitated(actor) || canFly(actor)) return null;
  const [found] = climbsAt(battle, actor.x, actor.y);
  if (!found) {
    const gone = (battle.wallData?.climbs ?? []).find(link => link.x === actor.x && link.y === actor.y && climbRaised(battle, link));
    return gone ? {seat: actor.id + ':raised:' + gone.id, title: 'The ' + gone.kind + ' has been pulled up',
      text: 'Somebody above hauled it out of reach. It comes back down next round, or sooner if they are dealt with.', actions: []} : null;
  }
  const {link, to} = found, height = climbHeight(battle, link), cost = climbCost(battle, actor, link);
  const up = groundUnder(battle, {...actor, x: to.x, y: to.y, onDeck: false}) > groundUnder(battle, actor);
  const rock = !climbsFreely(actor, link), short = Boolean(battle.round) && cost > moveLeft(battle, actor), lift = link.kind === 'lift';
  const text = handsFull(actor, link) ? 'Climbing takes both hands. Put the body down first.'
    : height + ' ft' + (battle.round ? ' · ' + cost + ' ft of movement' : '') + (rock ? ' · Athletics DC ' + (link.dc ?? 10) + ', a bad miss is a fall' : '') +
      (short ? '. Not enough movement left this turn.' : '.');
  return {seat: actor.id + ':climb:' + link.id + ':' + actor.x + ':' + actor.y,
    title: {ladder: 'A ladder', rope: 'A rope', rock: 'A rock face you could climb', lift: 'A chain lift'}[link.kind], text,
    actions: [{id: 'climb|' + link.id, label: (lift ? 'Ride ' : 'Climb ') + (up ? 'up' : 'down'), disabled: handsFull(actor, link) || short}]};
}

/** Standing at the edge of a drop: the quick way down, and what it costs. */
function ledgeCard(actor) {
  if (!actorIsUp(actor) || incapacitated(actor)) return null;
  const [to] = ledgeDrops(battle, actor, map);
  if (!to) return null;
  const dice = Math.min(20, Math.floor(to.height / 10)), short = Boolean(battle.round) && moveLeft(battle, actor) < 5;
  return {seat: actor.id + ':ledge:' + to.height, title: 'A ' + to.height + ' ft drop',
    text: 'Jumping down takes ' + dice + 'd6 falling damage and leaves you prone. Jump picks another spot.' + (short ? ' No movement left this turn.' : ''),
    actions: [{id: 'drop|' + to.x + ':' + to.y, label: 'Jump down', disabled: short}]};
}

/** Whether a click on this square lights a cold brazier or kicks over a burning one: standing beside it, with no weapon chosen. */
function kindleClick(x, y) {
  if (!context?.game || !isDelve(map)) return null;
  const cold = coldBrazierAt(battle, map, x, y);
  if (!cold && !burningBrazierAt(battle, map, x, y)) return null;
  const actor = selectedActor();
  if (!actor || !canControl(actor) || (fogActive() && !displayVision().has(keyAt(x, y)))) return null;
  if (category === "weapon" || distanceFt(actor, { x, y }) > 5) return null;
  return { actor, kick: !cold };
}

/** Whether a click on this square breaks what stands there, and with what. */
function smashClick(x, y) {
  if (!context?.game || !isDelve(map) || !breakableAt(battle, map, x, y)) return null;
  const actor = selectedActor();
  if (!actor || !canControl(actor) || (fogActive() && !displayVision().has(keyAt(x, y)))) return null;
  const choice = combatChoice === "" ? null : choices(actor)[Number(combatChoice)];
  if (category === "weapon" && choice?.mode === "weapon") return { actor, weapon: choice.data };
  // Walking up and poking it works too, out of a fight.
  return !battle.round && ["move", "interact"].includes(category) && distanceFt(actor, { x, y }) <= 5 ? { actor, weapon: null } : null;
}

function visibleLootAwards(now) {
  const actor=selectedActor();
  const party=ownsForTravel(actor) && onViewerFloor(actor) ? actorPartyId(actor) : adventureViewerParty();
  return recentLootAwards(battle,party,map.key,now);
}

function lootRollCards() {
  const actor = selectedActor();
  const pending = (battle.lootRolls ?? []).flatMap(roll => {
    const claimants = claimantsOf(roll);
    const party = roll.partyId ?? actorPartyId(claimants[0]);
    if(roll.sceneKey && roll.sceneKey!==map.key)return [];
    if (!battle.actors.some(other => ownsForTravel(other) && actorPartyId(other) === party)) return [];
    const mine = claimants.some(ownsForTravel);
    return [{id: roll.id, name: itemIdentity(roll.item) + (roll.item.quantity > 1 ? " × " + roll.item.quantity : ""), source: roll.source,
      claimants: claimants.map(other => other.name).join(", "), mine, left: Math.max(0, lootRollLeft(roll)), total: LOOT_ROLL_MS,
      canPass:mine&&Boolean(roll.eligible),
      canJoin: !mine && (roll.eligible ? battle.actors.some(entry=>roll.eligible.includes(entry.id)&&ownsForTravel(entry)) : ownsForTravel(actor) && actorIsUp(actor))}];
  });
  return [...pending,...visibleLootAwards(Date.now()).map(event=>event.lootAward)];
}

/** Runs a map prompt exactly as its Nearby button would. */
function pressPlay(play, id) {
  const button = document.createElement('button');
  button.dataset.play = play;
  button.dataset.id = id;
  button.hidden = true;
  root().append(button);
  button.click();
  button.remove();
}

/** Walk to a tavern's door if there is a way there, then go through to the other one. */
async function useDoor(mark) {
  let actor = selectedActor();
  if (!canControl(actor) || !occupies(actor)) { status = "Select your character first."; redraw(); return; }
  const inReach = other => distanceFt(other,mark.square) <= interactReach(other,10);
  const spot = !inReach(actor) && approachSpot(battle,actor,map,inReach);
  if (spot) {
    const floor = map.key, connection = table, id = actor.id;
    resetActionSelection();
    category = "move";
    await interactCell(spot.x,spot.y,regionAt(map,...cellCenter(map,spot)) ?? null);
    actor = selectedActor();
    // A trap or a closed door can cut the walk short.
    if (map.key !== floor || table !== connection || actor?.id !== id || !inReach(actor)) return;
    await new Promise(resolve => setTimeout(resolve, tokenMotion.remaining(id)));
    if (map.key !== floor || table !== connection) return;
  }
  pressPlay('hub-action',mark.action);
}

/** Clicking a marker walks over to whoever (or whatever) it flags and starts there. */
function pickTalkMark(mark) {
  if (mark.door) { void useDoor(mark); return; }
  if (mark.vale) return openValeCard(mark.vale);
  // Somebody with a story to tell may have wares too: ask for both.
  const [aside] = valeMarks();
  if (aside?.actor && aside.actor === mark.actor) valeAsked = aside.vale;
  const talk = mark.actor ? conversationWith(mark.actor) : {
    name: mark.name,
    inReach: actor => distanceFt(actor,mark.square) <= 30 && hubActions(battle,map,actor,{hubSessionId:table?.id,parties:hubPartyIds()}).some(entry => entry.id === mark.action),
    start: () => pressPlay('hub-action',mark.action),
  };
  if (talk) void talkTo(talk);
}

function approachThenAct(actor, inReach, job) {
  if (actor) settleAltitude(battle, actor);
  if (!actor || inReach(actor)) return false;
  if (walksFromSheet()) { status = "You’re too far away. Move closer on your turn, or ask your DM."; return true; }
  const outsideCombat = battle.round && exploringMovement(battle,actor);
  const moved = approachForInteract(battle, actor, map, inReach);
  if (outsideCombat && !exploringMovement(battle,actor)) {
    status = actor.name + " joins initiative.";
    return true;
  }
  if (moved && battle.movement) {
    queuePendingInteract({ ...job, actorId: actor.id });
    status = actor.name + " moves into reach…";
    return true;
  }
  if (!inReach(actor)) throw new Error("Could not get within reach.");
  return false;
}

function applyDoorToggle(doorId, actor, previousState, {quiet=false}={}) {
  const wallData = getWallData(map, battle);
  const target = wallData?.doors?.find((door) => door.id === doorId);
  if (!target || target.state === "window") throw new Error("That door is gone.");
  if (actor && !doorWithinReach(actor,target,interactReach(actor))) throw new Error("Move within reach of the door.");
  if (quiet && (battle.round || target.state!=='closed' || !condition(actor,'Hidden'))) {
    throw new Error('Hide beside a closed, unlocked door to open it quietly.');
  }
  if (target.broken) throw new Error("It hangs in pieces; there is nothing left to close.");
  if (target.warded) throw new Error(map.pixel?.quest?.words?.sealed ?? "The Rime Gate is sealed. It wants rime shards, not force.");
  if (barredAgainst(target,actor)) {
    playHint('barred-door','Barred door','Approach from the other side to unbar it, or select an attack and aim at the door to break it.');
    throw new Error("It is barred from the other side. Attack it with a weapon or a spell to break it down.");
  }
  if (fogActive()) {
    const sight = displayVision();
    if (!doorInVision(target, sight, true)) throw new Error("You can’t see that door.");
  }
  const intendedState = previousState === "open" ? "closed" : "open";
  if (target.state === intendedState) {
    status = `The door is already ${intendedState}.`;
    return;
  }
  if (target.state !== previousState) throw new Error("The door changed while you were approaching it.");
  const authored=target.id.startsWith("adventure:");
  if (authored) requireControl(actor);
  if (!authored && !battle.wallData) battle.wallData = structuredClone(map.wallData ?? wallData);
  const door = authored ? toggleAdventureDoor(battle,map,actor,target.id) : toggleDoor(battle.wallData,target.id);
  if (!door) throw new Error("That door is gone.");
  if (!authored) battle.wallRevision = (battle.wallRevision ?? 0) + 1;
  rememberVision(battle, map);
  saveExplored(battle, map);
  if (door.state === "open") {
    unbarDoor(battle,map,doorId);
    if (!authored) runAdventureHooks('doorOpened',battle,map,{actor,door});
  }
  if(actor) recordAction(battle,actor,{...doorFoley(map,{...target,state:previousState},door.state==='open',quiet),
    action:(quiet?'Quietly open ':door.state==='open'?'Open ':'Close ')+(target.label || 'door')});
  const verb = door.state === "open" ? "opened" : door.state === "locked" ? "locked" : "closed";
  status = battle.round ? `Door ${verb} · free (no action).` : `Door ${verb}.`;
  if (actor && door.state==='open' && !battle.round) {
    if(quiet)status='Door opened quietly.';
    const sighting=doorwayEncounter(battle,map,actor,door,{quiet,
      ignore:holdingParley(battle,map,actorPartyId(actor),table ? onlinePlayerIds(table.players) : null),
      skip:enemy=>ambushHoldingFire(battle,enemy)});
    if(sighting)beginCombat(sighting.actor,sighting.enemy,true);
  }
}

/**
 * What a click at a board point would swing at: the door, window or wall there, with the weapon or spell in hand.
 * Spells that sweep an area are aimed at a square as usual; this is for the ones loosed at a single thing.
 */
function structureClick(gx, gy) {
  if (!context?.game || wallEditor.active || isDriftwood(map) || isYpHub(map) || !["weapon", "spell"].includes(category)) return null;
  const actor = selectedActor();
  if (!actor || !canControl(actor) || !occupies(actor) || !actorIsUp(actor) || incapacitated(actor)) return null;
  const { choice } = combatSelection(actor, visibleTokens());
  if (!choice?.usable || choice.mode !== category) return null;
  const slot = choice.mode === "spell" ? slotRank(root().querySelector("#combat-form #cast-slot")?.value) : 0;
  if (choice.mode === "spell" && !["attack", "auto"].includes(structureSpellMode(battle, actor, choice.data, slot || choice.data.level))) return null;
  const sight = fogActive() ? displayVision() : null;
  const structure = structureAt(battle, map, getWallData(map, battle), gx, gy, { visible: wall => !sight || doorInVision(wall, sight, true) });
  if (!structure) return null;
  const weapon = choice.mode === "weapon" ? choice.data : null;
  const reach = weapon ? (weapon.normalRange ? weapon.longRange || weapon.normalRange : weapon.reach || 5)
    : structureSpellReach(battle, actor, choice.data, slot || choice.data.level);
  return { actor, structure, choice, slot, reach, spell: !weapon };
}

function runStructureStrike(actor, structure, mode, data, slot) {
  if (mode === "weapon") strikeStructure(battle, map, actor, structure, data);
  else {
    const form = root().querySelector("#combat-form"), pool = form?.querySelector("#cast-slot")?.value ?? "";
    castAtStructure(battle, map, actor, structure, data, slot, { map, slotPool: pool.startsWith("pact:") ? "pact" : slot > 0 ? "spellcasting" : undefined });
  }
  rememberVision(battle, map);
  saveExplored(battle, map);
  status = battle.log.at(-1);
}

function performStructureStrike({ actor: picked, structure, choice, slot, reach }) {
  const actorId = picked.id, id = structure.id;
  void interact(() => {
    const actor = battle.actors.find(entry => entry.id === actorId);
    requireControl(actor);
    const current = structureById(battle, map, getWallData(map, battle), id);
    if (!current) throw new Error("That is already down.");
    if (approachThenAct(actor, who => structureDistance(who, current) <= reach + 1e-6,
      { kind: "structure", structureId: id, mode: choice.mode, data: structuredClone(choice.data), slot })) return;
    runStructureStrike(actor, current, choice.mode, choice.data, slot);
  });
}

/** Click / Use door: approach into 5 ft when needed (same pattern as strike), then toggle for free. */
/** Someone is there to walk up to a door: a creature on its turn, or the DM's own character. */
function walksToDoor(actor) {
  if (!actor || !canControl(actor)) return false;
  return battle.round ? currentActor(battle)?.id === actor.id : battle.controllers?.[actor.id] === controller;
}

/** The DM opens and shuts any door from where they sit, bar or lock notwithstanding. */
function dmDoor(doorId) {
  void interact(() => {
    battle.wallData ??= structuredClone(map.wallData ?? getWallData(map, battle));
    const door = toggleDoor(battle.wallData, doorId);
    if (!door) throw new Error("That door is gone.");
    battle.wallRevision = (battle.wallRevision ?? 0) + 1;
    if (door.state === "open") unbarDoor(battle, map, doorId);
    rememberVision(battle, map);
    saveExplored(battle, map);
    status = door.broken ? "That door hangs in pieces." : door.state === "open" ? "Door opened." : "Door closed.";
  });
}

function performDoorToggle(doorId, knownDoor = null, {quiet=false}={}) {
  const wallData = getWallData(map, battle);
  const target = knownDoor || wallData?.doors?.find((door) => door.id === doorId);
  if (!target) {
    status = "That door is gone.";
    redraw();
    return;
  }
  if (!quiet && amDm() && !target.id.startsWith("adventure:") && (tableOn(battle) || !walksToDoor(selectedActor()))) return dmDoor(doorId);
  const actorId = selectedActor()?.id;
  const previousState = target.state;
  void interact(() => {
    const actor = battle.actors.find((entry) => entry.id === actorId);
    const door = getWallData(map,battle)?.doors?.find((entry) => entry.id === doorId);
    if (!door || door.state === "window") throw new Error("That door is gone.");
    if (context?.game || actor) {
      requireControl(actor);
      if (!actorIsUp(actor) || incapacitated(actor) || !occupies(actor)) {
        throw new Error("Choose a conscious character on the board.");
      }
      const inReach = (who) => doorWithinReach(who,door,interactReach(who));
      if (!quiet && approachThenAct(actor, inReach, { kind: "door", doorId, previousState })) return;
    }
    applyDoorToggle(doorId, actor, previousState,{quiet});
  }, { cosmetic: !context?.game });
}

function resolveFeatureInteraction(actor,feature,kind) {
  return resolveInspiredAction(actor,(state,random)=>{
    const who=state.actors.find(entry=>entry.id===actor.id);
    const found=sceneFeatures(state,map).find(entry=>entry.id===feature.id);
    return (kind==="investigate" ? investigateFeature : useFeature)(state,who,found,map,random);
  });
}

function resumePendingInteract() {
  if (!pendingInteract || battle.movement || battle.classReaction) return false;
  const job = pendingInteract;
  pendingInteract = null;
  if (map.key !== job.mapKey || battle.round !== job.round) return false;
  const actor = battle.actors.find((entry) => entry.id === job.actorId);
  if (!actor || !actorIsUp(actor) || !canControl(actor) || !occupies(actor)) {
    status = "The interaction could not continue after moving.";
    return false;
  }
  try {
    if (job.kind === "door") {
      applyDoorToggle(job.doorId, actor, job.previousState);
      return true;
    }
    if (job.kind === "structure") {
      const current = structureById(battle, map, getWallData(map, battle), job.structureId);
      if (!current) throw new Error("That is already down.");
      runStructureStrike(actor, current, job.mode, job.data, job.slot);
      return true;
    }
    if (job.kind === "investigate" || job.kind === "use-feature") {
      const feature = sceneFeatures().find((entry) => entry.id === job.featureId);
      if (!feature) throw new Error("That is no longer here.");
      if (!featureReachCheck(feature, job.kind)(actor)) throw new Error("Still out of reach.");
      if (!resolveFeatureInteraction(actor,feature,job.kind)) return false;
      status = battle.log.at(-1) ?? status;
      return true;
    }
    if (job.kind === "world-look") {
      lookAtTreasure(job.targetId);
      return true;
    }
    if (job.kind === "loot-join") {
      joinLootRoll(battle, actor, job.rollId, map);
      status = battle.log.at(-1) ?? status;
      return true;
    }
    if (["world-open", "world-loot", "world-loot-item", "world-carry", "world-drag", "world-help"].includes(job.kind)) {
      objectTarget = { type: job.targetType || "treasure", id: job.targetId };
      const source = worldObject();
      if (!source) throw new Error("That is no longer here.");
      if (!worldReach(actor, source) && source.carriedBy !== actor.id && source.draggedBy !== actor.id) {
        throw new Error("Still out of reach.");
      }
      if (job.kind === "world-open") openChest(battle, actor, source, map);
      if (job.kind === "world-loot" || job.kind === "world-loot-item") takeLoot(battle, actor, source, map, job.index ?? null);
      if (job.kind === "world-carry") carryBody(battle, actor, source, map);
      if (job.kind === "world-drag") dragBody(battle, actor, source, map);
      if (job.kind === "world-help") helpUp(battle, actor, source, map);
      status = battle.log.at(-1) ?? status;
      return true;
    }
    return false;
  } catch (failure) {
    status = failure instanceof Error ? failure.message : "The interaction could not continue after moving.";
    return false;
  }
}

/** Move into range when needed, then strike — or queue the strike if opportunity attacks pause movement. */
function performWeaponStrike(actor, target, weapon, options) {
  if (!target) throw new Error("Choose a target.");
  if (battle.round) {
    const moved = approachForStrike(battle, actor, target, weapon, map);
    if (moved && battle.movement) {
      queuePendingStrike(actor, target, weapon, options);
      status = actor.name + " moves into range…";
      return;
    }
  }
  resolveInspiredStrike(actor,target,weapon,options);
}

function resolveInspiredStrike(actor,target,weapon,options) {
  const recipe=playerRollRecipe("strike",actor,target,weapon,options);
  return resolveInspiredAction(actor,(state,random)=>executePlayerRoll(state,map,recipe,random),
    () => {status = battle.log.at(-1) ?? status;},{recipe});
}

function resolveGuessedStrike(actor,weapon,options) {
  const recipe=playerRollRecipe("strike",actor,null,weapon,options);
  return resolveInspiredAction(actor,(state,random)=>executePlayerRoll(state,map,recipe,random),()=>{
    status = battle.log.at(-1) ?? status;
    if (battle.round) return;
    const event = battle.actionEvents?.at(-1);
    const foe = battle.actors.find(enemy => isCombatFoe(actor,enemy) && actorIsUp(enemy) &&
      event?.impacts?.some(impact => impact.actor === enemy.id));
    if (foe) beginCombat(actor,foe,false);
  },{recipe});
}

function resumePendingStrike() {
  if (!pendingStrike || battle.movement || battle.classReaction) return false;
  const job = pendingStrike;
  pendingStrike = null;
  if (map.key !== job.mapKey || battle.round !== job.round) return false;
  const actor = battle.actors.find((entry) => entry.id === job.actorId);
  const target = battle.actors.find((entry) => entry.id === job.targetId);
  if (!actor || !target || !actorIsUp(actor) || !canControl(actor) || !occupies(actor) || !occupies(target)) {
    status = "The attack could not continue after moving.";
    return false;
  }
  try {
    return resolveInspiredStrike(actor,target,job.weapon,{...job.options,map});
  } catch (failure) {
    status = failure instanceof Error ? failure.message : "The attack could not continue after moving.";
    return false;
  }
}

/** The weapons a feature's strike may be made with. */
function strikeChoices(actor, action) {
  return classWeapons(actor, battle).filter((weapon) => action?.weapons ? action.weapons === "any" || !weapon.normalRange
    : weapon.unarmed || action?.monkWeapon && weapon.monkWeapon);
}

function executeClassSelection(form, targetOverride, square) {
  const value = id => form?.querySelector("#" + id)?.value;

  const actor = selectedActor();
  requireControl(actor);
  const id = value("feature-select");
  const action = classActions(actor, battle).find((entry) => entry.id === id);
  const target = targetOverride ?? battle.actors.find((entry) => entry.id === value("feature-target"));
  if (action?.attack) {
    const weapon = strikeChoices(actor, action)[Number(value("feature-unarmed"))];
    if (!weapon) throw new Error(action.weapons ? "Choose a weapon." : "Choose an unarmed strike.");
    performWeaponStrike(actor, target, weapon, {
      map,
      bonusStrike: true,
      openHand:value("feature-open-hand")||undefined,
      kiFueled: action.id === "ki-fueled",
      classStrike: action.weapons ? action.id : undefined,
      stun: Boolean(actor.stunArmed && actor.resources?.ki?.current > 0 && !weapon.normalRange),
    });
  } else {
    const ids = [...form.querySelectorAll('[name="burst-target"]:checked')].map((input) => input.value);
    const recipe=playerRollRecipe("class",actor,target,id,{map,square,stormRounds:value("storm-rounds"),stormWeapon:value("storm-weapon"),targets:battle.actors.filter(entry=>ids.includes(entry.id)),
      ...readAbilityOptions(action,field=>value(field))});
    if (!resolveInspiredAction(actor,(state,random)=>executePlayerRoll(state,map,recipe,random),undefined,{recipe})) return;
    if (action?.roll || action?.id==='claim-bolstered-slot' || ["wild-shape","homunculus-gem","homunculus-order","lorehold-spirit","lorehold-order"].includes(action?.fields)) {
      resetActionSelection();
      category = "move";
    }
  }
  status = battle.log.at(-1);
}

let pendingInspirationAction;

function resolveInspiredAction(actor,execute,after = () => {},{damageChoice=false,recipe}={}) {
  if (pacedRolls() && !damageChoice) {
    after(execute(battle,Math.random));
    return true;
  }
  if (recipe && table && hasRemoteInspiration(battle,actor)) {
    const committed = startPlayerInspiration(battle,map,recipe);
    if (committed) after();
    return committed;
  }
  if (!canControl(actor) || !damageChoice && (!actor.inspiration || actor.inspirationArmed)) {
    after(execute(battle,Math.random));
    return true;
  }
  if (pendingInspirationAction) throw Error("Finish the pending Bardic Inspiration choice.");
  const replay = createInspirationReplay(actor.id,execute);
  const first = replay.inspect(battle);
  if (!first.offer) {
    after(replay.commit(battle,{validated:true}));
    return true;
  }
  const room = table, mapKey = map?.key, combat = battle.combatId, round = battle.round;
  const stillHere = () => context?.game && table === room && map?.key === mapKey && battle.combatId === combat && battle.round === round;
  const finish = async () => {
    try {
      let offer = first.offer;
      while (offer && stillHere()) {
        replay.answer(offer.kind === "empowered" ? await askToEmpowerDamage(offer) : await askToSpendInspiration(offer.kept,offer.faces,"roll"));
        while (room?.writing && stillHere()) await new Promise(resolve=>setTimeout(resolve,50));
        if (!stillHere()) return;
        offer = replay.inspect(battle).offer;
      }
      if (!stillHere()) return;
      await interact(() => {
        const current = battle.actors.find(entry=>entry.id===actor.id);
        requireControl(current);
        const result=replay.commit(battle);
        status = battle.log.at(-1) ?? status;
        after(result);
      });
    } catch (error) {
      status = error.message;
      redraw();
    } finally {
      pendingInspirationAction = null;
    }
  };
  pendingInspirationAction = finish();
  return false;
}

function askToEmpowerDamage({dice,maximum}) {
  const dialog=document.createElement("dialog");
  dialog.setAttribute("aria-labelledby","empowered-damage-title");
  dialog.innerHTML=`<div class="dialog-content"><h2 id="empowered-damage-title">Empowered Spell</h2>
    <p>Choose up to ${maximum} damage dice to reroll for 1 sorcery point.</p>
    <form method="dialog"><fieldset><legend>Damage dice</legend>${dice.map(({faces,value},index)=>
      `<label><input type="checkbox" value="${index}"> d${faces} · ${value}</label>`).join(" ")}</fieldset>
      <div class="dialog-footer"><button class="button outline" value="keep" autofocus>Keep damage</button>
      <button class="button primary" value="reroll" disabled>Reroll selected</button></div>
    </form></div>`;
  const selections=()=>[...dialog.querySelectorAll("input:checked")];
  dialog.addEventListener("change",()=>{
    const chosen=selections();
    dialog.querySelector('button[value="reroll"]').disabled=chosen.length===0 || chosen.length>maximum;
  });
  document.body.append(dialog);
  return new Promise(resolve=>{
    dialog.addEventListener("close",()=>{
      resolve(dialog.returnValue==="reroll" ? selections().map(input=>Number(input.value)) : []);
      dialog.remove();
    },{once:true});
    dialog.showModal();
  });
}

function askToSpendInspiration(kept,faces,kind = "check") {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby","check-inspiration-title");
  dialog.innerHTML = `<header class="dialog-header"><div></div><h2 id="check-inspiration-title">Bardic Inspiration</h2></header>
    <form method="dialog" class="dialog-content">
      <p>You rolled a ${kept} on the d20. Add your d${faces} before resolving this ${kind}?</p>
      <div class="dialog-footer">
        <button class="button outline" value="keep" autofocus>Keep roll</button>
        <button class="button primary" value="spend">Add d${faces}</button>
      </div>
    </form>`;
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "spend");
      dialog.remove();
    }, {once:true});
    dialog.showModal();
  });
}

async function submitClassSkillCheck(skill) {
  const actor = selectedActor();
  if (!actor) return;
  const originalTable = table;
  const originalMap = map?.key;
  const inspiration = actor.inspiration;
  const values = Array.from({length:3},() => Math.random());
  const dice = () => {let index = 0;return () => values[index++];};
  let spend, preliminary;
  if (canControl(actor) && !table?.writing && inspiration && !actor.inspirationArmed) {
    try {
      preliminary = rollClassSkillCheck(actor,skill,dice(),battle);
    } catch (error) {
      return interact(() => {throw error;});
    }
    spend = await askToSpendInspiration(preliminary.kept,inspiration.faces);
  }
  if (table !== originalTable || !context || map?.key !== originalMap || selectedActor()?.id !== actor.id) return;
  return interact(() => {
    const current = selectedActor();
    requireControl(current);
    if (preliminary) {
      const latest = rollClassSkillCheck(current,skill,dice(),battle);
      if (latest.breakdown !== preliminary.breakdown) throw new Error("The character’s check changed. Roll it again.");
      if (spend && JSON.stringify(current.inspiration) !== JSON.stringify(inspiration)) throw new Error("That Bardic Inspiration die is no longer available.");
    }
    classSkillCheck(battle,current,skill,map,dice(),spend);
    status = battle.log.at(-1);
  });
}

document.addEventListener("submit", (event) => {
  if (!root()?.contains(event.target)) return;
  event.preventDefault();
  const value = (id) => event.target.querySelector("#" + id)?.value;
  if (event.target.id === 'create-room-form') { createAdventureRoom(); return; }
  if (event.target.id === "enter-hub-form") { void enterHubSession(event.submitter?.value || TAVERN_ENTRANCES[0].id); return; }
  if (event.target.id === "session-join-form") {
    const input=value("session-invite"),id=sessionCode(input),sheetActor=sheetInviteActor(input);
    if (id) location.hash = sessionHash(id)+(sheetActor ? "/sheet/"+encodeURIComponent(sheetActor) : "");
    else root().querySelector("#session-join-error").textContent = "Enter a valid Wayfarer invite link or session code.";
    return;
  }
  if (event.target.id === "character-recovery-form") {
    const former = value("recovery-fallen"), record = context.characters.find(entry => entry.id === value("recovery-character"));
    if (!record) return;
    const connection = table;
    const retry = () => Boolean(connection === table && fallenSeats(battle,controller,Boolean(table)).some(actor=>actor.id===former)
      && !battle.actors.some(actor=>actor.id==="party:"+record.id));
    void interact(async () => {
      const replacement = partyActor(record);
      if (!retry()) throw new Error("This seat is no longer available.");
      if (connection && replacement.tokenImage) await uploadSessionToken(connection.id,replacement.tokenImage);
      if (!retry()) throw new Error("This seat is no longer available.");
      replaceFallenCharacter(battle,map,former,replacement,{controller,shared:Boolean(connection)});
      (battle.sheets ??= {})[replacement.id] = sharedSheet(record);
      selectedId = replacement.id;
      resetActionSelection(); tool = category = "move";
      status = replacement.name + " has rejoined the party.";
      defeatedDismissed = false;
      try { sessionStorage.removeItem("wayfarer-replacement-return"); } catch {}
    },{retryMove:retry});
    return;
  }
  if (event.target.id === "session-username-form") {
    if (table?.needsUsername) connectTable(table, value("session-username"));
    return;
  }
  if (event.target.id === "class-skill-form") {
    void submitClassSkillCheck(value("class-skill"));
    return;
  }
  const formCommand = event.target.id === "combat-form" ? commandForCombatForm(event.target) : undefined;
  interact(async () => {
    switch (event.target.id) {
      case "silvery-barbs-beneficiary": {
        const actor=selectedActor(); requireControl(actor);
        const armed=actor.reactions?.find(entry=>entry.reference===silveryBarbsRef);
        const ally=battle.actors.find(entry=>entry.id===value("barbs-ally") && sameParty(actor,entry));
        if (!armed || !ally) throw Error('Arm Silvery Barbs and choose a party member.');
        armReaction(actor,silveryBarbsRef,{slot:armed.slot,beneficiaryId:ally.id});
        status="Silvery Barbs will grant advantage to "+ally.name+" when in range.";
        break;
      }
      case "deflect-form": {
        const actor = selectedActor(); requireControl(actor);
        resolveDeflection(battle, actor, battle.actors.find(target => target.id === value("deflect-target")), { map, fits: event.target.elements.namedItem("deflect-fits").checked });
        break;
      }
      case "fall-form": {
        const actor = battle.actors.find(actor => actor.id === value("fall-target")); requireControl(actor);
        fallingDamage(battle, actor, Number(value("fall-height")), { slowFall: event.target.elements.namedItem("slow-fall").checked });
        status = battle.log.at(-1); break;
      }
      case "class-action-form": executeClassSelection(event.target); break;
      case "dominate-form": {
        const actor = selectedActor();
        requireControl(actor);
        const entry = hotbarEntries(actor).find((item) => item.id === hotbarSelection);
        const thrall = battle.actors.find((creature) => creature.id === entry?.thrallId);
        const order = value("dominate-order");
        const targetId = value("dominate-target") || null;
        const intent = event.submitter?.value || event.target.querySelector('[name="dominate-intent"]')?.value || "command";
        if (intent === "control") seizeDominateControl(battle, actor, thrall, order, targetId);
        else issueDominateCommand(battle, actor, thrall, order, targetId);
        status = battle.log.at(-1) ?? "";
        resetActionSelection();
        category = "move";
        break;
      }
      case "session-party-form":
      case "game-party-form": {
        const character = context.characters.find(({ id }) => id === value("session-character"));
        if (!character || battle.actors.some(({ id }) => id === "party:" + character.id)) return;
        const connection = table;
        const actor = partyActor(character);
        const chosenParty = value("session-party") || DEFAULT_PARTY_ID;
        const spawnId = value("session-spawn") || selectedSpawnId || "";
        if (connection && actor.tokenImage) await uploadSessionToken(connection.id, actor.tokenImage);
        if (connection !== table) return;
        if (!hubPartyIsOpen(chosenParty)) throw new Error("That party has already departed.");
        add(actor, room ?? startingRegion(map), chosenParty, spawnId || null);
        selectedSpawnId = spawnId || selectedSpawnId;
        (battle.sheets ??= {})[actor.id] = sharedSheet(character);
        const spawn = resolveSpawn(battle, spawnId);
        status = actor.name + " joined " + (battle.parties.find(party => party.id === actorPartyId(actor))?.name || "the party")
          + (spawn ? " at " + spawn.name : "")
          + "." + (battle.round ? " Initiative: " + actor.initiativeRoll + "." : "");
        break;
      }
      case "art-fit-form": {
        const fit = readArtworkFit();
        if (!fit) throw new Error("Enter a positive image scale and finite shifts.");
        if (artworkFitIsDefault(fit)) delete battle.artworkFit;
        else battle.artworkFit = fit;
        artFitDraft = null;
        if (art && !battle.gridManual) alignImage(art);
        status = "Image placement saved. Rooms and monsters stayed put.";
        break;
      }
      case "grid-align-form": {
        const alignment = readAlignment();
        if (!alignment || !setAlignment(alignment)) throw new Error("Enter valid spacing and keep saved pieces inside the grid.");
        battle.gridManual = alignment;
        gridDraft = null;
        status = "Grid alignment saved.";
        break;
      }
      case "dice-form": {
        diceFormula = value("dice-expression");
        withActionEvent(battle, selectedActor(), { action: "Dice roll", kind: "check" }, () => {
          const roll = rollDice(diceFormula);
          diceResult = roll.breakdown + " = " + roll.total;
          log(battle, "Dice roll — " + diceResult + ".");
        });
        break;
      }
      case "creature-form": {
        const name = value("creature-name").trim();
        const source = value("creature-source").trim();
        if (!await monsterRecord(name, source)) throw new Error("Creature not found. Check its name and source code.");
        const actor = await creatureActor({ name, source });
        actor.side = value("creature-side");
        add(actor);
        break;
      }
      case "token-settings": {
        const actor = selectedActor();
        if (!actor || battle.round) return;
        actor.swings = Number(value("actor-swings"));
        actor.hp = Number(value("actor-hp"));
        const disposition = value("actor-side");
        if (disposition === "hostile" || disposition === "neutral") actor.side = disposition;
        if (actor.spells.length) {
          for (const [field, id] of [["spellDC", "actor-spell-dc"], ["spellAttack", "actor-spell-attack"], ["spellAbility", "actor-spell-ability"]]) {
            const number = value(id);
            actor[field] = number === "" ? null : Number(number);
          }
        }
        if (!actor.hp) {
          actor.prone = actor.resolveDeath;
          actor.dead = !actor.resolveDeath;
        } else {
          actor.dead = false;
          actor.stable = false;
          actor.successes = actor.failures = 0;
        }
        for (const [level, pool] of Object.entries(actor.slots)) {
          const current = value("slot-" + level);
          pool.current = current === "" ? null : Number(current);
        }
        status = "Token updated.";
        break;
      }
      case "reaction-form":
        requireControl(opportunity(battle)?.foe);
        resolveOpportunity(battle, Number(value("reaction-attack")), undefined, map);
        presentLedgeResult(takeLedgeResult(battle));
        break;
      case "manual-hp-form": {
        if (battle.movement) throw new Error("Resolve the opportunity attack first.");
        const target = battle.actors.find(({ id }) => id === value("manual-target"));
        if (!target || target.dead) throw new Error("Choose a living token.");
        const amount = Number(value("manual-amount"));
        if (value("manual-effect") === "heal") log(battle, target.name + " regains " + heal(target, amount) + " HP by manual ruling.");
        else {
          const type = value("manual-type");
          withActionEvent(battle,target,{action:"Manual damage",kind:"damage"},()=>{
            const result=applyDamage(battle,target,amount,type);
            log(battle,target.name+" takes "+result.damage+" "+type+" damage by manual ruling.");
          });
        }
        break;
      }
      case "combat-form": executeCombatSelection(event.target); break;
    }
  }, { command: formCommand });
});

document.addEventListener('click', event => {
  // Only handle the in-room wall toolbar — Map Studio has its own editor and must not be stolen.
  const button = event.target.closest?.('[data-wall-editor]');
  if (!button || !wallEditor.active || !root()?.contains(button)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  void wallEditor.action(button.dataset.wallEditor, button.closest('.wall-editor-bar'));
}, true);
document.addEventListener('change', event => {
  const field = event.target?.closest?.('[data-wall-drop]');
  if (!field || !wallEditor.active || !root()?.contains(field)) return;
  event.stopImmediatePropagation();
  const key = field.dataset.wallDrop;
  if (key === 'onJump' && !field.value) return;
  if (key === 'fallFt' && !Number.isFinite(Number(field.value))) return;
  const patch = key === 'fallFt' ? { fallFt: Number(field.value) }
    : key === 'landAltitudeFt' ? { landAltitudeFt: field.value === '' ? '' : Number(field.value) }
    : { onJump: field.value };
  void wallEditor.patchSelectedDrop(patch).then(() => paintBoard());
}, true);
document.addEventListener('submit', event => {
  const form = event.target;
  if (form.id !== 'fog-settings' && !form.matches?.('[data-vision-actor]')) return; event.preventDefault(); event.stopImmediatePropagation(); const values = new FormData(form);
  if (form.id === 'fog-settings') void interact(() => { battle.fogSettings = { sharedVision: values.has('sharedVision'), remember: values.has('remember'), blockMovement: values.has('blockMovement'), opacity: Number(values.get('opacity')) / 100, exploredOpacity: Number(values.get('exploredOpacity')) / 100, softness: Number(values.get('softness')) }; rememberVision(battle, map); saveExplored(battle, map); }, { cosmetic: true });
  else { const id = form.dataset.visionActor; void interact(() => { const actor = battle.actors.find(a => a.id === id); if (actor) { actor.vision = { enabled: values.has('enabled'), range: Number(values.get('range')), angle: Number(values.get('angle')), facing: Number(values.get('facing')) }; rememberVision(battle, map); saveExplored(battle, map); } }, { cosmetic: true }); }
}, true);

document.addEventListener('wayfarer:activity-placement', event => { if (event.detail === 'chat') setEventLogMode('compact'); setActivityPlacement(event.detail); });
document.addEventListener('wayfarer:chat-visibility', event => root()?.querySelector('[data-play=game-chat]')?.setAttribute('aria-pressed', String(event.detail)));


export function syncLocalCharacterToken(characterId, image) {
  const id = characterId.startsWith('party:') ? characterId : 'party:' + characterId;
  for(const actor of previewState?.battle?.actors ?? [])if(actor.id===id&&actor.side==='party'){if(image)actor.tokenImage=image;else delete actor.tokenImage;}
  try{if(previewState)localStorage.setItem(previewKey,JSON.stringify(previewState));}catch{}
  document.dispatchEvent(new Event('wayfarer:character-token'));
}


function closeDistantInteraction() {
  if (category !== 'interact' || !objectTarget || bodyPlacement) { interactionPosition = null; return; }
  const actor = selectedActor(), source = worldObject();
  const position = actor && `${actor.id}:${actor.x}:${actor.y}`;
  if (interactionPosition === null) { interactionPosition = position; return; }
  if (position === interactionPosition && source) return;
  interactionPosition = position;
  if (actor && source && (source.carriedBy === actor.id || source.draggedBy === actor.id || worldReach(actor, source))) return;
  objectTarget = null; bodyPlacement = ''; resetActionSelection(); category = 'move'; tool = 'move';
}
/** A chest or pile of treasure can be reached from any square beside it. */
function worldReach(who, source) { return source?.type === 'treasure' ? withinChestReach(battle, who, source, map) : withinReach(battle, who, source, map); }
function worldObject() { return objectTarget?.type === 'body' ? battle.actors.find(body => body.id === objectTarget.id) : battle.markers?.find(marker => marker.id === objectTarget?.id); }
function nearbyInteractableDoors(actor) {
  if (!actor || actor.x == null) return [];
  const wallData = getWallData(map, battle);
  if (!wallData?.doors?.length) return [];
  const revealSecret = hostRole();
  const fog = fogActive();
  const sight = fog ? displayVision() : null;
  return wallData.doors.filter((door) => {
    if (door.state === "window") return false;
    if (door.state === "secret" && fog && !revealSecret) return false;
    if (fog && sight && !doorInVision(door, sight, true)) return false;
    return doorWithinReach(actor, door, interactReach(actor));
  });
}

function featureExplorationPanel(actor, mode) {
  const region = regionAt(map, ...cellCenter(map, actor));
  const regionId = region ? areaKey(region) : null;
  const candidates = sceneFeatures().filter((feature) => {
    if (feature.adventureKind) {
      if (feature.regionId ? feature.regionId !== regionId : !featureReachCheck(feature,mode)(actor)) return false;
    } else if (regionId && feature.regionId !== regionId && feature.origin !== regionId) return false;
    // Hidden features stay off the card list until Search / passive Perception notices them.
    if (mode === 'investigate') return feature.state === 'hinted' || feature.state === 'revealed';
    return feature.state === 'revealed' || feature.state === 'triggered';
  });
  const doors = mode === 'use-feature' ? nearbyInteractableDoors(actor) : [];
  const selected = candidates.find((feature) => feature.id === featureTargetId) ?? candidates[0];
  if (selected && selected.id !== featureTargetId) featureTargetId = selected.id;
  const card = featureCardModel(selected);
  const doorButtons = doors.map((door) => {
    const verb = door.state === "open" ? "Close" : door.state === "locked" && door.bar ? "Unbar" : "Open";
    const free = battle.round ? " · free" : "";
    const id=escape(door.id);
    const controls=(!battle.round && canListenAtDoor(door)) ? `<button type="button" class="game-button" data-play="door-listen" data-id="${id}">Listen</button>
      ${door.state==='closed' && !barredAgainst(door,actor)?`<button type="button" class="game-button" data-play="door-open-quietly" data-id="${id}"${condition(actor,'Hidden')?'':' disabled title="Hide before opening quietly"'}>Open quietly</button>`:''}`:'';
    const barred = barredAgainst(door, actor) ? '<p class="play-hint">Barred from the other side. Choose a weapon or an attack spell, then click the door to break it down.</p>' : '';
    return `<div class="play-action-row"><button type="button" class="game-button" data-play="door-toggle" data-id="${id}">${escape(door.label || 'Door')} · ${door.broken ? 'Smashed' : verb}${free}</button>${controls}</div>${barred}`;
  }).join("");
  if (!candidates.length && !doors.length) {
    return `<p>${mode === 'investigate'
      ? 'Nothing here looks worth a closer look. Try Search first.'
      : 'No revealed mechanisms, objects, or nearby doors to use.'}</p>`;
  }
  const stateLabel = (state) => state === 'hinted' ? 'noticed' : state === 'revealed' ? 'known' : state === 'triggered' ? 'used' : state;
  const list = `<div class="world-objects">${candidates.map((feature) =>
    `<button type="button" class="game-button" data-play="feature-select" data-id="${escape(feature.id)}" aria-pressed="${feature.id === featureTargetId}">${escape(feature.name)} · ${escape(stateLabel(feature.state))}</button>`
  ).join('')}${doorButtons}</div>${!battle.round && doors.some(door=>door.state==='closed') && !condition(actor,'Hidden')?'<p class="play-hint">Hide before opening quietly. Companions in view can still be spotted.</p>':''}`;
  if (!card) {
    return list + (doors.length && battle.round
      ? '<p class="play-hint">Opening or closing a door does not cost an action.</p>'
      : '');
  }
  const check = card.check ? `DC ${card.check.dc} ${card.check.skill}` : '';
  return `${list}<div class="feature-card"><div class="world-object-heading"><strong>${escape(card.name)}</strong><small>${escape(card.kind)}${check ? ' · ' + escape(check) : ''}${card.requiresItem ? ' · needs ' + escape(card.requiresItem) : ''}</small></div>
    <p>${escape(card.text)}</p>
    <div class="item-action-choices">${mode === 'investigate' && card.canInvestigate ? actionButton('Investigate', 'feature-investigate', { primary: true }) : ''}${mode === 'use-feature' && card.canUse ? actionButton(card.kind === 'trap' && card.state === 'revealed' ? 'Disarm' : 'Use', 'feature-use', { primary: true }) : ''}</div></div>
    ${doors.length && battle.round ? '<p class="play-hint">Opening or closing a door does not cost an action.</p>' : ''}`;
}
function selectUnderfootObject(actor) {
  if (!actor || !occupies(actor)) return null;
  const body = battle.actors.find((entry) =>
    (entry.dead || entry.hp === 0) && !entry.carriedBy && !entry.draggedBy && entry.x != null &&
    entry.id !== actor.id && containsCell(entry, actor.x, actor.y));
  if (body) return { type: 'body', id: body.id };
  const treasure = visibleMarkers().find((marker) =>
    marker.type === 'treasure' && !marker.looted && marker.x === actor.x && marker.y === actor.y);
  return treasure ? { type: 'treasure', id: treasure.id } : null;
}

function worldInteractionPanel(actor) {
  const source = worldObject();
  const carrying = actor.carrying && battle.actors.find(body => body.id === actor.carrying);
  const dragging = actor.dragging && battle.actors.find(body => body.id === actor.dragging);
  const attached = (body) => (!body.carriedBy || body.carriedBy === actor.id) && (!body.draggedBy || body.draggedBy === actor.id);
  const bodies = battle.actors.filter(body => (body.dead || body.hp === 0) && body.x != null && attached(body) && distanceFt(actor, body) <= 15 && (!fogActive() || displayVision().has(keyAt(body.x, body.y))));
  const treasures = visibleMarkers().filter(marker => marker.type === 'treasure' && !marker.looted && distanceFt(actor, marker) <= 15);
  if (bodyPlacement) return `<p>Choose an open square on the map to ${bodyPlacement === 'throw' ? 'throw the body (20 ft, action, 1d4 impact damage)' : 'place the body (5 ft, free)'}. Throwing an unconscious creature can kill them.</p>`;
  const attachedButtons = (carrying ? `<button type="button" class="game-button" data-play="world-select" data-type="body" data-id="${escape(carrying.id)}">Carrying ${escape(carrying.name)}</button>` : '') +
    (dragging ? `<button type="button" class="game-button" data-play="world-select" data-type="body" data-id="${escape(dragging.id)}">Dragging ${escape(dragging.name)}</button>` : '');
  const trade = tradeFor(battle, actor.id);
  if (trade) return tradePanel(actor, trade);
  const traders = battle.round ? [] : battle.actors.filter(other => other.side === 'party' && other.id !== actor.id && !other.kennelAlly && actorIsUp(other) &&
    other.x != null && distanceFt(actor, other) <= TRADE_REACH_FT && !tradeFor(battle, other.id));
  const tradeButtons = traders.length ? `<div class="trade-start"><p>Trade items or gold:</p>${traders.map(other => actionButton('Trade with ' + other.name, 'trade-start', { id: other.id })).join('')}</div>` : '';
  const nearby=[...bodies,...treasures];
  const nearbyChoices=()=>nearby.map(object=>`<button type="button" class="game-button" data-play="world-select" data-type="${object.side ? 'body' : 'treasure'}" data-id="${escape(object.id)}" aria-pressed="${object.id===source?.id}">${escape(object.name)}${object.dead ? ' · Dead' : object.hp === 0 ? ' · Unconscious' : ''}${actor && occupies(actor) && object.x != null && containsCell(object, actor.x, actor.y) ? ' · Underfoot' : ''}</button>`).join('');
  if (!source) {
    const doors = nearbyInteractableDoors(actor).filter(door=>!door.broken);
    const doorButtons = doors.map(door=>actionButton(`${door.state==='open'?'Close':'Use'} ${door.label ?? 'door'}${barredAgainst(door,actor) ? ' · Barred' : ''}`,'door-toggle',{id:door.id})).join('');
    const talk = delveTalkTargets(battle,map,actor).length
      ? actionButton('Talk to a foe','hotbar-select',{id:'common:maneuver:talk'}) : '';
    const choices = nearbyChoices()+attachedButtons+doorButtons+talk;
    return `<p>Choose a nearby interaction or select an object on the map.</p><div class="world-objects">${choices || '<p>Nothing to interact with nearby.</p>'}</div>${tradeButtons}`;
  }
  const contents = lootContents(source), lootable = contents.items.length || Object.keys(contents.currency).length;
  const blocked = delveLootBlock(battle,map,source);
  if (blocked) return `<div class="world-object-heading"><strong>${escape(source.name)}</strong></div><p>${escape(blocked)}</p>`;
  // A shut chest shows its chances, not what is inside.
  if (source.sealed) return `<div class="world-object-heading"><strong>${escape(source.name)}</strong><small>${source.rolls} rolls · ${escape(Object.entries(contents.currency).map(([unit, n]) => n+' '+unit).join(', '))}</small></div>
    <dl class="chest-odds" aria-label="Chance on each roll">${chestChances(source).map(row => `<div data-rarity="${row.id}"><dt>${escape(row.label)}</dt><dd>${row.chance}</dd></div>`).join('')}</dl>
    <p class="play-hint">Chances are for each roll.</p>
    <div class="item-action-choices">${actionButton('Open chest', 'world-open', { primary: true })}</div>`;
  const free = !source.carriedBy && !source.draggedBy;
  const canTakeFrom = lootable && (!source.side || source.dead) && !actor.dragging;
  const sourceItems = source.loot ?? source.items ?? [];
  const pending = (battle.lootRolls ?? []).filter(roll => roll.sourceId === source.id);
  const claims = pending.length ? `<ul class="world-loot">${pending.map(roll => `<li>${escape(roll.item.name)} × ${roll.item.quantity} · wanted by ${escape(claimantsOf(roll).map(other => other.name).join(", "))}${roll.claimants.includes(actor.id) ? '' : ` <button type="button" class="button outline small" data-play="loot-join" data-id="${escape(roll.id)}">Me too</button>`}</li>`).join('')}</ul>` : '';
  const choices=nearby.some(object=>object.id!==source.id) ? `<div class="world-objects">${nearbyChoices()}</div>` : '';
  return `${choices}<div class="world-object-heading"><strong>${escape(source.name)}</strong><small>${source.side ? (source.dead ? 'Dead' : 'Unconscious') + ' · ' + bodyWeight(source) + ' lb' : source.dropped ? 'Dropped on the ground' : 'Treasure'}</small></div>
 ${lootable ? `<ul class="world-loot">${contents.items.map(item => `<li>${escape(item.name)} × ${item.quantity}${item.rarity && item.rarity!=='Supplies' ? ' · '+escape(item.rarity) : ''}${Number.isFinite(item.valueCp) ? ` · Worth ${formatPrice(item.valueCp)}${item.quantity>1 ? ' each' : ''}` : ''}${canTakeFrom ? ` <button type="button" class="button outline small" data-play="world-loot-item" data-index="${sourceItems.indexOf(item)}">Take</button>` : ''}</li>`).join('')}${Object.entries(contents.currency).map(([unit, n]) => `<li>${n} ${escape(unit)}</li>`).join('')}</ul>` : claims ? '' : '<p>No detailed loot remains.</p>'}${claims}
 <div class="item-action-choices">${lootable && (!source.side || source.dead) && !actor.dragging ? actionButton('Take all', 'world-loot') : ''}${source.side && free ? actionButton('Pick up body', 'world-carry') + actionButton('Drag body', 'world-drag') : ''}${source.side && !source.dead && source.hp === 0 && source.side === actor.side && !actor.dragging ? actionButton('Help Up · 1 HP', 'world-help') : ''}${carrying?.id === source.id ? actionButton('Place body', 'world-place') + actionButton('Throw body', 'world-throw') : ''}${dragging?.id === source.id ? actionButton('Drop body', 'world-drop') : ''}</div>`;
}

// ── trading ──
// What the player has typed into their offer form but not yet sent. Kept so redraws and remote updates do not wipe it.
let tradeDraft = null;

function readTradeForm() {
  const form = root()?.querySelector('.trade-offer-form');
  if (!form) return null;
  return {
    items: [...form.querySelectorAll('[data-trade-item]')].map(input => ({ key: input.dataset.tradeItem, quantity: input.value })),
    currency: Object.fromEntries([...form.querySelectorAll('[data-trade-coin]')].map(input => [input.dataset.tradeCoin, input.value])),
  };
}

document.addEventListener('input', (event) => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.closest('.trade-offer-form')) return;
  const form = readTradeForm();
  if (form) tradeDraft = { tradeId: event.target.closest('.trade-offer-form').dataset.trade, ...form };
});

const bundleSignature = (bundle) => {
  const clean = normalizeBundle(bundle);
  return JSON.stringify([clean.items.sort((a, b) => a.key.localeCompare(b.key)), Object.entries(clean.currency).sort()]);
};
const offerSummary = (offer) => [
  ...offer.items.map(item => (item.quantity > 1 ? item.quantity + ' × ' : '') + item.name),
  ...Object.entries(offer.currency).map(([unit, amount]) => amount + ' ' + unit),
];

function tradePanel(actor, trade) {
  const partner = tradePartner(battle, trade, actor.id);
  const blocked = tradeBlocker(battle, trade, map);
  const mine = trade.offers[actor.id] ?? { items: [], currency: {} };
  const theirs = trade.offers[partner?.id] ?? { items: [], currency: {} };
  const draft = tradeDraft?.tradeId === trade.id ? normalizeBundle(tradeDraft) : null;
  const held = new Map();
  for (const item of actor.items ?? []) {
    const entry = held.get(itemKey(item)) ?? { name: item.name, total: 0 };
    entry.total += item.quantity ?? 1;
    held.set(itemKey(item), entry);
  }
  const offeredItem = (key) => (draft ?? mine).items.find(item => item.key === key)?.quantity ?? 0;
  const offeredCoin = (unit) => (draft ?? mine).currency[unit] ?? 0;
  const itemRows = [...held].filter(([, entry]) => entry.total > 0).map(([key, entry]) =>
    `<label class="trade-row"><span>${escape(entry.name)} <small>(have ${entry.total})</small></span><input type="number" min="0" max="${entry.total}" step="1" value="${offeredItem(key)}" data-trade-item="${escape(key)}"></label>`).join('');
  const coinRows = COIN_UNITS.filter(unit => (actor.currency?.[unit] ?? 0) > 0).map(unit =>
    `<label class="trade-row"><span>${unit.toUpperCase()} <small>(have ${actor.currency[unit]})</small></span><input type="number" min="0" max="${actor.currency[unit]}" step="1" value="${offeredCoin(unit)}" data-trade-coin="${unit}"></label>`).join('');
  const theirList = offerSummary(theirs);
  const iAccepted = Boolean(trade.accepted[actor.id]), theyAccepted = Boolean(trade.accepted[partner?.id]);
  return `<div class="trade-panel">
    <div class="world-object-heading"><strong>Trade with ${escape(partner?.name ?? 'someone')}</strong><small>${blocked ? escape(blocked) : 'Both must accept the same offers'}</small></div>
    <div class="trade-columns">
      <div class="trade-offer-form" data-trade="${escape(trade.id)}">
        <h4>You give</h4>
        ${itemRows}${coinRows}${itemRows || coinRows ? '' : '<p>You have nothing to give.</p>'}
      </div>
      <div class="trade-their-offer"><h4>${escape(partner?.name ?? 'They')} gives</h4>
        ${theirList.length ? `<ul>${theirList.map(entry => `<li>${escape(entry)}</li>`).join('')}</ul>` : '<p>Nothing (yet).</p>'}</div>
    </div>
    <p class="trade-status">${iAccepted ? 'You have accepted.' : 'You have not accepted.'} ${escape(partner?.name ?? 'They')} ${theyAccepted ? 'has accepted' : 'has not accepted'}.${iAccepted && !theyAccepted ? ' Waiting for them.' : ''}</p>
    <p class="play-hint">Changing an offer clears both acceptances. Either of you can give and receive nothing back; the other side only has to accept.</p>
    <div class="item-action-choices">${actionButton('Update offer', 'trade-offer', { disabled: Boolean(blocked) })}${iAccepted
      ? actionButton('Withdraw acceptance', 'trade-withdraw', { disabled: Boolean(blocked) })
      : actionButton('Accept trade', 'trade-accept', { primary: true, disabled: Boolean(blocked) })}${actionButton('Cancel trade', 'trade-cancel')}</div>
  </div>`;
}

function runTradeAction(play, id) {
  return interact(() => {
    const actor = selectedActor();
    requireControl(actor);
    if (play === 'trade-start') {
      startTrade(battle, actor, battle.actors.find(other => other.id === id), map);
      tradeDraft = null;
      status = battle.log.at(-1) ?? '';
      return;
    }
    const trade = tradeFor(battle, actor.id);
    if (!trade) throw new Error('This trade is no longer open.');
    const offer = () => readTradeForm() ?? trade.offers[actor.id];
    if (play === 'trade-cancel') { cancelTrade(battle, actor, trade.id); tradeDraft = null; }
    else if (play === 'trade-offer') { setTradeOffer(battle, actor, trade.id, offer(), map); tradeDraft = null; }
    else if (play === 'trade-withdraw') setTradeAccepted(battle, actor, trade.id, false, map);
    else if (play === 'trade-accept') {
      if (bundleSignature(offer()) !== bundleSignature(trade.offers[actor.id])) throw new Error('Press “Update offer” first so the other side sees what you are giving.');
      if (setTradeAccepted(battle, actor, trade.id, true, map).completed) { tradeDraft = null; status = battle.log.at(-1) ?? ''; }
    }
  });
}

const announcedTrades = new Set();
/** Tell a player when someone else opens a trade with one of their characters. */
function announceTrades() {
  const trades=battle.trades ?? [];
  for (const id of announcedTrades) if (!trades.some(trade=>trade.id===id)) announcedTrades.delete(id);
  if (tradeDraft && !trades.some(trade=>trade.id===tradeDraft.tradeId)) tradeDraft=null;
  for (const trade of trades) {
    if (announcedTrades.has(trade.id)) continue;
    announcedTrades.add(trade.id);
    const starter = battle.actors.find(actor => actor.id === trade.startedBy);
    const target = battle.actors.find(actor => actor.id === trade.parties.find(id => id !== trade.startedBy));
    if (starter && target && !canControl(starter) && canControl(target)) {
      storyToasts.show(starter.name + ' wants to trade with ' + target.name + '. Open Interact to respond.', { force: true, duration: 11000 });
    }
  }
}

// Dropping from the character sheet. The sheet reports back so it can show the result.
document.addEventListener('wayfarer:drop-items', async (event) => {
  const { actorId, bundle } = event.detail ?? {};
  const actor = context?.game && battle.actors.find(entry => entry.id === actorId);
  if (!actor || !canControl(actor)) {
    document.dispatchEvent(new CustomEvent('wayfarer:room-actor-changed', { detail: { ok: false, message: 'Only this character’s player can drop their items.' } }));
    return;
  }
  const ok = await interact(() => { dropItems(battle, battle.actors.find(entry => entry.id === actorId), bundle); status = battle.log.at(-1) ?? ''; }, { quietError: false });
  if (ok) publishRoomItems(actorId);
  const fresh = battle.actors.find(entry => entry.id === actorId);
  document.dispatchEvent(new CustomEvent('wayfarer:room-actor-changed', {
    detail: { ok: Boolean(ok), message: ok ? battle.log.at(-1) : status || 'Try again in a moment.', actor: fresh && structuredClone({ ...fresh, tokenImage: partyTokenImage(fresh), tokenSession: table?.id, ac: armorClass(fresh,battle), equipmentBaseAC:fresh.ac, sharedSheet: table ? battle.sheets?.[actorId] : undefined }) },
  }));
});

async function loadRoomMaps(connection) {
  try {
    // The well opening is a separate playable scene from the archive’s reference maps.
    const available = isEntryWell(map) ? [] : moduleMapsOrBuiltin(map.module) ?? await moduleMaps(map.module);
    if (table!==connection) return;
    const fresh = available.find(entry=>entry.key===map.key);
    if (fresh?.playerAsset && !map.playerAsset) {
      map.playerAsset = fresh.playerAsset;
      if (!customArtwork && !battle.showDmArtwork) loadArtwork(map);
    }
    maps = roomMapChoices(connection.state,available);
    if (toolsOpen) scheduleSoftRedraw();
  } catch {
    if (table===connection) maps=roomMapChoices(connection.state);
  }
}
async function changeRoomMap(entry) {
  const connection = table;
  if (!connection?.state || connection.writing || entry.key === map.key) return;
  if (tableOn(battle) && battle.tracker.round) { status = "End the fight before changing maps."; redraw(); return; }
  connection.writing = true;
  status = "Changing map…";
  redraw();
  try {
    const previous = tableState();
    const missing = entry.module === CUSTOM ? await furnishForVisit(previous, entry) : [];
    if (table !== connection) return;
    const next = travelRoom(previous, entry);
    moveTracker(next.battle, previous.currentMap.key, entry.key);
    dmMoving = "";
    const destination = next.currentMap;
    const active = roomBattle(next, destination);
    // Match ensureScene: Map Studio template first, then populate / hub seed.
    if (isDungeonOpening(destination)) {
      await prepareExpeditionScene(destination,active);
    } else {
      if (!active.sceneReady && destination.module !== "training" && destination.module !== CUSTOM) {
        if (!active._fromTemplate) await loadStartingTemplate(destination, active);
        await populateScene(destination, active);
      }
      await applyBakedWalls(destination, active);
      if (destination.module === "YPHub") seedYpHubScene(destination, active);
      applySceneFogDefault(destination, active);
    }
    for (const actor of active.actors.filter((a) => a.side === "party")) discoverStory(active, destination, actor);
    rememberVision(active, destination);
    // A DM says when a fight starts.
    for (const actor of dmRun(active) ? [] : active.actors.filter((a) => a.side === "party")) {
      const enemy = enemyInSight(active, destination, actor);
      if (enemy) { engageEnemy(active, destination, actor, enemy, true); break; }
    }
    const state = commitRoomState(next, destination, active, next.alignment);
    const result = await writeSession(connection.id, connection.revision, state);
    if (table !== connection) return;
    if (result.state) {
      applyTableState(connection, result);
      status = "Another player acted first. Review the room before changing maps.";
    } else {
      applyTableState(connection, { state, revision: result.revision });
      rooms = rememberRoom(connection.id, map, state);
      status = "Party arrived at " + map.title + "." + (missing.length ? " " + missing.join(" ") : "");
    }
  } catch (error) {
    status = error.message;
  } finally {
    connection.writing = false;
    if (table === connection && !flushPendingTableState(connection)) redraw({ soft: true });
  }
}

export function syncAccountCharacters(characters){
  if(context)context.characters=characters;
  // Items/gold changed on another device or tab: bring them into the open room.
  if(context?.game&&table?.state){economySyncAttempt="";scheduleEconomySync(table);}
}
