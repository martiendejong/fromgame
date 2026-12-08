# FROM (3D) release notes

Format: `## version · date`, then one bullet per change, English and Dutch separated by ` || `.
`python tools/build_changelog.py` turns this file into `engine/changelog.json`, which the "What is new" card on the title screen shows.

## 1.0.0 · 2026-12-08
- First full release: creatures that see, hear and remember, living villagers, a nightly shelter plan, GTA-style consequences and a game master that steers the story. || Eerste volledige versie: wezens die zien, horen en onthouden, levende dorpelingen, een nachtelijk schuilplan, GTA-achtige gevolgen en een game master die het verhaal stuurt.
- Real skeletal-animated people, wet roads, god rays, fog banks and living water. || Echte geanimeerde mensen, natte wegen, lichtstralen door de bomen, mistbanken en levend water.
- Minimap in the corner (settings), rotating with the camera. || Minikaart in de hoek (instellingen), meedraaiend met de camera.
- F1 help that follows what you are doing (on foot, in the car, talking) and can be searched. || F1-hulp die volgt wat je doet (te voet, in de auto, in gesprek) en doorzoekbaar is.
- F2 key bindings with conflict detection. || F2-toetsenbinding met conflictdetectie.
- F10 statistics: play time, distance, nights, kills, items, deaths and your favourites. || F10-statistieken: speeltijd, afstand, nachten, doden, spullen, sterfgevallen en je favorieten.
- Stacked notifications with icons; every category can be muted. || Meldingen met pictogrammen; elke categorie kun je dempen.
- Sound captions such as [creature growl · left]. || Geluidsondertitels zoals [wezen gromt · links].
- Accessibility: high contrast, outlines for things you can use, larger prompts, dyslexia friendly font, screen reader announcements, interface scale. || Toegankelijkheid: hoog contrast, omlijning van bruikbare dingen, grotere prompts, dyslexievriendelijk lettertype, schermlezer-meldingen, interfaceschaal.
- Friendly handling of problems: offline banner, graphics recovery, error report you can copy. || Vriendelijke afhandeling van problemen: offline-balk, beeldherstel, foutrapport dat je kunt kopiëren.
- Phones: orientation hint, safe areas, vibration on hit, tap to interact, pinch to zoom the map, a light preset. || Telefoons: staande-stand-tip, veilige randen, trilling bij een klap, tikken om te gebruiken, knijpen om de kaart te zoomen, een licht profiel.
- Continue shows what your save contains (day, place, health). || Doorgaan toont wat er in je save zit (dag, plek, leven).
- Install the game as an app from your browser (web app manifest). || Installeer het spel als app vanuit je browser (webapp-manifest).

## 0.9.0 · 2026-11-30
- Polished interface: title screen, pause menu, save slots, settings, controls, journal and map. || Opgepoetste interface: titelscherm, pauzemenu, saveslots, instellingen, besturing, dagboek en kaart.
- Gamepad and touch controls. || Gamepad- en touchbesturing.
- English is the default language, Dutch is a toggle. || Engels is de standaardtaal, Nederlands is een schakelaar.
