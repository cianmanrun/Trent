// Original fictional dialogue for the desk. Each direction has three decks.
const up=[
  [
    'Oh shit, green looks good on us.',
    'Well, damn. Look who woke up.',
    'Who the hell nudged the chart?',
    'Shit. I blinked and we’re upstairs.',
    'Toly, did you see that damn wick?',
    'Well, fuck. That got my attention.',
    'One green candle and I’m wide awake. Shit.',
    'Hell of a time to get coffee.',
    'Damn, that little bar can jump.',
    'Oh hell, there goes my quiet shift.',
    'Who put espresso in the damn chart?',
    'That’s a hell of a green minute.',
    'My coffee’s cold. This chart sure as hell isn’t.',
    'Shit, even the printer’s cheering.',
    'Toly, look up from the damn keyboard.',
    'Well, shit. The stairs work both ways.'
  ],
  [
    'What the fuck just launched?!',
    'Who put a rocket under this thing? Fuck!',
    'Holy shit, that candle cleared my desk!',
    'Toly, get the damn ladder!',
    'How the hell did we get up here?',
    'Shit, the green bar’s taller than me!',
    'What the hell did you put in that coffee?!',
    'Fuck, I need a taller monitor.',
    'We skipped a whole damn floor!',
    'Holy shit, look at that close!',
    'That green candle just scared the hell out of me.',
    'Oh fuck, the chart’s climbing the blinds.',
    'Toly, did you tape down the damn up arrow?',
    'The hell was that, a jump cut?!',
    'Shit, I felt that one in my chair!',
    'That thing’s got a hell of a vertical.'
  ],
  [
    'Fuck, we’re going vertical!',
    'WHO THE FUCK TOOK THE ROOF OFF?!',
    'Holy shit! That was ONE minute?!',
    'The damn candle’s in the next time zone!',
    'Toly, the chart just broke the fucking ceiling!',
    'Double digits?! You’ve got to be shitting me.',
    'Fuck the ladder. Get a helicopter!',
    'I can see my damn apartment from here!',
    'Holy fuck, we’re above the clouds!',
    'That’s a green skyscraper. What the fuck?!',
    'TOLY! WE’RE OUT OF FUCKING SCREEN!',
    'That candle just punched a hole in the damn sky!',
    'Holy shit, my ears just popped!',
    'Fuck! The y-axis needs an extension!',
    'How the hell do I zoom out any farther?!',
    'That’s a whole damn week in sixty seconds!'
  ]
]
const down=[
  [
    'Aw, fuck. There goes my coffee.',
    'Shit, who kicked the desk?',
    'Well, damn. I liked that floor.',
    'Oh hell, we’re doing this again.',
    'Toly, did you lean on the damn keyboard?',
    'Shit. That was a perfectly good minute.',
    'Who the hell turned the lights red?',
    'Damn. I looked away for one sip.',
    'Ah, shit. My chair just sank.',
    'That’s one hell of a paper cut.',
    'Well, fuck. Back down the stairs.',
    'Did the damn elevator just move?',
    'Shit, I felt that little dip.',
    'That red bar owes me a damn coffee.',
    'What the hell happened while I was typing?',
    'Damn it, I just straightened that chart.'
  ],
  [
    'Where the fuck did the floor go?',
    'What the fuck was that red candle?!',
    'Shit, that elevator skipped the lobby!',
    'Toly, find the damn brakes!',
    'Who the hell opened the trapdoor?!',
    'Fuck, that left a dent in the desk.',
    'Holy shit, we’re in the basement!',
    'The hell was that cracking noise?!',
    'Shit, somebody grab the monitor!',
    'My stomach’s still up there. Fuck.',
    'That’s a hell of a way to lose altitude.',
    'Oh fuck, the coffee’s on the ceiling.',
    'Who greased the damn stairs?!',
    'Toly, my chair just hit the fucking floor.',
    'That red candle took the damn rug with it!',
    'Shit, I heard that drop through my headphones.'
  ],
  [
    'WHO THE FUCK CUT THE CABLE?!',
    'Holy shit! We’re below the basement!',
    'TOLY! WHERE’S THE FUCKING PARACHUTE?!',
    'Double digits down?! What the actual fuck?!',
    'The floor had a floor. We broke that shit too.',
    'Fuck! We just hit bedrock!',
    'We lost HOW MUCH in one damn minute?!',
    'Holy fuck, that’s a crater!',
    'Toly, the red bar’s through the fucking desk!',
    'Shit! My stomach’s three floors above me!',
    'What the fuck is under the basement?!',
    'That was a whole damn fire drill in sixty seconds!',
    'FUCK! Even the emergency exit’s upstairs!',
    'That red candle just took out the fucking lobby!',
    'Holy shit, the chart’s digging a tunnel!',
    'How the fuck are we under the subway?!'
  ]
]

// Select by candle time, independent of feed order, missing bars or replay.
// Each 16-minute block visits every line once. Rotate the starting point
// in groups of four so adjacent blocks cannot repeat a line back-to-back.
export function reaction(time,move){
  const magnitude=Math.abs(move)
  if(magnitude<5-1e-10)return null
  const rising=move>0
  const tier=magnitude>=10-1e-10?2:magnitude>=8-1e-10?1:0
  const minute=time/60
  const offset=4*Math.floor(minute/16)
  const index=(minute*5+offset+tier*3+(rising?0:7))%16
  return {type:rising?'up':'down',quote:(rising?up:down)[tier][index]}
}
