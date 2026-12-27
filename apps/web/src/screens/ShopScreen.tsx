import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, CrownSimple, Sparkle } from '@phosphor-icons/react';
import {
  COSMETICS_CATALOG,
  CRYSTAL_PACKS,
  ECONOMY_CONFIG,
  t,
  type CosmeticCategory,
  type Language,
  type UserProfile,
} from '@grandmaster/shared';
import { toast } from 'sonner';
import { ScoreKeeper } from '../components/kinetic/ScoreKeeper';
import { VictoryParticles } from '../components/kinetic/VictoryParticles';
import { TactileButton } from '../components/ui/TactileButton';
import { SlidingTabs } from '../components/ui/SlidingTabs';
import { ViewTransition } from '../components/ui/ViewTransition';
import { CrystalIcon, StarIcon } from '../components/icons/BrandIcons';
import { ChessPieceSVG } from '../components/chess/ChessPieces';
import { api } from '../lib/api';
import { chessSounds } from '../lib/sound';
import { getTelegramWebApp, haptics } from '../lib/telegram';

interface ShopScreenProps {
  user: UserProfile;
  lang: Language;
  onUserUpdated: (user: UserProfile) => void;
}

const COSMETIC_ORDER: CosmeticCategory[] = ['board', 'pieces', 'effect', 'frame'];

export function ShopScreen({ user, lang, onUserUpdated }: ShopScreenProps) {
  const [cosmeticTab, setCosmeticTab] = useState<CosmeticCategory>('board');
  const [cosmeticDir, setCosmeticDir] = useState(0);
  const [proPlan, setProPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);

  const handleCosmeticTabChange = (next: CosmeticCategory) => {
    setCosmeticDir(COSMETIC_ORDER.indexOf(next) > COSMETIC_ORDER.indexOf(cosmeticTab) ? 1 : -1);
    setCosmeticTab(next);
  };

  const handleBuyStarsPack = async (packId: string) => {
    setBusyId(packId);
    haptics.medium();
    try {
      const inv = await api.createStarsInvoice(packId);
      const tg = getTelegramWebApp();

      if (inv.mode === 'telegram_stars' && inv.invoiceUrl && tg?.openInvoice) {
        tg.openInvoice(inv.invoiceUrl, async (status) => {
          if (status === 'paid') {
            chessSounds.crystal();
            haptics.success();
            setCelebrate(true);
            window.setTimeout(() => setCelebrate(false), 2200);
            const refreshed = await api.getMe();
            onUserUpdated(refreshed.user);
            toast.success(lang === 'ru' ? 'Кристаллы зачислены' : 'Crystals credited');
          }
        });
      } else {
        const res = await api.devCompleteStars(packId);
        onUserUpdated(res.user);
        chessSounds.crystal();
        haptics.success();
        setCelebrate(true);
        window.setTimeout(() => setCelebrate(false), 2200);
        toast.success(
          lang === 'ru'
            ? 'Кристаллы зачислены (Dev Stars)'
            : 'Crystals credited (Dev Stars)'
        );
      }
    } catch (err) {
      haptics.error();
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleActivatePro = async () => {
    const planCfg = ECONOMY_CONFIG.PRO_PLANS[proPlan];
    if (user.crystals < planCfg.priceCrystals) {
      haptics.error();
      toast.error(t(lang, 'not_enough_crystals'));
      return;
    }
    setBusyId('pro');
    haptics.medium();
    try {
      const res = await api.subscribePro(proPlan);
      onUserUpdated(res.user);
      chessSounds.victory();
      haptics.success();
      setCelebrate(true);
      window.setTimeout(() => setCelebrate(false), 2400);
      toast.success(lang === 'ru' ? 'GRANDMASTER PRO активен' : 'GRANDMASTER PRO active');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCosmeticAction = async (itemId: string, isOwned: boolean) => {
    setBusyId(itemId);
    haptics.medium();
    try {
      const res = isOwned ? await api.equipCosmetic(itemId) : await api.buyCosmetic(itemId);
      onUserUpdated(res.user);
      chessSounds.crystal();
      haptics.success();
      toast.success(
        isOwned ? t(lang, 'equipped') : lang === 'ru' ? 'Куплено и применено' : 'Purchased & equipped'
      );
    } catch (err) {
      haptics.error();
      toast.error(
        (err as Error).message === 'INSUFFICIENT_CRYSTALS'
          ? t(lang, 'not_enough_crystals')
          : (err as Error).message
      );
    } finally {
      setBusyId(null);
    }
  };

  const items = COSMETICS_CATALOG.filter((c) => c.category === cosmeticTab);
  const equippedMap: Record<CosmeticCategory, string> = {
    board: user.equippedBoard,
    pieces: user.equippedPieces,
    effect: user.equippedEffect,
    frame: user.equippedFrame,
  };

  return (
    <div className="flex flex-col gap-5 pb-28">
      <VictoryParticles active={celebrate} effectId={user.equippedEffect} />

      <div className="flex items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0A0A0D]">{t(lang, 'shop_title')}</h1>
          <p className="mt-0.5 text-[11px] text-[#686D78]">{t(lang, 'no_withdraw_notice')}</p>
        </div>
        <div className="surface-pill flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5">
          <CrystalIcon className="h-4 w-4 text-[#0066FF]" />
          <ScoreKeeper value={user.crystals} size="sm" accent="crystal" />
        </div>
      </div>

      {/* Flagship Black Apple-Card style GRANDMASTER PRO membership */}
      <section className="overflow-hidden rounded-[26px] bg-[#0A0A0D] p-5 text-white shadow-[0_20px_44px_rgba(10,10,13,0.22)]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-white">
            <CrownSimple className="h-5 w-5" weight="duotone" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">{t(lang, 'pro_title')}</h2>
            <p className="text-[11px] text-white/65">{t(lang, 'pro_subtitle')}</p>
          </div>
        </div>

        {user.isPro && user.proExpiresAt && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/20 px-3 py-1 text-[11px] font-semibold text-[#34D399]">
            <Check className="h-3.5 w-3.5" weight="bold" />
            {t(lang, 'pro_active')}{' '}
            {new Date(user.proExpiresAt).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US')}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          {(['monthly', 'yearly'] as const).map((planKey) => {
            const cfg = ECONOMY_CONFIG.PRO_PLANS[planKey];
            const active = proPlan === planKey;
            return (
              <button
                key={planKey}
                type="button"
                onClick={() => {
                  haptics.select();
                  setProPlan(planKey);
                }}
                className="relative rounded-2xl border border-white/12 bg-white/[0.04] p-3 text-left transition-colors duration-150"
              >
                {active && (
                  <motion.span
                    layoutId="pro-plan-highlight"
                    transition={{ type: 'spring', bounce: 0.14, duration: 0.34 }}
                    className="pointer-events-none absolute inset-0 rounded-2xl border border-white/80 bg-white/[0.12]"
                  />
                )}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">{cfg.label[lang]}</span>
                  {cfg.discountPercent > 0 && (
                    <span className="rounded-md bg-[#10B981]/25 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#34D399]">
                      -{cfg.discountPercent}%
                    </span>
                  )}
                </div>
                <div className="relative z-10 mt-1.5 flex items-center gap-1 font-mono-tabular text-sm font-bold text-white">
                  <CrystalIcon className="h-3.5 w-3.5 text-[#60A5FA]" />
                  {cfg.priceCrystals.toLocaleString('ru-RU')}
                </div>
              </button>
            );
          })}
        </div>

        <TactileButton
          variant="light"
          size="lg"
          fullWidth
          loading={busyId === 'pro'}
          contentKey={proPlan}
          icon={<Sparkle className="h-[18px] w-[18px] text-[#0066FF]" weight="fill" />}
          onClick={handleActivatePro}
          className="mt-3.5"
        >
          {user.isPro
            ? lang === 'ru'
              ? 'Продлить за'
              : 'Extend for'
            : t(lang, 'activate_pro')}{' '}
          {ECONOMY_CONFIG.PRO_PLANS[proPlan].priceCrystals.toLocaleString('ru-RU')}
        </TactileButton>
      </section>

      {/* Telegram Stars Crystal Packs */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-[#0A0A0D]">
            {t(lang, 'buy_crystals')}
          </h2>
          <span className="flex shrink-0 items-center gap-1 font-mono-tabular text-[11px] font-bold text-[#686D78]">
            1 <StarIcon className="h-3.5 w-3.5 text-[#F59E0B]" /> = 10{' '}
            <CrystalIcon className="h-3.5 w-3.5 text-[#0066FF]" />
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {CRYSTAL_PACKS.map((pack, idx) => {
            const isHeroPack = idx === CRYSTAL_PACKS.length - 1 && CRYSTAL_PACKS.length % 2 === 1;
            return (
              <button
                key={pack.id}
                type="button"
                disabled={busyId === pack.id}
                onClick={() => handleBuyStarsPack(pack.id)}
                className={`btn-tactile btn-tactile-secondary flex justify-between rounded-2xl p-3.5 text-left ${
                  isHeroPack ? 'col-span-2 flex-row items-center' : 'flex-col'
                } ${pack.popular ? 'ring-2 ring-[#0066FF]' : ''}`}
              >
                <div>
                  <div className="mb-1.5 min-h-[18px]">
                    {pack.badge && (
                      <span className="inline-block rounded-md bg-[#0066FF]/10 px-2 py-0.5 text-[10px] font-bold text-[#0066FF]">
                        {pack.badge[lang]}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CrystalIcon className="h-4 w-4 text-[#0066FF]" />
                    <span className="font-mono-tabular text-lg font-bold text-[#0A0A0D]">
                      {pack.crystals.toLocaleString('ru-RU')}
                    </span>
                  </div>
                </div>

                <div
                  className={`flex items-center justify-between gap-2 rounded-xl bg-[#F5F5F7] px-3 py-1.5 ${
                    isHeroPack ? '' : 'mt-3'
                  }`}
                >
                  <span className="flex items-center gap-1 font-mono-tabular text-xs font-bold text-[#0A0A0D]">
                    <StarIcon className="h-3.5 w-3.5 text-[#F59E0B]" />
                    {pack.stars.toLocaleString('ru-RU')}
                  </span>
                  <span className="text-[10px] font-semibold text-[#686D78]">Stars</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Cosmetics */}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-sm font-bold text-[#0A0A0D]">
          {lang === 'ru' ? 'Оформление доски и профиля' : 'Board & Profile Skins'}
        </h2>

        <SlidingTabs
          layoutId="shop-cosmetic-pill"
          size="sm"
          value={cosmeticTab}
          onChange={handleCosmeticTabChange}
          options={[
            { value: 'board', label: t(lang, 'cosmetics_boards') },
            { value: 'pieces', label: t(lang, 'cosmetics_pieces') },
            { value: 'effect', label: t(lang, 'cosmetics_effects') },
            { value: 'frame', label: t(lang, 'cosmetics_frames') },
          ]}
        />

        <ViewTransition viewKey={cosmeticTab} direction={cosmeticDir} distance={16}>
          <div className="surface-card divide-y divide-black/[0.06] overflow-hidden rounded-2xl">
            {items.map((item) => {
              const isOwned = Boolean(item.free || user.ownedCosmetics.includes(item.id));
              const isEquipped = equippedMap[item.category] === item.id;
              return (
                <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    {item.category === 'pieces' ? (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7]">
                        <ChessPieceSVG type="n" color="b" skin={item.id} className="h-8 w-8" />
                      </div>
                    ) : (
                      <div className="grid h-11 w-11 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-xl border border-black/10">
                        <div style={{ backgroundColor: item.previewColors[0] }} />
                        <div style={{ backgroundColor: item.previewColors[1] }} />
                        <div style={{ backgroundColor: item.previewColors[1] }} />
                        <div style={{ backgroundColor: item.previewColors[2] }} />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-bold text-[#0A0A0D]">{item.name[lang]}</p>
                      <p className="text-[11px] text-[#686D78]">{item.description[lang]}</p>
                    </div>
                  </div>

                  {isEquipped ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#10B981]/12 px-3 py-2 font-mono-tabular text-xs font-bold text-[#059669]">
                      <Check className="h-3.5 w-3.5" weight="bold" />
                      {t(lang, 'equipped')}
                    </span>
                  ) : (
                    <TactileButton
                      variant={isOwned ? 'secondary' : 'accent'}
                      size="sm"
                      loading={busyId === item.id}
                      onClick={() => handleCosmeticAction(item.id, isOwned)}
                      icon={!isOwned ? <CrystalIcon className="h-3.5 w-3.5" /> : undefined}
                      className="shrink-0 font-mono-tabular"
                    >
                      {isOwned ? t(lang, 'equip') : item.priceCrystals}
                    </TactileButton>
                  )}
                </div>
              );
            })}
          </div>
        </ViewTransition>
      </section>
    </div>
  );
}
