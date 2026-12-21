import { ConsumableId, UpgradeId } from './types';

export interface ShopUpgradeItem {
  id: UpgradeId;
  name: string;
  price: number;
  benefit: string;
}

export interface ShopConsumableItem {
  id: ConsumableId;
  name: string;
  price: number;
  benefit: string;
}

export const UPGRADE_CATALOG: ShopUpgradeItem[] = [
  {
    id: 'rifle_mag',
    name: '6-Round Rifle Mag',
    price: 180,
    benefit: 'Expands Bolt Rifle magazine from 4 to 6 rounds & speeds reload by 25%.',
  },
  {
    id: 'crossbow_limbs',
    name: 'Carbon Crossbow Limbs',
    price: 160,
    benefit: 'Increases bolt speed (flatter trajectory) and adds +25% bolt damage.',
  },
  {
    id: 'blowgun_venom',
    name: 'Curare Blowgun Darts',
    price: 140,
    benefit: 'Adds +35% dart impact damage for silent vital takedowns.',
  },
  {
    id: 'stealth_boots',
    name: 'Elkskin Stalker Boots',
    price: 200,
    benefit: 'Lowers movement noise radius by 30% & boosts stamina recovery.',
  },
  {
    id: 'steady_lungs',
    name: 'Alpine Breath Kit',
    price: 150,
    benefit: 'Doubles breath-hold duration while aiming through optics.',
  },
  {
    id: 'pro_tackle',
    name: 'Alpine Fly & Carbon Reel',
    price: 155,
    benefit: 'Faster fish bites, steadier line tension, and higher Trophy Steelhead odds.',
  },
  {
    id: 'padded_vest',
    name: 'Reinforced Flannel Vest',
    price: 130,
    benefit: 'Permanently increases Max HP by +25 (up to 75+ HP) and restores 25 HP.',
  },
  {
    id: 'kevlar_parka',
    name: 'Grizzly-Proof Leather Coat',
    price: 240,
    benefit: 'Permanently increases Max HP by +50 (up to 125 HP total) and restores 50 HP.',
  },
];

export const CONSUMABLE_CATALOG: ShopConsumableItem[] = [
  {
    id: 'bandage',
    name: 'Field Bandage Roll',
    price: 25,
    benefit: 'Adds +1 Bandage to your pack. Press [B] anytime to heal +20 HP.',
  },
  {
    id: 'trauma_kit',
    name: 'Trauma First-Aid Kit',
    price: 55,
    benefit: 'Immediately restores your HP all the way to full Max HP.',
  },
  {
    id: 'scent_mask',
    name: 'Cedar Scent-Mask Spray',
    price: 35,
    benefit: 'Halves wildlife spook detection radius for 90 seconds.',
  },
  {
    id: 'match_ammo',
    name: 'Match-Grade Ammo Pack',
    price: 45,
    benefit: 'Instantly reloads all weapons & grants +20% shot damage for 120 seconds.',
  },
];
