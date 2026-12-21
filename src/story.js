// BEYOND THE VEIL - story text
(function (root) {
"use strict";

const ROMAN = ["", "I", "II", "III", "IV", "V"];

const CHAPTERS = {
  1: { title:"The Debt", text:
    "Grey. No sky, no ground, only a cold that remembers having been something else.\n\n" +
    "A voice like paper burning: \"Warden Vael. You failed the Threshold. The Veil bleeds because of you. Gather the lost, and the debt may yet be paid.\"\n\n" +
    "You remember nothing. Not your name, not your face. Only the weight of the scythe, and the certainty that you deserve it." },
  2: { title:"The Ledger", text:
    "You wake again. The grey is the same, but you are not.\n\n" +
    "The scythe is lighter. The dead have left things clinging to your robe: lockets, rosaries, candle stubs. Relics, each one warm with a memory and cold with a price.\n\n" +
    "Something has begun to follow you. It looks like a soul, and it does not want to be harvested. It wants to be seen." },
  3: { title:"The Hollow Tide", text:
    "At the edge of the field, things are gathering. Hollows: souls that were never allowed to cross, rotted down to pure hunger.\n\n" +
    "You know how to fight them. You know it in your hands, the way you know your own name once you remember it. There are rituals older than your oath, and you perform them without thinking.\n\n" +
    "That is how you know you were someone, once." },
  4: { title:"The Pale Court", text:
    "Servants answer your call now, hollow and obedient. They do not breathe, but they listen.\n\n" +
    "Something watches through their empty eyes. A court of pale faces, patient and well fed. You have been working for them for a very long time.\n\n" +
    "You are beginning to suspect what you were working toward." },
  5: { title:"The Veil", text:
    "The Veil is thin as breath. Everything you have gathered presses against it, a century of the unfinished.\n\n" +
    "The Court feels you coming. The patience is gone from their voices.\n\n" +
    "Soon you must choose what you are." },
};

const FRAGMENTS = {
  1: [
    "A bell tolls somewhere beneath the grey. You do not know why it hurts.",
    "A name surfaces: Aurelith. A city of white towers. You were its guardian once.",
    "A small hand in yours. A laugh. Gone before you can turn your head.",
  ],
  2: [
    "Aurelith burned with a fever that spared no one. You counted the dead until you lost count.",
    "Her name was Isolde. Seven winters old. You counted her last.",
    "The Threshold is a door that only opens one way. You stood in it, and you would not move.",
  ],
  3: [
    "You held her soul at the Threshold for nine days. Souls are not meant to wait. She began to forget her own name.",
    "The Veil cracked on the ninth night. Not from the plague. From you.",
    "The Court said: gather the lost and the debt is paid. You never asked where the lost were sent.",
  ],
  4: [
    "Every soul you reap does not cross. It goes up. The Court does not judge the dead. It drinks them.",
    "The debt is a leash. They made you a harvester because grief makes the best one.",
    "Deep in the harvest, a small light that knows your name. \"Papa?\"",
  ],
  5: [
    "The Court is no longer patient. Their faces press against the other side of the Veil like moths.",
    "You can mend the Veil. You can break it. You can take their place. None of these is mercy; only one of them is yours to choose.",
    "Isolde sleeps in your cupped hands. She asks for nothing. That is the worst of it.",
  ],
};

const FINALE = {
  title:"The Final Reckoning",
  text:
    "The Veil hangs before you, thin as breath. Behind it, the Court, hungry and afraid. Around you, every soul you have ever held, pressing and waiting.\n\n" +
    "Isolde's light rests in your palm. She is no longer forgetting her name.\n\n" +
    "Three paths remain. None of them leads back.",
  choices:{
    redemption:{ label:"Mend the Veil",   sub:"Release every soul. Become the Threshold itself, a Warden who holds nothing back.",
      consequence:"Every soul you hold is released, and you become the Threshold itself." },
    liberation:{ label:"Break the Veil",  sub:"Shatter the border between life and death. No Court. No door. No promises.",
      consequence:"The border between life and death is shattered. There is no Court, no door and no promise of what follows." },
    dominion:  { label:"Take the Throne", sub:"Devour the Court. Keep what you have gathered. Become Death.",
      consequence:"The Court is devoured and every soul stays with you. You become Death." },
  },
};

// Presentation data for the UI blueprint (Phase 2F). Future cycles show name, goal and unlocks only: the story beat stays hidden until the cycle begins.
const CYCLE_CARDS = {
  1:{ goal:"Pay the debt",         unlocks:"Harvesters and the Sharper Scythe.",                    beat:"You wake in the grey with a debt and a scythe." },
  2:{ goal:"Fill the Ledger",  unlocks:"Relics, Memories, spirits, the Memory Archive and Spirit Quarters.", beat:"Something follows you. It does not want to be harvested. It wants to be seen." },
  3:{ goal:"Hold back the Tide", unlocks:"Rituals, the Ritual Chamber, the Expedition Board and the Sunken Cathedral.", beat:"The Hollows gather, and your hands remember how to fight them." },
  4:{ goal:"Face the Court",   unlocks:"Hollow Servants, the Region Map and the Ashen Kingdom.", beat:"Something watches through your servants' empty eyes." },
  5:{ goal:"Reach the Veil", unlocks:"The Hollow Forest and the final choice between three endings.", beat:"The Veil is thin as breath, and you must choose what you are." },
};
const SEALED = (cycle) => `This chamber remains sealed. Reach Cycle ${ROMAN[cycle]} to enter.`;

const ENDINGS = {
  redemption:{ title:"The Last Warden", text:
    "You open your hands, and every soul you ever held rises. They do not rush. They pass through you like warm air through a doorway, and you feel each one go: the old, the young, the nameless ones the Court never bothered to count. Isolde is last.\n\n" +
    "\"Papa, are you coming?\"\n\n\"Not yet,\" you say. \"Someone has to hold the door.\"\n\n" +
    "The Veil knits itself around your ribs. The Pale Court screams as its feast ends, then falls silent, then goes out. In Aurelith, which has been dust for a hundred years, the bells ring once.\n\n" +
    "At the Threshold, a Warden stands. He does not hold anyone back. He never will again." },
  liberation:{ title:"The Shattered Veil", text:
    "You do not mend the Veil. You break it. The sound is the whole world exhaling.\n\n" +
    "Souls pour outward, not up into the Court's mouths but everywhere: into rivers and wind and the first spring grass over Aurelith's graves. The Pale Court tries to hold on and finds there is nothing left to hold.\n\n" +
    "Death is no longer a door. It is a country, and anyone may walk it, and walk back. No one knows what this will make of the living. You do not pretend to.\n\n" +
    "Isolde takes your hand, solid for the first time in a century. \"Where does it go?\" she asks.\n\n\"I don't know,\" you say, and for once it is not a confession. It is an invitation." },
  dominion:{ title:"The Throne of Death", text:
    "The Pale Court was only a mouth. You are a bigger one.\n\n" +
    "You drink them, every pale face, every stolen century, and the grey around you hardens into a throne. The souls you held do not scream. They wait, as they always have. You are very good at making them wait.\n\n" +
    "Isolde stays at your side. She is warm, and she is lovely, and she has not spoken since you took the crown. You tell yourself she is happy. You tell yourself that often.\n\n" +
    "Somewhere in Aurelith a child is born and a child is buried, and both of them belong to you now. The debt is paid. The debt is yours. It is simply that there is no one left to collect." },
};

const NEWGAME = "Another life. Another harvest. This time, perhaps, you will remember sooner. The echoes of what you chose follow you, and the dead are a little more willing to be counted.";

root.Story = { ROMAN, CHAPTERS, FRAGMENTS, FINALE, ENDINGS, NEWGAME, CYCLE_CARDS, SEALED };
})(typeof window !== "undefined" ? window : globalThis);
