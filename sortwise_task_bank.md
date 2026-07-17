# Sortwise — база заданий и типы уровней

Версия: 0.1  
Статус: контентная база для первого прототипа  
Назначение: дать AI-агенту и разработчику набор типов уровней, примеры заданий и правила производства контента

---

## 1. Контентная формула

Каждый уровень Sortwise — это задача на сортировку.

У уровня есть:

- тема;
- 2–5 категорий;
- набор карточек;
- правильная категория для каждой карточки;
- короткое объяснение для каждой карточки или для самых важных карточек;
- сложность;
- тип уровня.

Главное правило:

> Одна карточка — один правильный контейнер — одно короткое объяснение.

Если карточка может честно попасть в две категории, уровень нужно переписать.

---

## 2. Базовые типы уровней

### Type A — Binary Sort

Две области. Самый простой тип.

Примеры:

- Allies / Axis
- Mammals / Birds
- Landlocked / Coastal
- Baroque / Romantic

Подходит для первых уровней и быстрого обучения механике.

---

### Type B — Multi-Bucket Sort

Три–пять областей. Классическая сортировка по категориям.

Примеры:

- Allies / Axis / Neutral
- Europe / Asia / Africa / South America
- Executed / Assassinated / Killed in battle / Deposed
- Greek / Norse / Egyptian / Roman mythology

Это основной тип игры.

---

### Type C — Period Sort

Карточки нужно разложить по эпохам, векам или историческим периодам.

Примеры:

- Antiquity / Middle Ages / Early Modern / Modern
- 18th century / 19th century / 20th century
- Ancient Greece / Roman Republic / Roman Empire

Важно: даты должны быть проверены перед публикацией.

---

### Type D — Role or Side Sort

Объекты сортируются по роли в конфликте, системе или событии.

Примеры:

- WWI: Entente / Central Powers / Neutral
- WWII: Allies / Axis / Neutral
- Cold War: NATO / Warsaw Pact / Non-Aligned

Нужно чётко задавать временную рамку, потому что роли могли меняться.

---

### Type E — Fate / Outcome Sort

Персонажи или государства сортируются по исходу.

Примеры:

- rulers executed / assassinated / killed in battle / deposed;
- empires collapsed / transformed / conquered;
- explorers reached destination / disappeared / turned back.

Это интересный тип, но риск спорных ответов выше. Нужна аккуратная формулировка.

---

### Type F — Attribute Sort

Карточки сортируются по устойчивому признаку.

Примеры:

- planets: rocky / gas giants / ice giants;
- animals: mammals / reptiles / birds / fish;
- units: length / mass / time / temperature;
- instruments: string / wind / percussion / keyboard.

Хороший тип для научных и общих уровней.

---

### Type G — Origin Sort

Карточки сортируются по стране, культуре, языку, пантеону или происхождению.

Примеры:

- writers by country;
- artists by movement;
- gods by mythology;
- foods by cuisine;
- languages by family.

---

### Type H — Odd / Not Applicable

Есть область `Doesn't fit` / `Not in this group`.

Пример:

- тема: Axis powers;
- карточки: Germany, Italy, Japan, Switzerland;
- Switzerland нужно положить в `Not Axis`.

Этот тип лучше добавлять после первых уровней, когда игрок уже понимает механику.

---

### Type I — Two-Step Sort

Уровень требует сначала понять объект, потом категорию.

Пример:

- карточка: «Caesar»;
- нужно понять, что это историческая личность Античности;
- затем положить в категорию `Antiquity`.

Для MVP можно использовать, но осторожно.

---

### Type J — Visual Sort

Карточки преимущественно визуальные:

- флаги;
- портреты;
- животные;
- карты;
- предметы;
- символы.

Для прототипа можно начать с текстовых карточек, но визуальные карточки должны быть заложены в дизайн.

---

## 3. Структура карточки

Рекомендуемая структура:

```json
{
  "id": "richard_iii",
  "title": "Richard III",
  "shortTitle": "Richard III",
  "correctCategoryId": "killed_in_battle",
  "explanation": "Richard III died at the Battle of Bosworth in 1485.",
  "tags": ["history", "ruler", "england"],
  "image": null
}
```

Для MVP поле `image` можно не использовать.

---

## 4. Правила сложности

### Difficulty 1 — Starter

- 2 категории;
- 4–6 карточек;
- очевидные ответы;
- минимум текста.

### Difficulty 2 — Basic

- 2–3 категории;
- 6–9 карточек;
- требуется общее знание.

### Difficulty 3 — Medium

- 3–4 категории;
- 8–12 карточек;
- есть похожие варианты.

### Difficulty 4 — Hard

- 4–5 категорий;
- 12–16 карточек;
- нужна точная рамка.

### Difficulty 5 — Expert

- 5 категорий;
- 16+ карточек;
- для поздних паков, не для первого прототипа.

---

## 5. Starter Pack — первые уровни

Ниже — база идей для стартового набора. Для прототипа достаточно взять 20–30 уровней. Перед публичной версией факты нужно отдельно проверить.

---

# Pack 1: History Starter

## 1. World War II Sides

**Type:** Multi-Bucket Sort  
**Difficulty:** 2  
**Categories:**

- Allies
- Axis
- Neutral

**Cards:**

Allies:

- United States
- United Kingdom
- Soviet Union
- China
- France

Axis:

- Germany
- Italy
- Japan

Neutral:

- Switzerland
- Sweden
- Spain
- Portugal

**Note:** для сложной версии можно уточнять периоды, но стартовый уровень должен оставаться простым.

---

## 2. World War I Sides

**Type:** Multi-Bucket Sort  
**Difficulty:** 2  
**Categories:**

- Entente / Allies
- Central Powers
- Neutral

**Cards:**

Entente / Allies:

- United Kingdom
- France
- Russian Empire
- Italy
- United States

Central Powers:

- Germany
- Austria-Hungary
- Ottoman Empire
- Bulgaria

Neutral:

- Spain
- Switzerland
- Netherlands
- Sweden

---

## 3. Rulers by Fate

**Type:** Fate / Outcome Sort  
**Difficulty:** 3  
**Categories:**

- Executed
- Assassinated
- Killed in battle
- Deposed / Exiled

**Cards:**

Executed:

- Louis XVI
- Charles I of England
- Nicholas II
- Mary, Queen of Scots

Assassinated:

- Julius Caesar
- Caligula
- Alexander II of Russia
- Abraham Lincoln

Killed in battle:

- Richard III
- Harold Godwinson
- Gustavus Adolphus
- Constantine XI

Deposed / Exiled:

- Napoleon I
- Romulus Augustulus
- Muhammad Reza Pahlavi
- Kaiser Wilhelm II

**Content warning:** это сильный уровень, но нужно очень аккуратно формулировать категории.

---

## 4. Historical Figures by Era

**Type:** Period Sort  
**Difficulty:** 2  
**Categories:**

- Antiquity
- Middle Ages
- Early Modern
- 20th Century

**Cards:**

Antiquity:

- Socrates
- Cleopatra
- Julius Caesar
- Augustus

Middle Ages:

- Charlemagne
- Saladin
- Genghis Khan
- Joan of Arc

Early Modern:

- Elizabeth I
- Louis XIV
- Peter the Great
- Catherine the Great

20th Century:

- Winston Churchill
- Mahatma Gandhi
- Franklin D. Roosevelt
- Nelson Mandela

---

## 5. Revolutions

**Type:** Multi-Bucket Sort  
**Difficulty:** 3  
**Categories:**

- American Revolution
- French Revolution
- Russian Revolution
- Haitian Revolution

**Cards:**

American Revolution:

- George Washington
- Thomas Jefferson
- Boston Tea Party

French Revolution:

- Robespierre
- Bastille
- Louis XVI

Russian Revolution:

- Lenin
- Winter Palace
- Romanovs

Haitian Revolution:

- Toussaint Louverture
- Saint-Domingue
- Jean-Jacques Dessalines

---

## 6. Ancient Civilizations

**Type:** Origin Sort  
**Difficulty:** 2  
**Categories:**

- Ancient Egypt
- Ancient Greece
- Ancient Rome
- Mesopotamia

**Cards:**

Ancient Egypt:

- Pharaoh
- Hieroglyphs
- Pyramids
- Nile

Ancient Greece:

- Polis
- Parthenon
- Socrates
- Olympic Games

Ancient Rome:

- Senate
- Legion
- Colosseum
- Julius Caesar

Mesopotamia:

- Cuneiform
- Ziggurat
- Sumer
- Euphrates

---

## 7. Roman Republic vs Roman Empire

**Type:** Binary Sort  
**Difficulty:** 3  
**Categories:**

- Roman Republic
- Roman Empire

**Cards:**

Roman Republic:

- Cicero
- Cato the Younger
- Punic Wars
- Senate power struggle

Roman Empire:

- Augustus
- Nero
- Hadrian
- Colosseum opening

**Note:** уровень сложнее, потому что часть объектов связана с переходным периодом. Лучше использовать после базовых исторических уровней.

---

## 8. Empires and Capitals

**Type:** Origin Sort  
**Difficulty:** 2  
**Categories:**

- Roman Empire
- Byzantine Empire
- Ottoman Empire
- British Empire

**Cards:**

Roman Empire:

- Rome
- Latin
- Legions

Byzantine Empire:

- Constantinople
- Greek Orthodox tradition
- Justinian

Ottoman Empire:

- Istanbul
- Janissaries
- Suleiman the Magnificent

British Empire:

- London
- Royal Navy
- India under the Raj

---

## 9. Medieval Roles

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Nobility
- Clergy
- Townspeople
- Peasants

**Cards:**

Nobility:

- Knight
- Baron
- Duke

Clergy:

- Monk
- Bishop
- Abbot

Townspeople:

- Merchant
- Guild artisan
- Apprentice

Peasants:

- Serf
- Tenant farmer
- Villager

---

## 10. Explorers by Region

**Type:** Origin / Route Sort  
**Difficulty:** 3  
**Categories:**

- Americas
- Sea route to India
- Pacific exploration
- Polar exploration

**Cards:**

Americas:

- Christopher Columbus
- Hernán Cortés
- Francisco Pizarro

Sea route to India:

- Vasco da Gama
- Bartolomeu Dias

Pacific exploration:

- Ferdinand Magellan
- James Cook

Polar exploration:

- Roald Amundsen
- Robert Falcon Scott

**Note:** формулировку лучше делать как «strongly associated with», иначе маршруты могут пересекаться.

---

# Pack 2: Geography Starter

## 11. Countries by Continent

**Type:** Multi-Bucket Sort  
**Difficulty:** 1  
**Categories:**

- Europe
- Asia
- Africa
- South America

**Cards:**

Europe:

- France
- Germany
- Serbia
- Italy

Asia:

- Japan
- India
- China
- Vietnam

Africa:

- Egypt
- Kenya
- Nigeria
- Morocco

South America:

- Brazil
- Argentina
- Chile
- Peru

---

## 12. Cities by Country

**Type:** Origin Sort  
**Difficulty:** 1  
**Categories:**

- Italy
- France
- Germany
- Japan

**Cards:**

Italy:

- Rome
- Milan
- Florence

France:

- Paris
- Lyon
- Marseille

Germany:

- Berlin
- Munich
- Hamburg

Japan:

- Tokyo
- Kyoto
- Osaka

---

## 13. European Regions

**Type:** Multi-Bucket Sort  
**Difficulty:** 2  
**Categories:**

- Scandinavia
- Balkans
- Baltic states
- Iberia

**Cards:**

Scandinavia:

- Norway
- Sweden
- Denmark

Balkans:

- Serbia
- Croatia
- Bulgaria
- Greece

Baltic states:

- Estonia
- Latvia
- Lithuania

Iberia:

- Spain
- Portugal

---

## 14. Capital Cities

**Type:** Origin Sort  
**Difficulty:** 2  
**Categories:**

- Serbia
- Hungary
- Romania
- Bulgaria

**Cards:**

Serbia:

- Belgrade

Hungary:

- Budapest

Romania:

- Bucharest

Bulgaria:

- Sofia

**Variant:** add distractor cities later: Novi Sad, Cluj-Napoca, Plovdiv, Debrecen.

---

## 15. Islands by Region

**Type:** Origin Sort  
**Difficulty:** 3  
**Categories:**

- Mediterranean
- Caribbean
- North Atlantic
- Indian Ocean

**Cards:**

Mediterranean:

- Sicily
- Sardinia
- Crete
- Cyprus

Caribbean:

- Cuba
- Jamaica
- Hispaniola
- Barbados

North Atlantic:

- Iceland
- Greenland
- Faroe Islands

Indian Ocean:

- Madagascar
- Sri Lanka
- Maldives
- Seychelles

---

## 16. Rivers by Continent

**Type:** Multi-Bucket Sort  
**Difficulty:** 2  
**Categories:**

- Europe
- Asia
- Africa
- South America

**Cards:**

Europe:

- Danube
- Rhine
- Volga

Asia:

- Yangtze
- Ganges
- Mekong

Africa:

- Nile
- Congo
- Niger

South America:

- Amazon
- Paraná
- Orinoco

---

## 17. Landlocked or Coastal

**Type:** Binary Sort  
**Difficulty:** 2  
**Categories:**

- Landlocked
- Has coastline

**Cards:**

Landlocked:

- Serbia
- Switzerland
- Hungary
- Mongolia

Has coastline:

- Greece
- Norway
- Brazil
- Japan

---

## 18. Mountain Ranges

**Type:** Origin Sort  
**Difficulty:** 3  
**Categories:**

- Europe
- Asia
- South America
- North America

**Cards:**

Europe:

- Alps
- Carpathians
- Pyrenees

Asia:

- Himalayas
- Altai
- Zagros

South America:

- Andes

North America:

- Rocky Mountains
- Appalachians
- Sierra Nevada

---

## 19. Seas and Oceans

**Type:** Multi-Bucket Sort  
**Difficulty:** 2  
**Categories:**

- Atlantic Ocean
- Pacific Ocean
- Indian Ocean
- Mediterranean region

**Cards:**

Atlantic Ocean:

- North Sea
- Caribbean Sea
- Baltic Sea

Pacific Ocean:

- Coral Sea
- Bering Sea
- Sea of Japan

Indian Ocean:

- Arabian Sea
- Bay of Bengal
- Andaman Sea

Mediterranean region:

- Adriatic Sea
- Aegean Sea
- Tyrrhenian Sea

---

## 20. Flags by Region

**Type:** Visual Sort  
**Difficulty:** 2  
**Categories:**

- Nordic
- Balkan
- Baltic
- Caucasus

**Cards:**

Nordic:

- Norway
- Sweden
- Denmark
- Finland

Balkan:

- Serbia
- Croatia
- Bulgaria
- Greece

Baltic:

- Estonia
- Latvia
- Lithuania

Caucasus:

- Georgia
- Armenia
- Azerbaijan

**Note:** в визуальной версии карточками должны быть флаги.

---

# Pack 3: Science Starter

## 21. Animals by Class

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Mammals
- Birds
- Reptiles
- Fish

**Cards:**

Mammals:

- Wolf
- Elephant
- Dolphin
- Bat

Birds:

- Eagle
- Penguin
- Ostrich
- Owl

Reptiles:

- Crocodile
- Snake
- Turtle
- Lizard

Fish:

- Salmon
- Shark
- Tuna
- Carp

---

## 22. Animal Diets

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Herbivore
- Carnivore
- Omnivore

**Cards:**

Herbivore:

- Cow
- Horse
- Rabbit
- Giraffe

Carnivore:

- Lion
- Wolf
- Eagle
- Shark

Omnivore:

- Bear
- Pig
- Human
- Crow

---

## 23. Planets by Type

**Type:** Attribute Sort  
**Difficulty:** 2  
**Categories:**

- Rocky planets
- Gas giants
- Ice giants

**Cards:**

Rocky planets:

- Mercury
- Venus
- Earth
- Mars

Gas giants:

- Jupiter
- Saturn

Ice giants:

- Uranus
- Neptune

---

## 24. Units of Measurement

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Length
- Mass
- Time
- Temperature

**Cards:**

Length:

- Meter
- Kilometer
- Inch
- Mile

Mass:

- Gram
- Kilogram
- Pound
- Ton

Time:

- Second
- Minute
- Hour
- Day

Temperature:

- Celsius
- Fahrenheit
- Kelvin

---

## 25. Human Body Systems

**Type:** Attribute Sort  
**Difficulty:** 2  
**Categories:**

- Nervous system
- Digestive system
- Respiratory system
- Circulatory system

**Cards:**

Nervous system:

- Brain
- Spinal cord
- Nerves

Digestive system:

- Stomach
- Intestine
- Liver

Respiratory system:

- Lungs
- Trachea
- Bronchi

Circulatory system:

- Heart
- Arteries
- Veins

---

## 26. Scientific Fields

**Type:** Origin Sort  
**Difficulty:** 1  
**Categories:**

- Physics
- Biology
- Chemistry
- Astronomy

**Cards:**

Physics:

- Gravity
- Motion
- Energy
- Electricity

Biology:

- Cell
- Evolution
- DNA
- Ecosystem

Chemistry:

- Atom
- Molecule
- Reaction
- Acid

Astronomy:

- Planet
- Star
- Galaxy
- Orbit

---

## 27. States of Matter

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Solid
- Liquid
- Gas

**Cards:**

Solid:

- Ice
- Stone
- Iron

Liquid:

- Water
- Oil
- Mercury

Gas:

- Oxygen
- Nitrogen
- Steam

**Note:** Mercury can be confusing because it is an element and also a planet. Use a small icon or explanation if needed.

---

## 28. Inventions by Domain

**Type:** Attribute Sort  
**Difficulty:** 2  
**Categories:**

- Communication
- Transport
- Medicine
- Computing

**Cards:**

Communication:

- Telephone
- Radio
- Printing press
- Telegraph

Transport:

- Steam locomotive
- Airplane
- Automobile
- Bicycle

Medicine:

- Vaccine
- Antibiotic
- X-ray
- Stethoscope

Computing:

- Microprocessor
- Keyboard
- Algorithm
- Operating system

---

## 29. Scientists by Field

**Type:** Origin Sort  
**Difficulty:** 2  
**Categories:**

- Physics
- Biology
- Chemistry
- Mathematics

**Cards:**

Physics:

- Isaac Newton
- Albert Einstein
- Galileo Galilei

Biology:

- Charles Darwin
- Gregor Mendel
- Louis Pasteur

Chemistry:

- Marie Curie
- Dmitri Mendeleev
- Antoine Lavoisier

Mathematics:

- Euclid
- Ada Lovelace
- Alan Turing

**Note:** некоторые фигуры междисциплинарны. Для MVP лучше использовать наиболее узнаваемую область.

---

## 30. Energy Sources

**Type:** Attribute Sort  
**Difficulty:** 2  
**Categories:**

- Fossil fuels
- Renewable
- Nuclear
- Human / animal power

**Cards:**

Fossil fuels:

- Coal
- Oil
- Natural gas

Renewable:

- Solar
- Wind
- Hydropower
- Geothermal

Nuclear:

- Uranium
- Nuclear fission

Human / animal power:

- Bicycle
- Horse cart
- Rowing

---

# Pack 4: Culture Starter

## 31. Writers by Country

**Type:** Origin Sort  
**Difficulty:** 1  
**Categories:**

- Russia
- France
- United Kingdom
- United States

**Cards:**

Russia:

- Leo Tolstoy
- Fyodor Dostoevsky
- Anton Chekhov

France:

- Victor Hugo
- Alexandre Dumas
- Molière

United Kingdom:

- William Shakespeare
- Jane Austen
- Charles Dickens

United States:

- Mark Twain
- Ernest Hemingway
- Edgar Allan Poe

---

## 32. Artists by Movement

**Type:** Origin Sort  
**Difficulty:** 2  
**Categories:**

- Renaissance
- Impressionism
- Cubism
- Surrealism

**Cards:**

Renaissance:

- Leonardo da Vinci
- Michelangelo
- Raphael

Impressionism:

- Claude Monet
- Pierre-Auguste Renoir
- Edgar Degas

Cubism:

- Pablo Picasso
- Georges Braque
- Juan Gris

Surrealism:

- Salvador Dalí
- René Magritte
- Max Ernst

---

## 33. Composers by Era

**Type:** Period Sort  
**Difficulty:** 3  
**Categories:**

- Baroque
- Classical
- Romantic
- 20th Century

**Cards:**

Baroque:

- Johann Sebastian Bach
- George Frideric Handel
- Antonio Vivaldi

Classical:

- Wolfgang Amadeus Mozart
- Joseph Haydn

Romantic:

- Frédéric Chopin
- Franz Liszt
- Richard Wagner
- Pyotr Ilyich Tchaikovsky

20th Century:

- Igor Stravinsky
- Dmitri Shostakovich
- Sergei Prokofiev

**Note:** Beethoven лучше не добавлять в простой уровень из-за переходного статуса между классицизмом и романтизмом.

---

## 34. Mythological Figures

**Type:** Origin Sort  
**Difficulty:** 1  
**Categories:**

- Greek
- Norse
- Egyptian
- Roman

**Cards:**

Greek:

- Zeus
- Athena
- Poseidon
- Hades

Norse:

- Odin
- Thor
- Loki
- Freyja

Egyptian:

- Ra
- Isis
- Osiris
- Anubis

Roman:

- Jupiter
- Mars
- Venus
- Neptune

---

## 35. Architectural Styles

**Type:** Attribute Sort  
**Difficulty:** 3  
**Categories:**

- Gothic
- Baroque
- Modernism
- Brutalism

**Cards:**

Gothic:

- Pointed arches
- Rib vaults
- Flying buttresses

Baroque:

- Dramatic ornament
- Curved forms
- Theatrical interiors

Modernism:

- Functionalism
- Minimal ornament
- Glass and steel

Brutalism:

- Raw concrete
- Massive forms
- Exposed structure

---

## 36. Literary Genres

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Fantasy
- Detective
- Science fiction
- Historical novel

**Cards:**

Fantasy:

- Magic
- Dragons
- Imaginary kingdoms

Detective:

- Clues
- Investigation
- Murder mystery

Science fiction:

- Space travel
- Robots
- Future technology

Historical novel:

- Past setting
- Real historical context
- Period detail

---

## 37. Philosophers by Period

**Type:** Period Sort  
**Difficulty:** 3  
**Categories:**

- Ancient
- Medieval
- Early Modern
- 19th–20th Century

**Cards:**

Ancient:

- Plato
- Aristotle
- Epicurus
- Zeno of Citium

Medieval:

- Augustine
- Thomas Aquinas
- Avicenna

Early Modern:

- René Descartes
- John Locke
- Baruch Spinoza
- Immanuel Kant

19th–20th Century:

- Friedrich Nietzsche
- Karl Marx
- Jean-Paul Sartre
- Hannah Arendt

**Note:** спорные границы периодов нужно фиксировать в объяснении.

---

## 38. Art Objects by Museum

**Type:** Origin Sort  
**Difficulty:** 4  
**Categories:**

- Louvre
- British Museum
- Uffizi
- Prado

**Cards:**

Louvre:

- Mona Lisa
- Venus de Milo
- Winged Victory of Samothrace

British Museum:

- Rosetta Stone
- Parthenon Marbles
- Sutton Hoo helmet

Uffizi:

- The Birth of Venus
- Primavera
- Annunciation by Leonardo

Prado:

- Las Meninas
- The Third of May 1808
- The Garden of Earthly Delights

**Note:** это хороший экспертный уровень, но перед публикацией обязательно проверить текущие экспозиции и формулировку «museum collection», а не «currently displayed».

---

## 39. Instruments by Family

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Strings
- Woodwinds
- Brass
- Percussion

**Cards:**

Strings:

- Violin
- Cello
- Guitar
- Harp

Woodwinds:

- Flute
- Clarinet
- Oboe
- Bassoon

Brass:

- Trumpet
- Trombone
- French horn
- Tuba

Percussion:

- Drum
- Cymbals
- Xylophone
- Timpani

---

## 40. Movie Genres

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Western
- Noir
- Musical
- Horror

**Cards:**

Western:

- Saloon
- Sheriff
- Frontier
- Duel

Noir:

- Detective
- Femme fatale
- Shadows
- Crime

Musical:

- Songs
- Dance numbers
- Stage performance

Horror:

- Monster
- Haunted house
- Fear
- Survival

---

# Pack 5: Pop Culture / Games Starter

## 41. Fictional Universes

**Type:** Origin Sort  
**Difficulty:** 1  
**Categories:**

- Star Wars
- Harry Potter
- The Lord of the Rings
- Marvel

**Cards:**

Star Wars:

- Darth Vader
- Jedi
- Tatooine
- Millennium Falcon

Harry Potter:

- Hogwarts
- Dumbledore
- Quidditch
- Voldemort

The Lord of the Rings:

- Frodo
- Gandalf
- Mordor
- Rivendell

Marvel:

- Spider-Man
- Iron Man
- Wakanda
- Avengers

---

## 42. Game Genres

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- RPG
- Strategy
- Shooter
- Puzzle

**Cards:**

RPG:

- Character levels
- Quests
- Inventory
- Dialogue choices

Strategy:

- Resource management
- Base building
- Tactical planning
- Units

Shooter:

- Aiming
- Weapons
- Reloading
- Cover

Puzzle:

- Logic
- Blocks
- Patterns
- Solutions

---

## 43. Board Game Mechanics

**Type:** Attribute Sort  
**Difficulty:** 2  
**Categories:**

- Deck-building
- Worker placement
- Area control
- Cooperative

**Cards:**

Deck-building:

- Buy cards
- Improve deck
- Draw pile

Worker placement:

- Place workers
- Limited action spaces
- Resource collection

Area control:

- Control regions
- Majority scoring
- Map presence

Cooperative:

- Shared goal
- Team decisions
- Win or lose together

---

## 44. Fantasy Creatures by Origin

**Type:** Origin Sort  
**Difficulty:** 2  
**Categories:**

- Greek myth
- Norse myth
- Slavic folklore
- Modern fantasy

**Cards:**

Greek myth:

- Minotaur
- Hydra
- Cyclops

Norse myth:

- Jötunn
- Valkyrie
- Draugr

Slavic folklore:

- Baba Yaga
- Leshy
- Domovoi

Modern fantasy:

- Orc
- Halfling
- Dark elf

**Note:** некоторые существа имеют сложную историю. Для простого уровня лучше использовать максимально узнаваемые ассоциации.

---

## 45. Superhero Teams

**Type:** Origin Sort  
**Difficulty:** 2  
**Categories:**

- Avengers
- X-Men
- Justice League
- Fantastic Four

**Cards:**

Avengers:

- Iron Man
- Thor
- Captain America
- Hulk

X-Men:

- Wolverine
- Cyclops
- Storm
- Jean Grey

Justice League:

- Superman
- Batman
- Wonder Woman
- Flash

Fantastic Four:

- Mister Fantastic
- Invisible Woman
- Human Torch
- Thing

---

# Pack 6: Mixed Clever Levels

## 46. Things That Fly

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Animals
- Vehicles
- Natural objects
- Fictional / mythical

**Cards:**

Animals:

- Eagle
- Bat
- Butterfly

Vehicles:

- Airplane
- Helicopter
- Hot-air balloon

Natural objects:

- Seed
- Ash
- Snowflake

Fictional / mythical:

- Dragon
- Flying carpet
- Pegasus

---

## 47. Made of Mostly

**Type:** Attribute Sort  
**Difficulty:** 2  
**Categories:**

- Wood
- Metal
- Stone
- Glass

**Cards:**

Wood:

- Chair
- Violin
- Barrel

Metal:

- Sword
- Spoon
- Bicycle frame

Stone:

- Statue
- Castle wall
- Millstone

Glass:

- Window
- Bottle
- Lens

**Note:** «mostly» нужно оставить в названии, потому что некоторые предметы могут иметь детали из разных материалов.

---

## 48. Before / After Printing Press

**Type:** Binary Period Sort  
**Difficulty:** 2  
**Categories:**

- Before Gutenberg
- After Gutenberg

**Cards:**

Before Gutenberg:

- Manuscript copying
- Illuminated manuscript
- Scriptorium
- Clay tablet

After Gutenberg:

- Printed book
- Newspaper
- Pamphlet culture
- Mass literacy

**Note:** уровень скорее концептуальный, не про конкретные даты карточек.

---

## 49. Tool, Weapon, Instrument, Container

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Tool
- Weapon
- Musical instrument
- Container

**Cards:**

Tool:

- Hammer
- Saw
- Needle

Weapon:

- Sword
- Bow
- Spear

Musical instrument:

- Drum
- Flute
- Violin

Container:

- Bottle
- Chest
- Basket

---

## 50. Myth, History, Science, Fiction

**Type:** Multi-Bucket Sort  
**Difficulty:** 2  
**Categories:**

- Myth
- History
- Science
- Fiction

**Cards:**

Myth:

- Zeus
- Ragnarok
- Minotaur

History:

- Julius Caesar
- French Revolution
- Silk Road

Science:

- Gravity
- Evolution
- Atom

Fiction:

- Sherlock Holmes
- Hogwarts
- Darth Vader

---

## 51. Human-Made or Natural

**Type:** Binary Sort  
**Difficulty:** 1  
**Categories:**

- Human-made
- Natural

**Cards:**

Human-made:

- Bridge
- Smartphone
- Cathedral
- Road

Natural:

- Mountain
- River
- Volcano
- Forest

---

## 52. Fast, Slow, Still

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Fast movement
- Slow movement
- Mostly still

**Cards:**

Fast movement:

- Falcon
- Racing car
- Bullet train

Slow movement:

- Snail
- Glacier
- Tortoise

Mostly still:

- Mountain
- Statue
- Tree

**Note:** игровой, не научный уровень. Категории должны быть поданы как casual logic.

---

## 53. Can Be Eaten / Cannot Be Eaten

**Type:** Binary Sort  
**Difficulty:** 1  
**Categories:**

- Food
- Not food

**Cards:**

Food:

- Apple
- Bread
- Cheese
- Rice

Not food:

- Stone
- Candle
- Book
- Shoe

**Note:** это обучающий уровень для самой механики, почти туториал.

---

## 54. Living / Non-Living / Once Living

**Type:** Multi-Bucket Sort  
**Difficulty:** 2  
**Categories:**

- Living
- Non-living
- Once living

**Cards:**

Living:

- Cat
- Tree
- Mushroom

Non-living:

- Rock
- Water
- Metal spoon

Once living:

- Wooden table
- Leather shoe
- Paper book

**Note:** интересный уровень, потому что игроку нужно подумать.

---

## 55. Real Place / Fictional Place

**Type:** Binary Sort  
**Difficulty:** 1  
**Categories:**

- Real place
- Fictional place

**Cards:**

Real place:

- Rome
- Tokyo
- Cairo
- Paris

Fictional place:

- Mordor
- Hogwarts
- Gotham City
- Narnia

---

## 56. Event, Person, Place, Object

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Event
- Person
- Place
- Object

**Cards:**

Event:

- Moon landing
- French Revolution
- Battle of Waterloo

Person:

- Cleopatra
- Einstein
- Shakespeare

Place:

- Sahara
- Rome
- Himalayas

Object:

- Compass
- Telescope
- Crown

---

## 57. Cause, Tool, Result

**Type:** Concept Sort  
**Difficulty:** 3  
**Categories:**

- Cause
- Tool
- Result

**Cards:**

Cause:

- Need for navigation
- Desire to communicate faster
- Food shortage

Tool:

- Compass
- Telegraph
- Irrigation

Result:

- Sea exploration
- Long-distance messages
- Larger harvests

**Note:** это уже более абстрактный тип. Для MVP лучше использовать не раньше середины.

---

## 58. Small, Medium, Large

**Type:** Relative Attribute Sort  
**Difficulty:** 1  
**Categories:**

- Small
- Medium
- Large

**Cards:**

Small:

- Ant
- Coin
- Needle

Medium:

- Cat
- Chair
- Bicycle

Large:

- Elephant
- House
- Airplane

**Note:** хороший детский/туториальный уровень, но не должен доминировать в игре.

---

## 59. Ancient Tools

**Type:** Attribute Sort  
**Difficulty:** 3  
**Categories:**

- Navigation
- Writing
- Farming
- Warfare

**Cards:**

Navigation:

- Astrolabe
- Compass
- Sextant

Writing:

- Stylus
- Papyrus
- Wax tablet

Farming:

- Plough
- Sickle
- Irrigation canal

Warfare:

- Spear
- Shield
- Catapult

---

## 60. Knowledge Domains

**Type:** Attribute Sort  
**Difficulty:** 1  
**Categories:**

- History
- Geography
- Biology
- Art

**Cards:**

History:

- Empire
- Revolution
- King

Geography:

- River
- Mountain
- Country

Biology:

- Cell
- Animal
- Evolution

Art:

- Painting
- Sculpture
- Composition

---

## 6. Рекомендованные 25 уровней для первого прототипа

Если нужно быстро собрать MVP, взять эти уровни:

1. World War II Sides
2. World War I Sides
3. Rulers by Fate
4. Historical Figures by Era
5. Ancient Civilizations
6. Countries by Continent
7. Cities by Country
8. European Regions
9. Landlocked or Coastal
10. Flags by Region
11. Animals by Class
12. Animal Diets
13. Planets by Type
14. Units of Measurement
15. Scientific Fields
16. Writers by Country
17. Artists by Movement
18. Mythological Figures
19. Instruments by Family
20. Fictional Universes
21. Game Genres
22. Things That Fly
23. Human-Made or Natural
24. Living / Non-Living / Once Living
25. Event, Person, Place, Object

Эти уровни показывают ширину механики и не требуют сложной визуальной базы.

---

## 7. Рекомендованный набор для самого первого playtest

Для первого ручного теста лучше взять не 25, а 8 уровней:

1. Can Be Eaten / Cannot Be Eaten  
2. Animals by Class  
3. Countries by Continent  
4. World War II Sides  
5. Cities by Country  
6. Mythological Figures  
7. Rulers by Fate  
8. Living / Non-Living / Once Living  

Так можно проверить:

- понятна ли механика;
- удобно ли таскать карточки;
- не раздражают ли ошибки;
- насколько сложность растёт;
- хочется ли пройти следующий уровень.

---

## 8. Контентный QA-чеклист

Перед добавлением уровня нужно проверить:

- [ ] Уровень имеет понятную тему.
- [ ] Категории не пересекаются.
- [ ] У каждой карточки один правильный ответ.
- [ ] Нет карточек с очевидно спорной классификацией.
- [ ] Если спорность неизбежна, в названии уровня задан контекст.
- [ ] Все карточки примерно одного типа: страны, люди, события, понятия и т.д.
- [ ] Уровень не требует слишком длинного чтения.
- [ ] Названия карточек короткие.
- [ ] Объяснения не длиннее 1–2 предложений.
- [ ] Уровень соответствует заявленной сложности.
- [ ] Уровень можно пройти на мобильном экране без мелких элементов.
- [ ] Факты проверены перед публикацией.

---

## 9. Формат данных для прототипа

Пример одного уровня в JS/JSON:

```js
{
  id: "animals_by_class",
  packId: "science_starter",
  title: "Animals by Class",
  subtitle: "Sort animals into biological classes.",
  difficulty: 1,
  type: "attribute_sort",
  categories: [
    { id: "mammals", title: "Mammals" },
    { id: "birds", title: "Birds" },
    { id: "reptiles", title: "Reptiles" },
    { id: "fish", title: "Fish" }
  ],
  cards: [
    {
      id: "wolf",
      title: "Wolf",
      correctCategoryId: "mammals",
      explanation: "A wolf is a mammal."
    },
    {
      id: "eagle",
      title: "Eagle",
      correctCategoryId: "birds",
      explanation: "An eagle is a bird."
    },
    {
      id: "crocodile",
      title: "Crocodile",
      correctCategoryId: "reptiles",
      explanation: "A crocodile is a reptile."
    },
    {
      id: "salmon",
      title: "Salmon",
      correctCategoryId: "fish",
      explanation: "A salmon is a fish."
    }
  ]
}
```

---

## 10. Что добавить позже

После первого прототипа можно расширять базу:

### История

- династии;
- войны;
- империи;
- религии и реформы;
- эпохи искусства;
- исторические документы.

### География

- флаги;
- столицы;
- реки;
- горы;
- острова;
- регионы;
- языки.

### Наука

- физика;
- химия;
- биология;
- астрономия;
- медицина;
- математика.

### Культура

- музыка;
- архитектура;
- живопись;
- литература;
- философия;
- кино.

### Специальные игровые паки

- «Tricky but fair»;
- «History nerd pack»;
- «Flags master»;
- «Ancient world»;
- «Medieval life»;
- «Science basics»;
- «Mythology starter».

---

## 11. Контентная стратегия

На старте Sortwise не должен пытаться быть «всем знанием мира».

Лучший подход:

1. Сделать 25 честных уровней.
2. Проверить механику.
3. Найти самые приятные типы сортировки.
4. Усилить лучшие паки.
5. Только потом масштабировать контент.

Вероятно, самые сильные направления для игры:

- флаги и страны;
- история;
- правители и судьбы;
- животные и наука;
- культура и мифология;
- визуальные классификации.

---

## 12. Ключевая контентная идея

Sortwise должен ощущаться не как тест, а как наведение порядка.

Игрок получает маленький хаос из карточек и превращает его в структуру.

Это и есть удовольствие:

> Было перемешано.  
> Я понял принцип.  
> Я разложил.  
> Теперь всё на месте.
