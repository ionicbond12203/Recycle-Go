export type ContributorAgentAction =
  | 'scan'
  | 'cart'
  | 'profile'
  | 'track'
  | 'requestPickup';

const hasAny = (value: string, patterns: RegExp[]) => patterns.some((pattern) => pattern.test(value));

/**
 * Deterministic, multilingual shortcuts for safe Contributor actions. Complex
 * recycling questions still go to the model, while app navigation continues to
 * work during quota or network failures.
 */
export function detectContributorAgentAction(text: string): ContributorAgentAction | undefined {
  const value = text.trim().toLowerCase();
  if (!value) return undefined;

  if (hasAny(value, [
    /\b(camera|scan|scanner|take (?:a )?photo|take (?:a )?picture)\b/,
    /(?:扫描|掃描|相机|相機|拍照)/,
    /\b(imbas|pengimbas|kamera|ambil gambar)\b/,
  ])) return 'scan';

  if (hasAny(value, [
    /\b(cart|basket|checkout)\b/,
    /(?:购物车|購物車|回收篮|回收籃)/,
    /\b(troli|bakul)\b/,
  ])) return 'cart';

  if (hasAny(value, [
    /\b(profile|account|my points|points balance)\b/,
    /(?:个人资料|個人資料|我的资料|我的資料|账户|帳戶|积分余额|積分餘額)/,
    /\b(profil|akaun|baki mata)\b/,
  ])) return 'profile';

  if (hasAny(value, [
    /\b(track|tracking|where is (?:my )?(?:driver|collector))\b/,
    /(?:追踪|追蹤|跟踪|跟蹤|回收员在哪里|回收員在哪裡)/,
    /\b(jejak|penjejakan|di mana pengutip)\b/,
  ])) return 'track';

  const englishPickup = /\b(request|schedule|book|arrange|call|send)\b.*\b(pickup|collection|collector)\b|\b(pickup|collection)\b.*\b(request|schedule|book|arrange)\b/;
  const chinesePickup = /(?:预约|預約|安排|请求|請求|呼叫|叫).{0,8}(?:回收|上门|上門|取件)|(?:回收|上门|上門|取件).{0,8}(?:预约|預約|安排|请求|請求)/;
  const malayPickup = /\b(minta|jadual|tempah|atur|panggil)\b.*\b(kutipan|pengutip|ambil)\b|\b(kutipan)\b.*\b(minta|jadual|tempah)\b/;
  if (englishPickup.test(value) || chinesePickup.test(value) || malayPickup.test(value)) {
    return 'requestPickup';
  }

  return undefined;
}
