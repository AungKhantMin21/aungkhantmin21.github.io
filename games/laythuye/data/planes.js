// Aircraft specs, weapon definitions and damage HP constants (moved verbatim from games/LayThuYe.html).
// Real-world reference data (see notes in reply): Spitfire Mk Vb 2x Hispano 20mm (60 rpg, ~650 rpm, ~860 m/s) + 4x .303 Browning (350 rpg, ~1150 rpm, ~745 m/s), 386 L fuel.
// Bf 109 G-6: 1x MG 151/20 (200 rds, ~700 rpm) + 2x MG 131 13mm (300 rpg, ~900 rpm), 400 L fuel.
// Damage "power" per round from Williams & Gustin relative destructiveness: .303=1, 13mm=3.2, 20mm HE=18-20.
export const WING_HP=55,TAIL_HP=40,FUS_HP=70,ENG_HP=35;
export const HISP={type:'hisp',rof:650/60,ammo:60,mult:1,v:860,drag:.25,pw:20,inc:.16,conv:230,trace:1,kick:.24,recoil:.12};
export const B303={type:'303',rof:1150/60,ammo:700,mult:2,v:745,drag:.42,pw:1,inc:.05,conv:230,trace:2,kick:.035,recoil:.02};
export const M151={type:'mg151',rof:700/60,ammo:200,mult:1,v:805,drag:.3,pw:18,inc:.18,conv:0,trace:1,kick:.2,recoil:.1};
export const M131={type:'mg131',rof:900/60,ammo:300,mult:1,v:750,drag:.38,pw:3.2,inc:.08,conv:0,trace:2,kick:.06,recoil:.03};
export const SPEC={
 spit:{name:'Spitfire Mk Vb',P:290,cd:1.07e-4,vs:34,roll:1.75,fuel:170,tank:[-2.3,-.8],pit:[-.8,.7],rad:'R',oil:'L',
   guns:[{...HISP,off:[-2.2,-.42,-1.5]},{...HISP,off:[2.2,-.42,-1.5]},{...B303,off:[-3.2,-.4,-1.3]},{...B303,off:[3.2,-.4,-1.3]}]},
 bf109:{name:'Bf 109 G-6',P:285,cd:1.03e-4,vs:37,roll:1.5,fuel:210,tank:[.2,1.4],pit:[-1.1,.2],rad:'B',oil:null,
   guns:[{...M151,off:[0,.05,-5.3]},{...M131,off:[-.25,.62,-3.6]},{...M131,off:[.25,.62,-3.6]}]},
 // Heavy bomber: reuses the Bf 109 mesh (model:'bf') at 1.35x visual scale; hit boxes stay fighter-size BOXES.
 // Slow/tough waypoint flyer (no guns): cruises ~105 m/s at 850 m, takes ~3x fighter damage (dmgMult).
 bomber:{name:'Heavy bomber',model:'bf',P:115,cd:1.0e-4,vs:46,roll:.5,fuel:900,tank:[.2,1.4],pit:[-1.1,.2],rad:'B',oil:null,
   guns:[],scale:1.35,dmgMult:.35}};
