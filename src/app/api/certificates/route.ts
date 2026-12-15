// Certificate issuance: mints a server-side verification id and inserts a
// real row, so /verify/<id> can resolve it. Writes go through the
// service-role client because migration 005 intentionally grants no INSERT
// policy to anon/authenticated roles (see db/migrations/005_*.sql).
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { z } from 'zod';
import { authenticate } from '@/lib/api-auth';
import { getSupabaseAdmin } from '@/lib/db';

const issueSchema = z.object({
  recipientName: z.string().trim().min(1, 'নাম দিন').max(80),
  wpm: z.number().min(40, 'সনদের জন্য সর্বনিম্ন ৪০ WPM প্রয়োজন').max(400),
  gpm: z.number().min(0).max(400).optional(),
  accuracy: z.number().min(95, 'সনদের জন্য সর্বনিম্ন ৯৫% নির্ভুলতা প্রয়োজন').max(100),
  layout: z.string().trim().max(40).optional(),
  timeElapsedMs: z.number().int().min(2000).max(10 * 60 * 60 * 1000).optional(),
});

function makeVerificationId(): string {
  return `BTP-${new Date().getFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticate(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'সনদ পেতে লগইন করুন' },
        { status: 401 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'অকার্যকর অনুরোধ: JSON পড়া যায়নি' },
        { status: 422 },
      );
    }

    const parsed = issueSchema.safeParse(body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return NextResponse.json(
        { success: false, error: first?.message ?? 'অকার্যকর অনুরোধ' },
        { status: 422 },
      );
    }

    // Implausible burst guard, mirroring /api/user-progress.
    const { timeElapsedMs, wpm } = parsed.data;
    if (timeElapsedMs !== undefined && timeElapsedMs < 2000 && wpm >= 200) {
      return NextResponse.json(
        { success: false, error: 'অকার্যকর সেশন: এত কম সময়ে এত গতি সম্ভব নয়' },
        { status: 422 },
      );
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'সার্টিফিকেট ইস্যু সার্ভিস এই মুহূর্তে উপলব্ধ নেই' },
        { status: 503 },
      );
    }

    const { recipientName, gpm, accuracy, layout } = parsed.data;
    const roundedWpm = Math.round(wpm);
    const roundedGpm = gpm === undefined ? null : Math.round(gpm);
    const issuedAt = new Date().toISOString();

    // Retry only on verification_id collisions (unique constraint).
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const verificationId = makeVerificationId();
      const { data, error } = await admin
        .from('certificates')
        .insert({
          verification_id: verificationId,
          user_id: auth.user.id,
          recipient_name: recipientName,
          gpm: roundedGpm,
          wpm: roundedWpm,
          accuracy: Math.round(accuracy),
          layout: layout ?? null,
          issued_at: issuedAt,
        })
        .select('verification_id, issued_at')
        .single();

      if (!error && data) {
        return NextResponse.json(
          {
            success: true,
            data: {
              verificationId: data.verification_id,
              recipientName,
              wpm: roundedWpm,
              gpm: roundedGpm,
              accuracy: Math.round(accuracy),
              layout: layout ?? null,
              issuedAt: data.issued_at ?? issuedAt,
            },
          },
          { status: 201 },
        );
      }

      if (error?.code !== '23505') {
        console.error('Certificate insert failed:', error);
        // PGRST205 = table missing from schema cache (migration not applied).
        if (error?.code === 'PGRST205') {
          return NextResponse.json(
            { success: false, error: 'সার্টিফিকেট সিস্টেম সেটআপ হয়নি (migration 005 প্রয়োগ করুন)' },
            { status: 503 },
          );
        }
        return NextResponse.json(
          { success: false, error: 'সার্টিফিকেট তৈরি করা যায়নি' },
          { status: 500 },
        );
      }
    }

    return NextResponse.json(
      { success: false, error: 'সার্টিফিকেট তৈরি করা যায়নি, আবার চেষ্টা করুন' },
      { status: 500 },
    );
  } catch (error) {
    console.error('Error in POST /api/certificates:', error);
    return NextResponse.json(
      { success: false, error: 'সার্টিফিকেট তৈরি করা যায়নি' },
      { status: 500 },
    );
  }
}
