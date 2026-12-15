# Living military taxonomy v2 (`AOF_LIVING_MILITARY_2`)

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
except the design questions below. A test enforces this.

## Design questions (unclassified, fail closed)

| Unit(s) | Question |
|---|---|
| Magyar Huszar (869, 871) | Light raiding cavalry with a Hussar-like role but a gold cost: Gold Cavalry or Levied Forces? |
| Elite Kipchak second ID (1260) | Cuman Mercenaries grant with empty primary cost: classify like Kipchak, or exclude as granted? |
| Flaming Camel (1263) | Petard-class suicide camel: Siege (Siege Elephant precedent) or Camels? |
| Xolotl Warrior (1570) | Held by no civilization in primary data: exclude? |
| Grenadier (1911) | Gunpowder foot unit: Archers (Hand Cannoneer precedent)? |
| Mounted Trebuchet (1923) | Cavalry class with trebuchet function: Siege or Gold Cavalry? |
| Cao Cao, Liu Bei, Sun Jian (1954, 1966, 1978) | Single hero units: Unique Units only, a primary tradition, or excluded? |
| War Chariot and Barrage mode (1962, 1980) | Chariot with a ranged barrage mode: Gold Cavalry or Gold Mounted Archers? |
| Champi Scout, Champi Runner (2550, 2588) | Scouting infantry forms of the regional Champi line: Infantry or Levied Forces? |

Family note for Traditionalist–Innovator: Fire Lancer is infantry class in the
primary data and is assigned the Infantry family, not Gunpowder.
