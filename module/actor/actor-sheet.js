/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ActorSheet}
 */
export class KnaveActorSheet extends foundry.appv1.sheets.ActorSheet
{

  #_hitTargets = new Set();

  /** @override */
  static get defaultOptions()
  {
    return foundry.utils.mergeObject(super.defaultOptions,
    {
      classes: ["knave", "sheet", "actor"],
      template: "systems/knave/templates/actor/actor-sheet.html",
      width: 1000,
      height: 620,
      tabs: [{ navSelector: ".description-tabs", contentSelector: ".description-tabs-content", initial: "description" }]
    });
  }

  /* -------------------------------------------- */

  /** @override */
  
  getData()
  {
    let sheet = super.getData();
    return sheet;
  }

  /** @override */
  activateListeners(html)
  {
    super.activateListeners(html);

    // Everything below here is only needed if the sheet is editable
    if (!this.options.editable) return;

    // Add Inventory Item
    html.find('.item-create').click(this._onItemCreate.bind(this));

    //ability button clicked
    html.find('.knave-ability-button').click(ev => { this._onAbility_Clicked($(ev.currentTarget)[0].id); });
    html.find('.knave-morale-button').click(this._onMoraleCheck.bind(this));
    html.find('.knave-armor-button').click(this._onArmorCheck.bind(this));

    // Update Inventory Item
    html.find('.item-edit').click(ev => {
      const li = $(ev.currentTarget).parents(".item");
      const item = this.actor.items.get(li.data("itemId"));
      item.sheet.render(true);
    });

    // view Inventory Item
    html.find('.item-view').click(ev => {
      const li = $(ev.currentTarget).parents(".item");
      const item = this.actor.items.get(li.data("itemId"));        
      item.sheet.render(true);
    });

    // Delete Inventory Item
    html.find('.item-delete').click(ev => {
      const button = ev.currentTarget;
      const li = button.closest(".item");
      const item = this.actor.items.get(li?.dataset.itemId);
      return item.delete();
    });

    //inventory weapon rolls
    html.find('.item-roll').click(ev =>
    {
      const li = $(ev.currentTarget).parents(".item");
      const item = this.actor.items.get(li.data("itemId"));
      return this._onItemRoll(item, ev.currentTarget);
    });
  }

  /* -------------------------------------------- */

  /**
   * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
   * @param {Event} event   The originating click event
   * @private
   */
  _onItemCreate(event)
  {
    event.preventDefault();
    const header = event.currentTarget;
    // Get the type of item to create.
    const type = header.dataset.type;
    const name = `New ${type.capitalize()}`;
    return this.actor.createEmbeddedDocuments("Item", [{ name, type }]);
  }

  async _onAbility_Clicked(ability)
  {
    let score = 0;
    let name = "";
    switch(ability)
    {
      case "str": score = this.object.system.abilities.str.value; name="STR"; break;
      case "dex": score = this.object.system.abilities.dex.value; name="DEX"; break;
      case "con": score = this.object.system.abilities.con.value; name="CON"; break;
      case "int": score = this.object.system.abilities.int.value; name="INT"; break;
      case "wis": score = this.object.system.abilities.wis.value; name="WIS"; break;
      case "cha": score = this.object.system.abilities.cha.value; name="CHA"; break;
    }

    let formula = `1d20+${score}`;
    let r = new Roll(formula);
    await r.evaluate();

    let messageHeader = "<b>" + name + "</b>";
    if(r.dice[0].total === 1)
      messageHeader += ' - <span class="knave-ability-crit knave-ability-critFailure">CRITICAL FAILURE!</span>';
    else if(r.dice[0].total === 20)
      messageHeader += ' - <span class="knave-ability-crit knave-ability-critSuccess">CRITICAL SUCCESS!</span>';

    await r.toMessage({speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: messageHeader});
    return r;
  }

  async _onMoraleCheck(event)
  {
    event.preventDefault();

    let r = new Roll(`2d6`);
    await r.evaluate();

    let messageHeader = "";
    if(r.dice[0].total > this.object.system.morale.value)
      messageHeader += '<span class="knave-ability-crit knave-ability-critFailure">Is fleeing</span>';
    else
      messageHeader += '<span class="knave-ability-crit knave-ability-critSuccess">Is staying</span>';
    await r.toMessage({ flavor: messageHeader});
  }

  async _onArmorCheck(event)
  {
    let name = "ARMOR";
    let score = this.object.system.armor.bonus
    event.preventDefault();

    let formula = `1d20+${score}`;
    let r = new Roll(formula);
    await r.evaluate();

    let messageHeader = "<b>" + name + "</b>";
    if(r.dice[0].total === 1)
      messageHeader += ' - <span class="knave-ability-crit knave-ability-critFailure">CRITICAL FAILURE!</span>';
    else if(r.dice[0].total === 20)
      messageHeader += ' - <span class="knave-ability-crit knave-ability-critSuccess">CRITICAL SUCCESS!</span>';

    await r.toMessage({speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: messageHeader});
    return r;
  }

  async _onItemRoll(item, eventTarget)
  {
    if(eventTarget.title === "attack")
    {
      if(item.type === "weaponMelee" && !this._itemIsBroken(item))
      {
        const roll = await this._onAbility_Clicked("str");
        if(roll.dice[0].total === 1)
          await this._weaponCriticalFailure(item);

        this._checkToHitTargets(roll, item);
      }
      else if(item.type === "weaponRanged" && !this._itemIsBroken(item))
          return this._rangedAttackRoll(item);
    }
    else if(eventTarget.title === "damage" && !this._itemIsBroken(item))
    {
      let r = new Roll(item.system.damageDice);
      await r.evaluate();
      let messageHeader = "<b>" + item.name + "</b> damage";
      await r.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: messageHeader});

      const targets = Array.from(this.#_hitTargets);
      await Promise.all(targets.map(target => this._doDamage(target, r.total)));
    }
  }

  async _weaponCriticalFailure(item)
  {
      const quality = item.system.quality.value - 1;
      await item.update({"system.quality.value": quality});
      if(item.system.quality.value <= item.system.quality.min)
      {
        let content = '<span class="knave-ability-crit knave-ability-critFailure"><b>' + item.name + "</b> broke!</span>";
        ChatMessage.create({
          user: game.user.id,
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: content
        });
      }
      else
      {
        let content = '<span><b>' + item.name + "</b> quality reduced to " + item.system.quality.value + "/" + item.system.quality.max + "</span>";
        ChatMessage.create({
          user: game.user._id,
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: content
        });
      }
  }

  _itemIsBroken(item)
  {
    if(item.system.quality.value <= 0)
    {
      let content = '<span class="knave-ability-crit knave-ability-critFailure"><b>' + item.name + "</b> is broken!</span>";
        ChatMessage.create({
          user: game.user._id,
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: content
        });
      return true;
    }

    return false;
  }

  async _rangedAttackRoll(item)
  {
    if(item.system.ammo.value > 0)
    {
      const roll = await this._onAbility_Clicked("wis");
      if(roll.dice[0].total === 1)
        await this._weaponCriticalFailure(item);

      await item.update({"system.ammo.value": item.system.ammo.value - 1});
      if(item.system.ammo.value <= 0)
        this._createNoAmmoMsg(item, true);

      this._checkToHitTargets(roll, item);
    }
    else
      this._createNoAmmoMsg(item, false);
  }

  _createNoAmmoMsg(item, outOfAmmo)
  {
      let content = "<b>" + item.name + "</b> ";
      if(outOfAmmo === true)
      { content += "is out of ammo!"; }
      else
      { content += "has no ammo!"; }

        ChatMessage.create({
          user: game.user._id,
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: content
        });
  }

  _checkToHitTargets(roll, item)
  {
    this.#_hitTargets.clear();
    game.user.targets.forEach((x)=>
    {
      if (!x.actor) return;
      if(roll.total > x.actor.system.armor.value)
      {
        this._createHitMsg(x.actor, false, item);
        this.#_hitTargets.add(x);
      }
      else
        this._createHitMsg(x.actor, true, item);
    });
  }

  _createHitMsg(targetActor, missed, item)
  {
    const hitMsg = "<b>hit</b> " + targetActor.name + " with " + item.name;
    const missMsg = "<b>missed</b> " + targetActor.name + " with " + item.name;

    ChatMessage.create(
    {
      user: game.user._id,
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: (missed ? missMsg : hitMsg),
    });
  }

  async _doDamage(token, dmg)
  {
    const currentHP = token.actor.system.health.value;
    let newHP = currentHP - dmg;
    if(currentHP > 0 && newHP <= 0)
    {
      newHP = 0;
      const msg = "is unconscious";
      ChatMessage.create(
      {
        user: game.user._id,
        speaker: ChatMessage.getSpeaker({ actor: token.actor }),
        content: msg,
      });
    }
    else if(currentHP === 0)
    {
      const msg = "is killed";
      ChatMessage.create(
      {
        user: game.user._id,
        speaker: ChatMessage.getSpeaker({ actor: token.actor }),
        content: msg,
      });
    }

    return token.actor.update({'system.health.value': newHP});
  }
}
