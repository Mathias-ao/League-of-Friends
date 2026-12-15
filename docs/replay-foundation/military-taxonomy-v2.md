# Living military taxonomy (`AOF_LIVING_MILITARY_3`; v2 history below)

Version 2 extends the spec 08 §12 identity taxonomy to the land-military units
of the pinned 188329 catalogue that version 1 omitted. Omitted units make a
Game's marks and Innovator evidence fail closed. No tradition is added.

## Method (reproducible)

The source is `SiegeEngineers/aoe2techtree` commit `e56728e7`: `data/data.json`
`civs[*].Unit` and the catalogue's primary roles and costs.

- **Tradition:** taken from the functional class and gold cost, following the §12 table:
  - cavalry archer → Gold Mounted Archers;
  - gold-cost foot ranged → Archers;
  - gold-cost infantry → Infantry;
  - gold-cost melee horse → Gold Cavalry;
  - siege → Siege.
- **Unique (§12.1):** the unit must be held by exactly one civilization. Regional
  units held by several civilizations are never Unique (for example, Mounted
  Crossbowman, Fire Lancer, Varangian Guard, Champi and Hei Guang).
- **Never-trained forms** take their trained form's classification: unpacked
  Trebuchet, dismounted Konnik and melee-mode Ratha.

There are 51 additions. Every other 188329 land-military unit is classified
except the design questions below. A test enforced this in v2.

## Version 3: owner decisions

The owner approved all 14 recommendations in the table below under spec 08 §12 (owner instruction of 15 December 2026, relayed to the implementer). Version 3 (`AOF_LIVING_MILITARY_3`) codes them exactly as recommended, with no alternatives. Every land-military unit of the 188329 catalogue is now classified, and a test enforces this.

Traditions, family distinctions and the Unique overlap are unchanged. A classification does not establish availability or qualified production.

## Former design questions (decided in v3)

Facts are from pinned primary data (aoe2techtree `e56728e7`). The recommendation applies spec 08 §12: function first, then gold cost; Unique only for a single holder civilization. Each recommendation needs an owner decision before it is coded.

| Unit(s) | Facts | Recommended | Rationale | Alternative |
|---|---|---|---|---|
| Magyar Huszar (869, 871) | Cavalry class; Food 35, Gold 45; Magyars only | Gold Cavalry + Unique; melee-cavalry family | Gold-cost melee horse cavalry; the gold cost places it outside the Scout line | Levied Forces, as a Hussar-role equivalent |
| Elite Kipchak, second ID (1260) | Cavalry-archer class; empty primary cost (Cuman Mercenaries grant); Cumans only | Same as Kipchak: Gold Mounted Archers + Unique | Tradition follows function. The empty cost affects only cost evidence, where it stays unknown | Exclude granted units |
| Flaming Camel (1263) | Petard class (suicide demolition); Food 75, Gold 30; Tatars only | Siege + Unique; siege family | Petard is Siege; §12 puts function before mount (Siege Elephant precedent) | Camels |
| Xolotl Warrior (1570) | Cavalry class; Food 60, Gold 75; no civilization holds it | Gold Cavalry, not Unique | Not trainable in ordinary play; classifying by function avoids a spurious Pending in custom settings | Leave unclassified (fails closed) |
| Grenadier (1911) | Archery-cannon class (same as Hand Cannoneer); range 6; Food 55, Gold 50; Jurchens only | Archers + Unique; gunpowder family | §12 names Hand Cannoneers under Archers; same class and cost pattern | Siege |
| Mounted Trebuchet (1923) | Cavalry class; range 10; Food 175, Gold 175; Khitans only | Siege + Unique; siege family | Trebuchet function; function takes precedence over the cavalry class | Gold Cavalry |
| Cao Cao, Sun Jian (1954, 1978); Liu Bei (1966) | Hero units, Food 500 and Gold 500; one civilization each; Cao Cao and Sun Jian are cavalry class, Liu Bei infantry class | Cao Cao, Sun Jian: Gold Cavalry + Unique. Liu Bei: Infantry + Unique | Functional class plus gold; a single holder civilization each | Exclude heroes, given the large one-off cost weight in commitment |
| War Chariot, Barrage mode (1962, 1980) | Cavalry class; range 6 in both modes; Food 75, Gold 90; Shu only | Gold Mounted Archers + Unique; mounted-ranged family; Barrage follows the trained form | A ranged horse unit, per the Gold Mounted Archers definition | Gold Cavalry |
| Champi Scout, Champi Runner (2550, 2588) | Infantry class; Food 50, Gold 25; regional (Incas, Mapuche, Muisca, Tupi) | Levied Forces, not Unique; infantry family | The Scout-line equivalent for these civilizations; §12 counts "qualifying equivalents" of Scout Cavalry as Levied; function before the small gold cost | Infantry, by gold cost |

Family note for Traditionalist–Innovator: Fire Lancer is infantry class in the
primary data and is assigned the Infantry family, not Gunpowder.
