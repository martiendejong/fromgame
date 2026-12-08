// Loading-screen tips: the rules of the town, as the residents tell them (written for this project, no series text).
export const TIPS = {
  en: [
    'Be indoors before sunset. Nobody who stays outside after dark is found again.',
    'An intact talisman on the door keeps them out. A cracked one does not.',
    'They copy the voices of the people you miss. Never open the door for a voice.',
    'Light does not scare them. Walls, doors and talismans do.',
    'Check the talismans every day. Hold R next to one to strengthen it.',
    'The first hour after sunset and the last before dawn are the worst.',
    'The roads loop. Drive away and you arrive again, from the same side.',
    'Nobody goes into the caves. Nobody.',
    'You are the newcomer. Listen to those who have survived hundreds of nights.',
    'Anything you hit can hit back, and the town remembers who started it.',
    'Press Z to sleep indoors. Time passes quickly, but a knock may wake you.',
    'Not everyone who arrives after you is who they say they are.',
  ],
  nl: [
    'Wees binnen voor zonsondergang. Wie na het donker buiten blijft, wordt niet meer gevonden.',
    'Een heel talisman op de deur houdt ze buiten. Een gebarsten talisman niet.',
    'Ze bootsen de stemmen na van wie je mist. Open nooit de deur voor een stem.',
    'Licht schrikt ze niet af. Muren, deuren en talismans wel.',
    'Controleer de talismans elke dag. Houd R ingedrukt naast een talisman om hem te versterken.',
    'Het eerste uur na zonsondergang en het laatste voor zonsopgang zijn het ergst.',
    'De wegen lopen in een lus. Rijd weg en je komt weer aan, van dezelfde kant.',
    'Niemand gaat de grotten in. Niemand.',
    'Jij bent de nieuweling. Luister naar wie honderden nachten overleefde.',
    'Alles wat je slaat kan terugslaan, en het dorp onthoudt wie begon.',
    'Druk op Z om binnen te slapen. De tijd gaat snel, maar een klop kan je wekken.',
    'Niet iedereen die na jou aankomt is wie hij zegt te zijn.',
  ],
};
export const pickTip = lang => { const a = TIPS[lang] || TIPS.en; return a[Math.floor(Math.random() * a.length)]; };
