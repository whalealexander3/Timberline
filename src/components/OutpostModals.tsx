import React, { useState } from 'react';
import {
  Check,
  Compass,
  Heart,
  Plus,
  ShoppingBag,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { CONSUMABLE_CATALOG, UPGRADE_CATALOG } from '../game/shopCatalog';
import {
  ConsumableId,
  HudSnapshot,
  NpcDialogueData,
  TimeOfDay,
  UpgradeId,
} from '../game/types';

interface OutpostModalsProps {
  hud: HudSnapshot;
  showShop: boolean;
  npcDialogue: NpcDialogueData | null;
  onCloseShop: () => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onSellUpgrade: (id: UpgradeId) => void;
  onBuyConsumable: (id: ConsumableId) => void;
  onSellBagItem: (id: string) => void;
  onSellAllBag: () => void;
  onCloseDialogue: () => void;
  onOpenShopFromNpc: () => void;
  onRefreshScoutIntel: () => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onUseBandage: () => void;
}

export const OutpostModals: React.FC<OutpostModalsProps> = ({
  hud,
  showShop,
  npcDialogue,
  onCloseShop,
  onBuyUpgrade,
  onSellUpgrade,
  onBuyConsumable,
  onSellBagItem,
  onSellAllBag,
  onCloseDialogue,
  onOpenShopFromNpc,
  onRefreshScoutIntel,
  onSetTimeOfDay,
  onUseBandage,
}) => {
  const [tab, setTab] = useState<'buy' | 'sell'>('buy');

  const totalBagValue = hud.bag.reduce((sum, item) => sum + item.sellPrice, 0);
  const ownedUpgrades = UPGRADE_CATALOG.filter((u) =>
    hud.upgrades.includes(u.id),
  );

  return (
    <>
      {/* Timberline Outfitter Shop Modal */}
      {showShop && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0e120f]/78">
          <div className="w-full max-w-2xl bg-[#111512] border border-white/15 p-6 md:p-7 shadow-2xl max-h-[86vh] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <div className="text-xs text-[#f59e0b] font-medium flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Boone · Outfitter</span>
                </div>
                <h2
                  className="text-2xl font-bold text-[#f4f1ea]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Timberline Outfitter
                </h2>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="bg-[#181d19] border border-white/12 px-3 py-1.5 text-right">
                  <div className="text-[10px] text-[#94a39b] flex items-center justify-end gap-1">
                    <Heart className="w-3 h-3 text-[#6ee7b7]" />
                    <span>HP</span>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-bold text-[#f4f1ea]">
                    {hud.hp}/{hud.maxHp}
                  </div>
                </div>
                <div className="bg-[#181d19] border border-white/12 px-3 py-1.5 text-right">
                  <div className="text-[10px] text-[#94a39b]">Bandages</div>
                  <div className="font-mono tabular-nums text-sm font-bold text-[#6ee7b7]">
                    {hud.bandages}
                  </div>
                </div>
                <div className="bg-[#181d19] border border-white/12 px-3.5 py-1.5 text-right">
                  <div className="text-[10px] text-[#94a39b]">Credits</div>
                  <div className="font-mono tabular-nums text-base font-bold text-[#f59e0b]">
                    ${hud.credits.toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseShop}
                  aria-label="Close hunting shop"
                  className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Buy / Sell Segmented Tabs */}
            <div className="grid grid-cols-2 bg-[#181d19] p-1 border border-white/10 mt-4 shrink-0">
              <button
                type="button"
                onClick={() => setTab('buy')}
                className={`py-2 px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  tab === 'buy'
                    ? 'bg-[#2c352e] text-[#f4f1ea] font-semibold'
                    : 'text-[#94a39b] hover:text-[#e5e2da]'
                }`}
              >
                Buy Gear &amp; Supplies
              </button>
              <button
                type="button"
                onClick={() => setTab('sell')}
                className={`py-2 px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  tab === 'sell'
                    ? 'bg-[#2c352e] text-[#f4f1ea] font-semibold'
                    : 'text-[#94a39b] hover:text-[#e5e2da]'
                }`}
              >
                Sell Catch &amp; Gear ({hud.bag.length})
              </button>
            </div>

            <div className="overflow-y-auto flex-1 mt-4 space-y-5 pr-1">
              {tab === 'buy' ? (
                <>
                  {/* Field Consumables */}
                  <div>
                    <div className="text-xs font-medium text-[#94a39b] mb-2">
                      Field Supplies (Active Hunt Boosts)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {CONSUMABLE_CATALOG.map((item) => {
                        const isBandage = item.id === 'bandage';
                        const isTraumaKit = item.id === 'trauma_kit';
                        const atFullHp = hud.hp >= hud.maxHp;
                        const activeSec =
                          item.id === 'scent_mask'
                            ? Math.ceil(hud.scentMaskRemaining)
                            : item.id === 'match_ammo'
                              ? Math.ceil(hud.matchAmmoRemaining)
                              : 0;
                        const canAfford = hud.credits >= item.price;
                        const disabled = !canAfford || (isTraumaKit && atFullHp);
                        const actionLabel = isBandage
                          ? 'Buy Bandage'
                          : isTraumaKit
                            ? atFullHp
                              ? 'At Full HP'
                              : 'Heal to Full'
                            : activeSec > 0
                              ? 'Refresh Supply'
                              : 'Buy & Equip';

                        return (
                          <div
                            key={item.id}
                            className="bg-[#161b17] border border-white/10 p-3.5 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-[#f4f1ea]">
                                  {item.name}
                                </span>
                                {isBandage ? (
                                  <span className="font-mono tabular-nums text-[11px] text-[#6ee7b7]">
                                    {hud.bandages} in pack
                                  </span>
                                ) : isTraumaKit && atFullHp ? (
                                  <span className="font-mono tabular-nums text-[11px] text-[#6ee7b7]">
                                    Full HP
                                  </span>
                                ) : activeSec > 0 ? (
                                  <span className="font-mono tabular-nums text-[11px] text-[#34d399]">
                                    {activeSec}s left
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-xs text-[#94a39b] mt-1 leading-relaxed">
                                {item.benefit}
                              </p>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => onBuyConsumable(item.id)}
                                className="w-full py-2 px-3 bg-[#d97706] hover:bg-[#b45309] disabled:bg-[#232924] disabled:text-[#7c877f] text-[#111512] font-semibold text-xs flex items-center justify-between transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                <span>{actionLabel}</span>
                                <span className="font-mono tabular-nums">${item.price}</span>
                              </button>
                              {isBandage && hud.bandages > 0 && !atFullHp && (
                                <button
                                  type="button"
                                  onClick={onUseBandage}
                                  className="w-full py-1.5 px-3 bg-[#1f2c23] hover:bg-[#2a3b30] border border-[#34d399]/35 text-[#6ee7b7] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Use Bandage (+20 HP)</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Permanent Gear Upgrades */}
                  <div>
                    <div className="text-xs font-medium text-[#94a39b] mb-2">
                      Permanent Gear Upgrades
                    </div>
                    <div className="space-y-2.5">
                      {UPGRADE_CATALOG.map((up) => {
                        const owned = hud.upgrades.includes(up.id);
                        const canAfford = hud.credits >= up.price;
                        return (
                          <div
                            key={up.id}
                            className="bg-[#161b17] border border-white/10 p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#f4f1ea]">
                                {up.name}
                              </div>
                              <p className="text-xs text-[#94a39b] mt-0.5 leading-relaxed">
                                {up.benefit}
                              </p>
                            </div>
                            {owned ? (
                              <div className="px-3.5 py-2 bg-[#1f2c23] border border-[#34d399]/35 text-[#6ee7b7] text-xs font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                                <Check className="w-3.5 h-3.5" />
                                <span>Equipped</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!canAfford}
                                onClick={() => onBuyUpgrade(up.id)}
                                className="px-4 py-2 bg-[#d97706] hover:bg-[#b45309] disabled:bg-[#232924] disabled:text-[#7c877f] text-[#111512] font-semibold text-xs font-mono tabular-nums shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                Buy ${up.price}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Field Pack Pelts & Fish */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
                      <div>
                        <div className="text-xs font-medium text-[#94a39b]">
                          Field Pack Haul ({hud.bag.length}{' '}
                          {hud.bag.length === 1 ? 'item' : 'items'})
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={hud.bag.length === 0}
                        onClick={onSellAllBag}
                        className="px-4 py-2 bg-[#d97706] hover:bg-[#b45309] disabled:bg-[#232924] disabled:text-[#7c877f] text-[#111512] font-semibold text-xs font-mono tabular-nums transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Sell All Pack (+${totalBagValue.toLocaleString()})
                      </button>
                    </div>

                    {hud.bag.length === 0 ? (
                      <div className="bg-[#161b17] border border-white/10 p-6 text-center text-xs text-[#94a39b] leading-relaxed">
                        Your field pack is empty. Harvest game or catch fish in the creek, then bring them here to sell for credits.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {hud.bag.map((item) => (
                          <div
                            key={item.id}
                            className="bg-[#161b17] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#f4f1ea] truncate">
                                {item.name}
                              </div>
                              <div className="text-xs text-[#94a39b] mt-0.5 flex items-center gap-1.5">
                                <span>{item.kind === 'fish' ? 'Creek Catch' : 'Game Harvest'}</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    item.grade === 'Diamond'
                                      ? 'text-[#38bdf8]'
                                      : item.grade === 'Gold'
                                        ? 'text-[#f59e0b]'
                                        : item.grade === 'Silver'
                                          ? 'text-[#cbd5e1]'
                                          : 'text-[#d97706]'
                                  }
                                >
                                  {item.grade}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{item.detail}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSellBagItem(item.id)}
                              className="px-3.5 py-2 bg-[#1f2c23] hover:bg-[#2a3b30] border border-[#34d399]/35 text-[#6ee7b7] font-semibold text-xs font-mono tabular-nums shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Sell +${item.sellPrice}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Trade In Owned Gear */}
                  {ownedUpgrades.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-[#94a39b] mb-2">
                        Trade In Equipped Gear (70% Value)
                      </div>
                      <div className="space-y-2">
                        {ownedUpgrades.map((up) => {
                          const refund = Math.round(up.price * 0.7);
                          return (
                            <div
                              key={up.id}
                              className="bg-[#161b17] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[#f4f1ea] truncate">
                                  {up.name}
                                </div>
                                <p className="text-xs text-[#94a39b] mt-0.5 truncate">
                                  {up.benefit}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onSellUpgrade(up.id)}
                                className="px-3.5 py-2 bg-[#232924] hover:bg-[#2e352f] border border-white/12 text-[#e5e2da] font-semibold text-xs font-mono tabular-nums shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                Trade In +${refund}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between gap-3">
              <span className="text-xs text-[#94a39b]">
                {tab === 'buy'
                  ? 'Sell pelts and fish anytime to fund camp upgrades.'
                  : 'Claiming downed game in the field boosts pelt sale value by 45%.'}
              </span>
              <button
                type="button"
                onClick={onCloseShop}
                className="px-5 py-2 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Back to Hunt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NPC Dialogue Modal */}
      {npcDialogue && !showShop && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0e120f]/74">
          <div className="w-full max-w-lg bg-[#111512] border border-white/15 p-6 md:p-7 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-white/10">
              <div>
                <div className="text-xs text-[#f59e0b] font-medium">
                  {npcDialogue.role}
                </div>
                <h2
                  className="text-2xl font-bold text-[#f4f1ea]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {npcDialogue.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseDialogue}
                aria-label="Close NPC conversation"
                className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[#f4f1ea] mt-4 leading-relaxed font-medium">
              “{npcDialogue.greeting}”
            </p>

            <div className="mt-3 space-y-2.5">
              {npcDialogue.lines.map((line, idx) => (
                <div
                  key={idx}
                  className="bg-[#161b17] border border-white/10 px-3.5 py-2.5 text-xs text-[#c5c9c2] leading-relaxed"
                >
                  {line}
                </div>
              ))}
            </div>

            {npcDialogue.canAdvanceTime && (
              <div className="mt-4 pt-4 border-t border-white/10">
                <div className="text-xs text-[#94a39b] mb-2 flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>Wait by Campfire (Set Time of Day)</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['dawn', 'midday', 'dusk'] as TimeOfDay[]).map((tod) => (
                    <button
                      key={tod}
                      type="button"
                      onClick={() => onSetTimeOfDay(tod)}
                      className={`py-2 px-3 text-xs font-medium capitalize border transition-colors cursor-pointer ${
                        hud.timeOfDay === tod
                          ? 'bg-[#2c352e] border-[#f59e0b]/45 text-[#f4f1ea]'
                          : 'bg-[#181d19] border-white/10 text-[#94a39b] hover:text-[#e5e2da]'
                      }`}
                    >
                      {tod}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              {npcDialogue.npcId === 'maeve' && (
                <button
                  type="button"
                  onClick={onRefreshScoutIntel}
                  className="px-4 py-2 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Compass className="w-3.5 h-3.5 text-[#f59e0b]" />
                  <span>Scan Valley Again</span>
                </button>
              )}
              {npcDialogue.canOpenShop && (
                <button
                  type="button"
                  onClick={onOpenShopFromNpc}
                  className="px-4 py-2 bg-[#d97706] hover:bg-[#b45309] text-[#111512] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Buy &amp; Sell Shop</span>
                </button>
              )}
              <button
                type="button"
                onClick={onCloseDialogue}
                className="px-5 py-2 bg-[#d97706] hover:bg-[#b45309] text-[#111512] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Continue Hunt
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
