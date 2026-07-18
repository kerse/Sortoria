const ID_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const PACK_ID = "first_playtest";
const LEVEL_TYPES = new Set([
  "binary_sort",
  "multi_bucket_sort",
  "attribute_sort",
  "origin_sort",
  "fate_outcome_sort",
]);
const LEVEL_KEYS = ["id", "packId", "order", "title", "subtitle", "difficulty", "type", "categories", "cards", "completionText"];
const CATEGORY_KEYS = ["id", "title"];
const CARD_KEYS = ["id", "title", "shortTitle", "correctCategoryId", "explanation", "image", "shape"];
const CARD_SHAPES = new Set(["rectangle", "flag", "portrait", "circle", "cutout"]);
const IMAGE_KINDS = new Set(["sprite", "file"]);

function card(id, title, correctCategoryId, explanation, presentation = {}) {
  return {
    id,
    title,
    shortTitle: title,
    correctCategoryId,
    explanation,
    image: presentation.image ?? null,
    shape: presentation.shape ?? "rectangle",
  };
}

function rulerPortrait(spriteIndex) {
  return {
    kind: "sprite",
    src: "./assets/cards/rulers-portrait-atlas.webp",
    alt: "Painted historical portrait",
    spriteIndex,
    maskSrc: null,
  };
}

const levelData = [
  {
    id: "edible_or_not",
    packId: PACK_ID,
    order: 1,
    title: "Can Be Eaten / Cannot Be Eaten",
    subtitle: "Sort everyday things into food and not food.",
    difficulty: 1,
    type: "binary_sort",
    categories: [
      { id: "food", title: "Food" },
      { id: "not_food", title: "Not food" },
    ],
    cards: [
      card("apple", "Apple", "food", "An apple is an edible fruit."),
      card("bread", "Bread", "food", "Bread is prepared as food."),
      card("cheese", "Cheese", "food", "Cheese is a food made from milk."),
      card("rice", "Rice", "food", "Rice is an edible cereal grain."),
      card("stone", "Stone", "not_food", "A stone is a mineral object, not food."),
      card("candle", "Candle", "not_food", "A candle is made to provide light, not to be eaten."),
      card("book", "Book", "not_food", "A book is an object for reading, not food."),
      card("shoe", "Shoe", "not_food", "A shoe is worn on a foot, not eaten."),
    ],
    completionText: "Food nourishes us; the other objects have different jobs.",
  },
  {
    id: "animals_by_class",
    packId: PACK_ID,
    order: 2,
    title: "Animals by Class",
    subtitle: "Sort animals into biological classes.",
    difficulty: 1,
    type: "attribute_sort",
    categories: [
      { id: "mammals", title: "Mammals" },
      { id: "birds", title: "Birds" },
      { id: "reptiles", title: "Reptiles" },
      { id: "fish", title: "Fish" },
    ],
    cards: [
      card("wolf", "Wolf", "mammals", "A wolf is a mammal."),
      card("elephant", "Elephant", "mammals", "An elephant is a mammal."),
      card("dolphin", "Dolphin", "mammals", "A dolphin breathes air and is a mammal."),
      card("bat", "Bat", "mammals", "A bat is a flying mammal."),
      card("eagle", "Eagle", "birds", "An eagle is a bird."),
      card("penguin", "Penguin", "birds", "A penguin is a flightless bird."),
      card("ostrich", "Ostrich", "birds", "An ostrich is a flightless bird."),
      card("owl", "Owl", "birds", "An owl is a bird."),
      card("crocodile", "Crocodile", "reptiles", "A crocodile is a reptile."),
      card("snake", "Snake", "reptiles", "A snake is a reptile."),
      card("turtle", "Turtle", "reptiles", "A turtle is a reptile."),
      card("lizard", "Lizard", "reptiles", "A lizard is a reptile."),
      card("salmon", "Salmon", "fish", "A salmon is a fish."),
      card("shark", "Shark", "fish", "A shark is a cartilaginous fish."),
      card("tuna", "Tuna", "fish", "A tuna is a fish."),
      card("carp", "Carp", "fish", "A carp is a freshwater fish."),
    ],
    completionText: "Shared traits place each animal in a biological class.",
  },
  {
    id: "countries_by_continent",
    packId: PACK_ID,
    order: 3,
    title: "Countries by Continent",
    subtitle: "Place each country on its continent.",
    difficulty: 1,
    type: "multi_bucket_sort",
    categories: [
      { id: "europe", title: "Europe" },
      { id: "asia", title: "Asia" },
      { id: "africa", title: "Africa" },
      { id: "south_america", title: "South America" },
    ],
    cards: [
      card("france", "France", "europe", "France is in Europe.", { shape: "flag" }),
      card("germany", "Germany", "europe", "Germany is in Europe.", { shape: "flag" }),
      card("serbia", "Serbia", "europe", "Serbia is in Europe.", { shape: "flag" }),
      card("italy", "Italy", "europe", "Italy is in Europe.", { shape: "flag" }),
      card("japan", "Japan", "asia", "Japan is in Asia.", { shape: "flag" }),
      card("india", "India", "asia", "India is in Asia.", { shape: "flag" }),
      card("china", "China", "asia", "China is in Asia.", { shape: "flag" }),
      card("vietnam", "Vietnam", "asia", "Vietnam is in Asia.", { shape: "flag" }),
      card("egypt", "Egypt", "africa", "Egypt is in Africa.", { shape: "flag" }),
      card("kenya", "Kenya", "africa", "Kenya is in Africa.", { shape: "flag" }),
      card("nigeria", "Nigeria", "africa", "Nigeria is in Africa.", { shape: "flag" }),
      card("morocco", "Morocco", "africa", "Morocco is in Africa.", { shape: "flag" }),
      card("brazil", "Brazil", "south_america", "Brazil is in South America.", { shape: "flag" }),
      card("argentina", "Argentina", "south_america", "Argentina is in South America.", { shape: "flag" }),
      card("chile", "Chile", "south_america", "Chile is in South America.", { shape: "flag" }),
      card("peru", "Peru", "south_america", "Peru is in South America.", { shape: "flag" }),
    ],
    completionText: "Continents group countries into the world's largest regions.",
  },
  {
    id: "world_war_ii_sides",
    packId: PACK_ID,
    order: 4,
    title: "World War II Sides",
    subtitle: "Sort countries by their broad wartime alignment.",
    difficulty: 2,
    type: "multi_bucket_sort",
    categories: [
      { id: "allies", title: "Allies" },
      { id: "axis", title: "Axis" },
      { id: "neutral", title: "Neutral" },
    ],
    cards: [
      card("united_states", "United States", "allies", "The United States joined the Allies in 1941."),
      card("united_kingdom", "United Kingdom", "allies", "The United Kingdom was a leading Allied power."),
      card("soviet_union", "Soviet Union", "allies", "The Soviet Union fought with the Allies from 1941."),
      card("china", "China", "allies", "China was one of the major Allied powers."),
      card("france", "France", "allies", "Free France continued the Allied fight after 1940."),
      card("germany", "Germany", "axis", "Nazi Germany was the leading European Axis power."),
      card("italy", "Italy", "axis", "Fascist Italy entered the war as an Axis power."),
      card("japan", "Japan", "axis", "Imperial Japan was a major Axis power."),
      card("switzerland", "Switzerland", "neutral", "Switzerland maintained neutrality during the war."),
      card("sweden", "Sweden", "neutral", "Sweden was officially neutral during the war."),
      card("spain", "Spain", "neutral", "Spain remained officially non-belligerent and neutral."),
      card("portugal", "Portugal", "neutral", "Portugal remained officially neutral during the war."),
    ],
    completionText: "This level uses each country's broad alignment during World War II.",
  },
  {
    id: "cities_by_country",
    packId: PACK_ID,
    order: 5,
    title: "Cities by Country",
    subtitle: "Match each city to its country.",
    difficulty: 1,
    type: "origin_sort",
    categories: [
      { id: "italy", title: "Italy" },
      { id: "france", title: "France" },
      { id: "germany", title: "Germany" },
      { id: "japan", title: "Japan" },
    ],
    cards: [
      card("rome", "Rome", "italy", "Rome is a city in Italy."),
      card("milan", "Milan", "italy", "Milan is a city in Italy."),
      card("florence", "Florence", "italy", "Florence is a city in Italy."),
      card("paris", "Paris", "france", "Paris is a city in France."),
      card("lyon", "Lyon", "france", "Lyon is a city in France."),
      card("marseille", "Marseille", "france", "Marseille is a city in France."),
      card("berlin", "Berlin", "germany", "Berlin is a city in Germany."),
      card("munich", "Munich", "germany", "Munich is a city in Germany."),
      card("hamburg", "Hamburg", "germany", "Hamburg is a city in Germany."),
      card("tokyo", "Tokyo", "japan", "Tokyo is a city in Japan."),
      card("kyoto", "Kyoto", "japan", "Kyoto is a city in Japan."),
      card("osaka", "Osaka", "japan", "Osaka is a city in Japan."),
    ],
    completionText: "A city's country is part of its geographic identity.",
  },
  {
    id: "mythological_figures",
    packId: PACK_ID,
    order: 6,
    title: "Mythological Figures",
    subtitle: "Sort figures by their mythological tradition.",
    difficulty: 1,
    type: "origin_sort",
    categories: [
      { id: "greek", title: "Greek" },
      { id: "norse", title: "Norse" },
      { id: "egyptian", title: "Egyptian" },
      { id: "roman", title: "Roman" },
    ],
    cards: [
      card("zeus", "Zeus", "greek", "Zeus is a principal god in Greek mythology."),
      card("athena", "Athena", "greek", "Athena is a goddess in Greek mythology."),
      card("poseidon", "Poseidon", "greek", "Poseidon is a god in Greek mythology."),
      card("hades", "Hades", "greek", "Hades is a god in Greek mythology."),
      card("odin", "Odin", "norse", "Odin is a principal god in Norse mythology."),
      card("thor", "Thor", "norse", "Thor is a god in Norse mythology."),
      card("loki", "Loki", "norse", "Loki is a figure in Norse mythology."),
      card("freyja", "Freyja", "norse", "Freyja is a goddess in Norse mythology."),
      card("ra", "Ra", "egyptian", "Ra is a sun god in Egyptian mythology."),
      card("isis", "Isis", "egyptian", "Isis is a goddess in Egyptian mythology."),
      card("osiris", "Osiris", "egyptian", "Osiris is a god in Egyptian mythology."),
      card("anubis", "Anubis", "egyptian", "Anubis is a god in Egyptian mythology."),
      card("jupiter", "Jupiter", "roman", "Jupiter is a principal god in Roman mythology."),
      card("mars", "Mars", "roman", "Mars is a god in Roman mythology."),
      card("venus", "Venus", "roman", "Venus is a goddess in Roman mythology."),
      card("neptune", "Neptune", "roman", "Neptune is a god in Roman mythology."),
    ],
    completionText: "Cultures told distinct stories through their mythological figures.",
  },
  {
    id: "rulers_by_fate",
    packId: PACK_ID,
    order: 7,
    title: "Rulers by Fate",
    subtitle: "Sort rulers by how their rule or life ended.",
    difficulty: 3,
    type: "fate_outcome_sort",
    categories: [
      { id: "executed", title: "Executed" },
      { id: "assassinated", title: "Assassinated" },
      { id: "killed_in_battle", title: "Killed in battle" },
      { id: "deposed_or_exiled", title: "Deposed / Exiled" },
    ],
    cards: [
      card("louis_xvi", "Louis XVI", "executed", "Louis XVI was executed by guillotine in 1793.", { shape: "portrait", image: rulerPortrait(0) }),
      card("charles_i_of_england", "Charles I of England", "executed", "Charles I was tried and executed in 1649.", { shape: "portrait", image: rulerPortrait(1) }),
      card("nicholas_ii", "Nicholas II", "executed", "Nicholas II was executed with his family in 1918.", { shape: "portrait", image: rulerPortrait(2) }),
      card("mary_queen_of_scots", "Mary, Queen of Scots", "executed", "Mary, Queen of Scots was executed in 1587.", { shape: "portrait", image: rulerPortrait(3) }),
      card("julius_caesar", "Julius Caesar", "assassinated", "Julius Caesar was assassinated in 44 BCE.", { shape: "portrait", image: rulerPortrait(4) }),
      card("caligula", "Caligula", "assassinated", "Caligula was assassinated by members of the Praetorian Guard.", { shape: "portrait", image: rulerPortrait(5) }),
      card("alexander_ii_of_russia", "Alexander II of Russia", "assassinated", "Alexander II was killed in an assassination in 1881.", { shape: "portrait", image: rulerPortrait(6) }),
      card("abraham_lincoln", "Abraham Lincoln", "assassinated", "Abraham Lincoln was assassinated in 1865.", { shape: "portrait", image: rulerPortrait(7) }),
      card("richard_iii", "Richard III", "killed_in_battle", "Richard III was killed at the Battle of Bosworth Field.", { shape: "portrait", image: rulerPortrait(8) }),
      card("harold_godwinson", "Harold Godwinson", "killed_in_battle", "Harold Godwinson died at the Battle of Hastings.", { shape: "portrait", image: rulerPortrait(9) }),
      card("gustavus_adolphus", "Gustavus Adolphus", "killed_in_battle", "Gustavus Adolphus was killed at the Battle of Lützen.", { shape: "portrait", image: rulerPortrait(10) }),
      card("constantine_xi", "Constantine XI", "killed_in_battle", "Constantine XI died fighting during the fall of Constantinople.", { shape: "portrait", image: rulerPortrait(11) }),
      card("napoleon_i", "Napoleon I", "deposed_or_exiled", "Napoleon I was deposed and exiled.", { shape: "portrait", image: rulerPortrait(12) }),
      card("romulus_augustulus", "Romulus Augustulus", "deposed_or_exiled", "Romulus Augustulus was deposed in 476.", { shape: "portrait", image: rulerPortrait(13) }),
      card("muhammad_reza_pahlavi", "Muhammad Reza Pahlavi", "deposed_or_exiled", "Muhammad Reza Pahlavi left Iran and lived in exile.", { shape: "portrait", image: rulerPortrait(14) }),
      card("kaiser_wilhelm_ii", "Kaiser Wilhelm II", "deposed_or_exiled", "Wilhelm II abdicated and went into exile in 1918.", { shape: "portrait", image: rulerPortrait(15) }),
    ],
    completionText: "Political rule has ended through execution, assassination, battle, and exile.",
  },
  {
    id: "living_status",
    packId: PACK_ID,
    order: 8,
    title: "Living / Non-Living / Once Living",
    subtitle: "Sort things by their relationship to life.",
    difficulty: 2,
    type: "multi_bucket_sort",
    categories: [
      { id: "living", title: "Living" },
      { id: "non_living", title: "Non-living" },
      { id: "once_living", title: "Once living" },
    ],
    cards: [
      card("cat", "Cat", "living", "A cat is a living animal."),
      card("tree", "Tree", "living", "A tree is a living organism."),
      card("mushroom", "Mushroom", "living", "A mushroom is the fruiting body of a living fungus."),
      card("rock", "Rock", "non_living", "A rock was never alive."),
      card("water", "Water", "non_living", "Water is non-living."),
      card("metal_spoon", "Metal spoon", "non_living", "Metal is non-living and was never an organism."),
      card("wooden_table", "Wooden table", "once_living", "A wooden table is made from trees that were once living."),
      card("leather_shoe", "Leather shoe", "once_living", "Leather comes from animal hide that was once living."),
      card("paper_book", "Paper book", "once_living", "Paper is made from plant material that was once living."),
    ],
    completionText: "Some objects are alive now, some never lived, and some came from living material.",
  },
];

function assert(condition, message) {
  if (!condition) throw new Error(`Invalid level data: ${message}`);
}

function assertId(id, label) {
  assert(typeof id === "string" && ID_PATTERN.test(id), `${label} must be a snake_case id`);
}

function assertExactKeys(value, expectedKeys, label) {
  const actualKeys = Object.keys(value).sort();
  const sortedExpected = [...expectedKeys].sort();
  assert(
    actualKeys.length === sortedExpected.length && actualKeys.every((key, index) => key === sortedExpected[index]),
    `${label} must contain exactly: ${sortedExpected.join(", ")}`,
  );
}

function sentenceCount(text) {
  return (text.match(/[.!?]+(?=\s|$)/g) ?? []).length;
}

export function validateLevels(levels) {
  assert(Array.isArray(levels) && levels.length === 8, "the first playtest must contain exactly eight levels");
  const levelIds = new Set();
  const orders = new Set();

  for (const level of levels) {
    assert(level && typeof level === "object" && !Array.isArray(level), "each level must be an object");
    assertExactKeys(level, LEVEL_KEYS, `${level.id ?? "unknown level"}`);
    assertId(level.id, "level.id");
    assert(!levelIds.has(level.id), `duplicate level id ${level.id}`);
    levelIds.add(level.id);
    assert(Number.isInteger(level.order) && level.order >= 1, `${level.id} has an invalid order`);
    assert(!orders.has(level.order), `duplicate order ${level.order}`);
    orders.add(level.order);
    assert(level.packId === PACK_ID, `${level.id} has an unexpected packId`);
    assert(typeof level.title === "string" && level.title.trim(), `${level.id} needs a title`);
    assert(typeof level.subtitle === "string" && level.subtitle.trim(), `${level.id} needs a subtitle`);
    assert(typeof level.completionText === "string" && level.completionText.trim(), `${level.id} needs completionText`);
    assert(Number.isInteger(level.difficulty) && level.difficulty >= 1 && level.difficulty <= 5, `${level.id} has invalid difficulty`);
    assert(LEVEL_TYPES.has(level.type), `${level.id} has invalid type`);
    assert(Array.isArray(level.categories) && level.categories.length >= 2 && level.categories.length <= 4, `${level.id} needs 2–4 categories`);
    assert(Array.isArray(level.cards) && level.cards.length > 0, `${level.id} needs cards`);

    const categoryIds = new Set();
    for (const category of level.categories) {
      assert(category && typeof category === "object" && !Array.isArray(category), `${level.id} category must be an object`);
      assertExactKeys(category, CATEGORY_KEYS, `${level.id} category`);
      assertId(category.id, `${level.id} category.id`);
      assert(!categoryIds.has(category.id), `${level.id} has duplicate category ${category.id}`);
      categoryIds.add(category.id);
      assert(typeof category.title === "string" && category.title.trim(), `${level.id}/${category.id} needs a title`);
    }

    const cardIds = new Set();
    const categoryCounts = new Map([...categoryIds].map((id) => [id, 0]));
    for (const item of level.cards) {
      assert(item && typeof item === "object" && !Array.isArray(item), `${level.id} card must be an object`);
      assertExactKeys(item, CARD_KEYS, `${level.id} card`);
      assertId(item.id, `${level.id} card.id`);
      assert(!cardIds.has(item.id), `${level.id} has duplicate card ${item.id}`);
      cardIds.add(item.id);
      assert(categoryIds.has(item.correctCategoryId), `${level.id}/${item.id} points to a missing category`);
      assert(typeof item.title === "string" && item.title.trim(), `${level.id}/${item.id} needs a title`);
      assert(typeof item.shortTitle === "string" && item.shortTitle.trim(), `${level.id}/${item.id} needs a shortTitle`);
      assert(typeof item.explanation === "string" && item.explanation.trim(), `${level.id}/${item.id} needs an explanation`);
      assert(sentenceCount(item.explanation) >= 1 && sentenceCount(item.explanation) <= 2, `${level.id}/${item.id} explanation must contain 1–2 sentences`);
      assert(CARD_SHAPES.has(item.shape), `${level.id}/${item.id} has an unsupported card shape`);
      if (item.image !== null) {
        assert(item.image && typeof item.image === "object" && !Array.isArray(item.image), `${level.id}/${item.id} image must be an object or null`);
        assertExactKeys(item.image, ["kind", "src", "alt", "spriteIndex", "maskSrc"], `${level.id}/${item.id} image`);
        assert(IMAGE_KINDS.has(item.image.kind), `${level.id}/${item.id} has an unsupported image kind`);
        assert(typeof item.image.src === "string" && item.image.src.startsWith("./assets/"), `${level.id}/${item.id} image needs a local asset path`);
        assert(typeof item.image.alt === "string" && item.image.alt.trim(), `${level.id}/${item.id} image needs alt text`);
        assert(item.image.kind !== "sprite" || (Number.isInteger(item.image.spriteIndex) && item.image.spriteIndex >= 0 && item.image.spriteIndex < 16), `${level.id}/${item.id} has an invalid sprite index`);
        assert(item.image.kind !== "file" || item.image.spriteIndex === null, `${level.id}/${item.id} standalone image cannot have a sprite index`);
        assert(item.image.maskSrc === null || (typeof item.image.maskSrc === "string" && item.image.maskSrc.startsWith("./assets/")), `${level.id}/${item.id} mask needs a local asset path or null`);
      }
      assert(item.shape !== "portrait" || item.image !== null, `${level.id}/${item.id} portrait needs an image`);
      categoryCounts.set(item.correctCategoryId, categoryCounts.get(item.correctCategoryId) + 1);
    }

    for (const [categoryId, count] of categoryCounts) {
      assert(count > 0, `${level.id}/${categoryId} has no cards`);
    }
  }

  assert([...orders].sort((a, b) => a - b).every((order, index) => order === index + 1), "orders must be contiguous from 1 to 8");
  return true;
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const nested of Object.values(value)) deepFreeze(nested);
  return value;
}

validateLevels(levelData);
export const LEVELS = deepFreeze([...levelData].sort((a, b) => a.order - b.order));

export function getLevelById(levelId) {
  return LEVELS.find((level) => level.id === levelId) ?? null;
}

export function getShuffledCards(levelOrId, random = Math.random) {
  const level = typeof levelOrId === "string" ? getLevelById(levelOrId) : levelOrId;
  if (!level || !LEVELS.includes(level)) throw new Error("Cannot shuffle cards for an unknown level");
  if (typeof random !== "function") throw new TypeError("random must be a function");

  const shuffled = level.cards.map((item) => ({ ...item }));
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}
