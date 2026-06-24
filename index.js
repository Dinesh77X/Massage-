require('dotenv').config();
const { Telegraf, Markup, session } = require('telegraf');
const { createClient } = require('@supabase/supabase-js');

// ─── Init ────────────────────────────────────────────────────────────────────
const bot = new Telegraf(process.env.BOT_TOKEN);
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

bot.use(session());

// ─── Constants ───────────────────────────────────────────────────────────────
const PAGE_SIZE = 20;

const CURRENCIES = [
  { code: 'USD', label: '🇺🇸 USD', field: 'price_usd', symbol: '$' },
  { code: 'INR', label: '🇮🇳 INR', field: 'price_inr', symbol: '₹' },
  { code: 'EUR', label: '🇪🇺 EUR', field: 'price_eur', symbol: '€' },
  { code: 'GBP', label: '🇬🇧 GBP', field: 'price_gbp', symbol: '£' },
  { code: 'AED', label: '🇦🇪 AED', field: 'price_aed', symbol: 'د.إ' },
  { code: 'SGD', label: '🇸🇬 SGD', field: 'price_sgd', symbol: 'S$' },
  { code: 'MYR', label: '🇲🇾 MYR', field: 'price_myr', symbol: 'RM' },
  { code: 'THB', label: '🇹🇭 THB', field: 'price_thb', symbol: '฿' },
  { code: 'JPY', label: '🇯🇵 JPY', field: 'price_jpy', symbol: '¥' },
  { code: 'AUD', label: '🇦🇺 AUD', field: 'price_aud', symbol: 'A$' },
  { code: 'CAD', label: '🇨🇦 CAD', field: 'price_cad', symbol: 'C$' },
  { code: 'CHF', label: '🇨🇭 CHF', field: 'price_chf', symbol: 'Fr' },
  { code: 'HKD', label: '🇭🇰 HKD', field: 'price_hkd', symbol: 'HK$' },
  { code: 'SAR', label: '🇸🇦 SAR', field: 'price_sar', symbol: '﷼' },
  { code: 'QAR', label: '🇶🇦 QAR', field: 'price_qar', symbol: 'QR' },
  { code: 'KWD', label: '🇰🇼 KWD', field: 'price_kwd', symbol: 'KD' },
  { code: 'BRL', label: '🇧🇷 BRL', field: 'price_brl', symbol: 'R$' },
  { code: 'MXN', label: '🇲🇽 MXN', field: 'price_mxn', symbol: 'MX$' },
  { code: 'PHP', label: '🇵🇭 PHP', field: 'price_php', symbol: '₱' },
  { code: 'IDR', label: '🇮🇩 IDR', field: 'price_idr', symbol: 'Rp' },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────
function formatPrices(therapist) {
  const prices = CURRENCIES
    .filter(c => therapist[c.field] != null)
    .map(c => `${c.symbol}${therapist[c.field]} ${c.code}`)
    .join(' | ');
  return prices || 'Price not set';
}

function buildTherapistCard(t, index) {
  const genderEmoji = t.gender === 'male' ? '👨' : '👩';
  const distanceText = t.distance_km != null ? `📍 ${t.distance_km} km away` : '';
  const usernameLink = t.telegram_username
    ? `\n💬 Chat: @${t.telegram_username}`
    : '';

  return (
    `${index}. ${genderEmoji} *${escMd(t.name)}*\n` +
    `${distanceText}\n` +
    `💰 ${escMd(formatPrices(t))}` +
    (t.bio ? `\n📝 ${escMd(t.bio.substring(0, 80))}${t.bio.length > 80 ? '...' : ''}` : '') +
    usernameLink
  );
}

function escMd(text) {
  if (!text) return '';
  return String(text).replace(/[_*[\]()~`>#+=|{}.!\\-]/g, '\\$&');
}

async function findNearbyTherapists(lat, lng, gender, offset = 0) {
  const { data, error } = await supabase.rpc('find_nearby_therapists', {
    user_lat: lat,
    user_lng: lng,
    gender_filter: gender || null,
    page_offset: offset,
    page_limit: PAGE_SIZE,
  });
  if (error) throw error;
  return data || [];
}

// ─── /start ───────────────────────────────────────────────────────────────────
bot.start(async (ctx) => {
  ctx.session = {};
  await ctx.reply(
    `👋 Welcome to *MassageBot*!\n\n` +
    `🔍 *Find a therapist near you*\n` +
    `💼 *Register as a therapist*\n\n` +
    `What would you like to do?`,
    {
      parse_mode: 'Markdown',
      ...Markup.keyboard([
        ['🔍 Find Therapist'],
        ['💼 Register as Therapist', '✏️ Update My Profile'],
        ['📍 Update My Live Location'],
      ]).resize(),
    }
  );
});

// ─── FIND THERAPIST FLOW ──────────────────────────────────────────────────────
bot.hears('🔍 Find Therapist', async (ctx) => {
  ctx.session = { action: 'find_gender' };
  await ctx.reply(
    '👤 Which type of therapist are you looking for?',
    Markup.keyboard([
      ['👨 Male Therapist', '👩 Female Therapist'],
      ['👥 Any Gender'],
      ['🔙 Back'],
    ]).resize()
  );
});

bot.hears(['👨 Male Therapist', '👩 Female Therapist', '👥 Any Gender'], async (ctx) => {
  if (ctx.session?.action !== 'find_gender') return;

  const text = ctx.message.text;
  const gender =
    text.includes('Male') ? 'male' :
    text.includes('Female') ? 'female' : null;

  ctx.session = { action: 'find_location', gender };

  await ctx.reply(
    `📍 Please *share your location* so we can find therapists near you.\n\n` +
    `Tap the 📎 attachment button → Location → Share My Live Location`,
    {
      parse_mode: 'Markdown',
      ...Markup.keyboard([['🔙 Back']]).resize(),
    }
  );
});

// Handle location from client
bot.on('location', async (ctx) => {
  const session = ctx.session || {};

  // ── CLIENT searching for therapist ──
  if (session.action === 'find_location') {
    const { latitude: lat, longitude: lng } = ctx.message.location;
    ctx.session = {
      ...session,
      action: 'browsing',
      lat,
      lng,
      offset: 0,
    };
    await sendTherapistResults(ctx, lat, lng, session.gender, 0);
    return;
  }

  // ── THERAPIST updating live location ──
  if (session.action === 'update_location') {
    const { latitude: lat, longitude: lng } = ctx.message.location;
    const telegramId = ctx.from.id;

    const { error } = await supabase
      .from('therapists')
      .update({
        location: `POINT(${lng} ${lat})`,
        location_updated_at: new Date().toISOString(),
      })
      .eq('telegram_id', telegramId);

    if (error) {
      await ctx.reply('❌ Failed to update location. Please try again.');
    } else {
      await ctx.reply(
        '✅ Your live location has been updated! Clients nearby can now find you.\n\n' +
        '⏰ Location expires after 2 hours. Update it again to stay visible.',
        Markup.keyboard([
          ['🔍 Find Therapist'],
          ['💼 Register as Therapist', '✏️ Update My Profile'],
          ['📍 Update My Live Location'],
        ]).resize()
      );
    }
    ctx.session = {};
    return;
  }
});

async function sendTherapistResults(ctx, lat, lng, gender, offset) {
  await ctx.reply('🔍 Searching for therapists near you...');

  let therapists;
  try {
    therapists = await findNearbyTherapists(lat, lng, gender, offset);
  } catch (err) {
    await ctx.reply('❌ Search failed. Please try again.');
    return;
  }

  if (therapists.length === 0) {
    const msg = offset === 0
      ? '😕 No therapists found near you right now.\n\nTry again later or search without a gender filter.'
      : '✅ You\'ve seen all available therapists in your area!';
    await ctx.reply(msg, Markup.keyboard([['🔍 Find Therapist'], ['🔙 Back']]).resize());
    return;
  }

  // Send each therapist as a separate message with inline button
  for (let i = 0; i < therapists.length; i++) {
    const t = therapists[i];
    const globalIndex = offset + i + 1;
    const cardText = buildTherapistCard(t, globalIndex);

    const buttons = [];
    if (t.telegram_username) {
      buttons.push(
        Markup.button.url(`💬 Chat with ${t.name}`, `https://t.me/${t.telegram_username}`)
      );
    } else {
      buttons.push(
        Markup.button.url(`💬 Chat with ${t.name}`, `tg://user?id=${t.telegram_id}`)
      );
    }

    if (t.profile_pic_url) {
      try {
        await ctx.replyWithPhoto(t.profile_pic_url, {
          caption: cardText,
          parse_mode: 'MarkdownV2',
          ...Markup.inlineKeyboard([buttons]),
        });
      } catch {
        await ctx.replyWithMarkdownV2(cardText, Markup.inlineKeyboard([buttons]));
      }
    } else {
      await ctx.replyWithMarkdownV2(cardText, Markup.inlineKeyboard([buttons]));
    }
  }

  // Show "More" button if we got a full page
  if (therapists.length === PAGE_SIZE) {
    ctx.session = {
      action: 'browsing',
      lat,
      lng,
      gender: gender || null,
      offset: offset + PAGE_SIZE,
    };
    await ctx.reply(
      `Showing ${offset + 1}–${offset + therapists.length} results near you.`,
      Markup.keyboard([
        ['➕ Show More Therapists'],
        ['🔍 New Search', '🔙 Back'],
      ]).resize()
    );
  } else {
    ctx.session = {};
    await ctx.reply(
      `✅ All ${offset + therapists.length} therapists shown.`,
      Markup.keyboard([['🔍 Find Therapist'], ['🔙 Back']]).resize()
    );
  }
}

bot.hears('➕ Show More Therapists', async (ctx) => {
  const s = ctx.session || {};
  if (s.action !== 'browsing' || !s.lat) {
    await ctx.reply('Please start a new search.');
    return;
  }
  await sendTherapistResults(ctx, s.lat, s.lng, s.gender, s.offset);
});

// ─── REGISTER AS THERAPIST FLOW ───────────────────────────────────────────────
bot.hears(['💼 Register as Therapist', '✏️ Update My Profile'], async (ctx) => {
  const isUpdate = ctx.message.text.includes('Update');

  // Check if already registered
  const { data: existing } = await supabase
    .from('therapists')
    .select('id')
    .eq('telegram_id', ctx.from.id)
    .single();

  if (!existing && isUpdate) {
    await ctx.reply('❌ You are not registered yet. Please register first.');
    return;
  }

  ctx.session = { action: 'reg_name', isUpdate, profile: {} };

  await ctx.reply(
    isUpdate
      ? '✏️ *Update your profile*\n\nEnter your *full name*:'
      : '💼 *Register as a Therapist*\n\nLet\'s set up your profile!\n\nStep 1/5 — Enter your *full name*:',
    { parse_mode: 'Markdown', ...Markup.keyboard([['🔙 Cancel']]).resize() }
  );
});

// Step 1: Name
bot.on('text', async (ctx, next) => {
  const s = ctx.session || {};

  if (s.action === 'reg_name') {
    s.profile.name = ctx.message.text.trim();
    s.action = 'reg_gender';
    ctx.session = s;
    await ctx.reply(
      'Step 2/5 — Select your *gender*:',
      {
        parse_mode: 'Markdown',
        ...Markup.keyboard([['👨 Male', '👩 Female'], ['🔙 Cancel']]).resize(),
      }
    );
    return;
  }

  if (s.action === 'reg_bio') {
    s.profile.bio = ctx.message.text.trim();
    s.action = 'reg_price';
    ctx.session = s;
    await ctx.reply(
      'Step 4/5 — Enter your *service prices*.\n\n' +
      'Format: `CURRENCY AMOUNT` per line\n' +
      'Example:\n`USD 50`\n`INR 2000`\n`EUR 45`\n\n' +
      `Supported: ${CURRENCIES.map(c => c.code).join(', ')}`,
      { parse_mode: 'Markdown', ...Markup.keyboard([['🔙 Cancel']]).resize() }
    );
    return;
  }

  if (s.action === 'reg_price') {
    const lines = ctx.message.text.trim().split('\n');
    const prices = {};
    const errors = [];

    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length !== 2) { errors.push(line); continue; }
      const [code, amount] = parts;
      const currency = CURRENCIES.find(c => c.code === code.toUpperCase());
      if (!currency) { errors.push(`Unknown: ${code}`); continue; }
      const val = parseFloat(amount);
      if (isNaN(val) || val <= 0) { errors.push(`Invalid amount: ${line}`); continue; }
      prices[currency.field] = val;
    }

    if (errors.length > 0) {
      await ctx.reply(
        `⚠️ Some entries had errors:\n${errors.join('\n')}\n\nPlease re-enter all prices correctly.`
      );
      return;
    }

    if (Object.keys(prices).length === 0) {
      await ctx.reply('❌ No valid prices entered. Please try again.');
      return;
    }

    s.profile = { ...s.profile, ...prices };
    s.action = 'reg_photo';
    ctx.session = s;
    await ctx.reply(
      'Step 5/5 — Send your *profile photo*:\n\n_(or type "skip" to skip)_',
      { parse_mode: 'Markdown', ...Markup.keyboard([['⏭️ Skip Photo'], ['🔙 Cancel']]).resize() }
    );
    return;
  }

  if (s.action === 'reg_photo' && ctx.message.text === '⏭️ Skip Photo') {
    await saveTherapistProfile(ctx, s);
    return;
  }

  return next();
});

// Step 2: Gender
bot.hears(['👨 Male', '👩 Female'], async (ctx) => {
  const s = ctx.session || {};
  if (s.action !== 'reg_gender') return;

  s.profile.gender = ctx.message.text.includes('Male') ? 'male' : 'female';
  s.action = 'reg_bio';
  ctx.session = s;
  await ctx.reply(
    'Step 3/5 — Write a short *bio* about your services\n_(e.g. "Deep tissue & relaxation massage specialist, 5 years exp.")_:',
    { parse_mode: 'Markdown', ...Markup.keyboard([['🔙 Cancel']]).resize() }
  );
});

// Step 5: Photo
bot.on('photo', async (ctx) => {
  const s = ctx.session || {};
  if (s.action !== 'reg_photo') return;

  try {
    const photos = ctx.message.photo;
    const fileId = photos[photos.length - 1].file_id;
    const fileLink = await ctx.telegram.getFileLink(fileId);
    s.profile.profile_pic_url = fileLink.href;
    await saveTherapistProfile(ctx, s);
  } catch {
    await ctx.reply('⚠️ Could not process photo. Saving profile without it.');
    await saveTherapistProfile(ctx, s);
  }
});

async function saveTherapistProfile(ctx, s) {
  const telegramId = ctx.from.id;
  const username = ctx.from.username || null;

  const profileData = {
    telegram_id: telegramId,
    telegram_username: username,
    name: s.profile.name,
    gender: s.profile.gender,
    bio: s.profile.bio,
    profile_pic_url: s.profile.profile_pic_url || null,
    updated_at: new Date().toISOString(),
    ...Object.fromEntries(
      CURRENCIES.map(c => [c.field, s.profile[c.field] ?? null])
    ),
  };

  const { error } = await supabase
    .from('therapists')
    .upsert(profileData, { onConflict: 'telegram_id' });

  ctx.session = {};

  if (error) {
    await ctx.reply('❌ Failed to save profile. Please try again.');
    return;
  }

  await ctx.reply(
    `✅ *Profile ${s.isUpdate ? 'updated' : 'registered'} successfully!*\n\n` +
    `👤 Name: ${s.profile.name}\n` +
    `${s.profile.gender === 'male' ? '👨' : '👩'} Gender: ${s.profile.gender}\n\n` +
    `📍 *Next step:* Share your live location so clients can find you!\n\n` +
    `Tap "📍 Update My Live Location" below.`,
    {
      parse_mode: 'Markdown',
      ...Markup.keyboard([
        ['📍 Update My Live Location'],
        ['🔍 Find Therapist', '✏️ Update My Profile'],
      ]).resize(),
    }
  );
}

// ─── UPDATE LIVE LOCATION ─────────────────────────────────────────────────────
bot.hears('📍 Update My Live Location', async (ctx) => {
  const { data: therapist } = await supabase
    .from('therapists')
    .select('id')
    .eq('telegram_id', ctx.from.id)
    .single();

  if (!therapist) {
    await ctx.reply('❌ You need to register first before updating your location.');
    return;
  }

  ctx.session = { action: 'update_location' };
  await ctx.reply(
    '📍 *Share your live location* to appear in client searches.\n\n' +
    '1. Tap the 📎 attachment button\n' +
    '2. Choose "Location"\n' +
    '3. Select "Share My Live Location"\n\n' +
    '⏰ Your location will be active for *2 hours*.',
    { parse_mode: 'Markdown', ...Markup.keyboard([['🔙 Back']]).resize() }
  );
});

// ─── BACK / CANCEL ────────────────────────────────────────────────────────────
bot.hears(['🔙 Back', '🔙 Cancel', '🔍 New Search'], async (ctx) => {
  ctx.session = {};
  await ctx.reply(
    'What would you like to do?',
    Markup.keyboard([
      ['🔍 Find Therapist'],
      ['💼 Register as Therapist', '✏️ Update My Profile'],
      ['📍 Update My Live Location'],
    ]).resize()
  );
});

// ─── Error handling ───────────────────────────────────────────────────────────
bot.catch((err, ctx) => {
  console.error('Bot error:', err);
  ctx.reply('⚠️ Something went wrong. Please try again or type /start');
});

// ─── Launch ───────────────────────────────────────────────────────────────────
bot.launch();
console.log('🤖 MassageBot is running...');

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
