# Sona Fairy Tale Kingdom

Seven fairy tale games for blind and sighted kids, with 159 characters from
47 classic fairy tales. Each game has 150 levels. Every screen talks, every
action works with the keyboard and with on-screen buttons, and every sound is
in stereo, so you can hear where things are.

## The games

- Matching Game: turn over cards and find the pairs. First twins, then each
  character with the thing they have, then each character with their story.
  From 2 pairs up to 12.
- Who Am I?: answer fun questions to find out which fairy tale character you
  are most like, and get a fairy tale name. You can make it your new name.
- Fairy Tale Trivia: five questions a level, from easy to hard. 517 questions
  about the characters, the stories and the people who wrote them down.
- Magic Spelling: hear a fairy tale word and its clue, then spell it letter by
  letter, with the keyboard or the letter buttons. From "pea" to
  "rumpelstiltskin".
- Three Bears Counting: counting, adding, taking away, times tables and sharing
  with golden eggs, magic beans and glass slippers.
- Golden Egg Catch: listen for golden eggs falling to the left, the middle or
  the right, and catch them in your basket. From level 40, let the pebbles fall.
- Magic Bell Melody: listen to the fairy bell, the mermaid shell, the giant drum
  and the frog, then play the tune back. From 2 sounds up to 20.

Finish a level to open the next one, and earn up to three stars.

## Your fairy tale name

Every player has a fairy tale name. To make a new player, choose a title
(Princess, Prince, Fairy, Knight, Wizard, Mermaid, Elf or Royal), your birth
month and your favorite color, and the kingdom gives you a name like
"Knight Ember Moonbrook". Surprise me picks another one. Choose your name on
the first screen to sign in. A password is only needed if you want one.

## Saving, daily goals and achievements

Levels, stars, magic gems, goals and achievements save by themselves after every
level. Every day brings three new daily goals; each gives 10 magic gems, and all
three give 20 more and keep your streak going. There are 45 achievements, from
"Once Upon a Time" (your first level) to "Happily Ever After" (all 1050 levels).
Meet the characters tells about every story and its characters.

## Keys

Tab and the arrow keys move, Enter or Space chooses. In a game: 1 to 9 choose an
answer, R or F5 repeats, H or F6 gives a hint in Magic Spelling (where letters
spell), Left and Right move the basket in Golden Egg Catch, Escape goes back.
F1 help, F2 voice, F3 sound effects, F4 music. Settings has the game speed
(Easy, Normal, Hard), voice, sounds, music, pictures, large text and high contrast.

## Get it

- Linux with Nix: `nix-build` then run `result/bin/sona-fairy-tale-kingdom`, or
  `nix profile add .`
- Any Linux: `curl -fsSL https://raw.githubusercontent.com/sona-groop/sona-fairy-tale-kingdom/main/scripts/build-linux.sh | bash`
- Android and Windows: the APK and SonaFairyTaleKingdom-Setup.exe are on the
  GitHub release page.
- Any web browser, iPhone and iPad too: https://sona-groop.github.io/sona-fairy-tale-kingdom/
  (also https://carol-weeks.github.io/sona-fairy-tale-kingdom/). On an iPhone choose Share,
  then Add to Home Screen.

Build them yourself:

- Android: `cd mobile/android && nix-shell sdk.nix --run ./build.sh`.
- Windows: `nix-shell -p curl unzip zip nsis librsvg imagemagick python3 --run windows/build.sh`.

The games, sounds and pictures are shared by every version in `www/`. Every
sound and tune is made by the game as 24-bit, 48,000 Hz stereo sound.

## Tests

- `node tests/test_kingdom.js`: a robot plays all 150 levels of all seven games
  and checks stars, unlocking, saving, daily goals and achievements.
- `electron tests/web_smoke.js`: makes a player with the name maker, signs in
  with a password and plays every game in the web app with keys and buttons.
- `SONA_FTK_SELFTEST=1 SONA_FTK_SILENT=1 result/bin/sona-fairy-tale-kingdom` opens every
  page of the Linux app on a hidden screen.

## About the stories

The stories are classic fairy tales and folk tales that belong to everyone: the
Brothers Grimm, Hans Christian Andersen, Charles Perrault, One Thousand and One
Nights, L. Frank Baum, Lewis Carroll, Carlo Collodi, E. T. A. Hoffmann, and folk
tales from England, Norway, Russia, Japan and West Africa. The short
descriptions, questions, pictures, sounds and music are our own. No film or
company versions of these characters are used.

## License

Sona Fairy Tale Kingdom is free software under the GNU Affero General Public
License, version 3 or later. See LICENSE.
Copyright (C) 2026 Carol and Josh (jhdrummer3).
