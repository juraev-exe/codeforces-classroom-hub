import { NextResponse } from 'next/server';
import { getClientId } from '@/lib/auth';
import { sendTelegramNotification, serverStore } from '@/lib/server-store';
import { escapeHtml } from '@/lib/telegram-utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      academyName,
      contactName,
      emailOrTelegram,
      studentCount,
      tier,
      notes,
      paymentPreference,
      currency,
      billingCycle,
    } = body;

    if (!contactName || !emailOrTelegram) {
      return NextResponse.json(
        { error: 'Contact name and email or Telegram handle are required.' },
        { status: 400 }
      );
    }

    // Public form that messages the teacher
    const limit = await serverStore.checkAndIncrementRateLimit(`inquiry:${getClientId(req)}`, 5);
    if (!limit.allowed) {
      return NextResponse.json({ error: 'Too many messages. Please try again in an hour.' }, { status: 429 });
    }

    const cleanAcademy = String(academyName || 'Not specified').slice(0, 120);
    const cleanContact = String(contactName).slice(0, 100);
    const cleanHandle = String(emailOrTelegram).slice(0, 100);
    const cleanTier = String(tier || 'Academy Pro').slice(0, 60);
    const cleanCount = String(studentCount || '20-50').slice(0, 30);
    const cleanNotes = notes ? String(notes).slice(0, 500) : 'None provided';
    const cleanPayment = String(paymentPreference || 'Card / Stripe').slice(0, 50);
    const cleanCurrency = String(currency || 'USD').slice(0, 10);
    const cleanCycle = String(billingCycle || 'Monthly').slice(0, 20);

    // Dispatch instant high-priority billing & pilot notification to Coach Abubakr via Telegram
    try {
      const tgMessage =
        `💼 <b>New Commercial SaaS Pilot &amp; Billing Inquiry!</b> 🚀\n\n` +
        `🏫 <b>Academy / School:</b> ${escapeHtml(cleanAcademy)}\n` +
        `👤 <b>Contact Person:</b> ${escapeHtml(cleanContact)}\n` +
        `📬 <b>Email / Telegram:</b> <code>${escapeHtml(cleanHandle)}</code>\n` +
        `👥 <b>Expected Cohort:</b> ${escapeHtml(cleanCount)}\n` +
        `📦 <b>Selected Tier:</b> ${escapeHtml(cleanTier)} (${escapeHtml(cleanCycle)})\n` +
        `💳 <b>Preferred Payment:</b> ${escapeHtml(cleanPayment)} [${escapeHtml(cleanCurrency)}]\n` +
        `📝 <b>Notes / Custom Goals:</b> <i>${escapeHtml(cleanNotes)}</i>\n\n` +
        `⏰ <b>Received:</b> ${escapeHtml(new Date().toISOString())}`;

      await sendTelegramNotification(tgMessage);
    } catch (tgErr) {
      console.warn('Failed to dispatch telegram notification for inquiry:', tgErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Your inquiry and billing preferences have been received. Coach Abubakr will send your invoice and launch details via Telegram / Email shortly.',
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to submit inquiry' },
      { status: 500 }
    );
  }
}
