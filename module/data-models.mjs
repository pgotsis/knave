const { TypeDataModel } = foundry.abstract;
const { BooleanField, HTMLField, NumberField, SchemaField, StringField } = foundry.data.fields;

const number = initial => new NumberField({ initial, nullable: false });
const text = (initial = "") => new StringField({ initial, nullable: false });
const range = (value, min, max) => new SchemaField({
  value: number(value),
  min: number(min),
  max: number(max)
});
const ability = () => new SchemaField({ value: number(0), max: number(10), defense: number(10) });

export class CharacterData extends TypeDataModel {
  static defineSchema() {
    return {
      health: range(8, 0, 8),
      armor: new SchemaField({ value: number(11), bonus: number(1) }),
      xp: new SchemaField({ value: number(0) }),
      abilities: new SchemaField({
        str: ability(),
        dex: ability(),
        con: ability(),
        int: ability(),
        wis: ability(),
        cha: ability()
      }),
      movement: text(),
      morale: range(12, 0, 12),
      biography: new HTMLField(),
      level: range(1, 1, 10),
      inventorySlots: new SchemaField({ used: number(0), value: number(0), max: number(20) }),
      traits: new SchemaField({
        physique: text(),
        face: text(),
        skin: text(),
        hair: text(),
        clothing: text(),
        virtue: text(),
        vice: text(),
        speech: text(),
        background: text(),
        misfortune: text(),
        alignment: text()
      })
    };
  }

  static migrateData(source) {
    // Older actor sheets wrote this field under a plural key.
    if (source.traits && "misfortunes" in source.traits) {
      if (!source.traits.misfortune) source.traits.misfortune = source.traits.misfortunes;
      delete source.traits.misfortunes;
    }
    return super.migrateData(source);
  }
}

class ItemData extends TypeDataModel {
  static defineSchema() {
    return {
      name: text(),
      description: new HTMLField(),
      quantity: number(1),
      slots: number(1),
      coppers: number(1)
    };
  }
}

class WeaponData extends ItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      quality: range(1, 0, 1),
      damageDice: text("1d3"),
      hands: number(1)
    };
  }
}

class RangedWeaponData extends WeaponData {
  static defineSchema() {
    return { ...super.defineSchema(), ammo: range(0, 0, 0) };
  }
}

class ArmorData extends ItemData {
  static defineSchema() {
    return { ...super.defineSchema(), quality: range(1, 0, 1), defense: number(11) };
  }
}

class LightData extends ItemData {
  static defineSchema() {
    return { ...super.defineSchema(), duration: number(1) };
  }
}

class SpellData extends ItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      used: new BooleanField(),
      level: number(0),
      spellUsable: new BooleanField()
    };
  }
}

export const ITEM_MODELS = {
  item: ItemData,
  weaponMelee: WeaponData,
  weaponRanged: RangedWeaponData,
  armor: ArmorData,
  light: LightData,
  spell: SpellData
};
