import { NextRequest } from 'next/server';
import { POST } from '@/app/api/certificates/route';
import { authenticate } from '@/lib/api-auth';
import { getSupabaseAdmin } from '@/lib/db';

jest.mock('@/lib/api-auth', () => ({
  authenticate: jest.fn(),
}));

jest.mock('@/lib/db', () => ({
  getSupabaseAdmin: jest.fn(),
}));

jest.mock('next/server', () => {
  const originalModule = jest.requireActual('next/server');
  return {
    ...originalModule,
    NextResponse: {
      json: jest.fn().mockImplementation((body, init) => {
        return {
          status: init?.status || 200,
          json: async () => body,
        };
      }),
    },
  };
});

function makeRequest(body: unknown): NextRequest {
  return {
    json: async () => body,
    headers: new Headers(),
  } as unknown as NextRequest;
}

function mockAdminInsert(result: { data?: unknown; error?: unknown }) {
  const single = jest.fn().mockResolvedValue(result);
  const select = jest.fn().mockReturnValue({ single });
  const insert = jest.fn().mockReturnValue({ select });
  (getSupabaseAdmin as jest.Mock).mockReturnValue({
    from: jest.fn().mockReturnValue({ insert }),
  });
  return insert;
}

describe('POST /api/certificates', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticate as jest.Mock).mockResolvedValue({
      user: { id: 'user-1' },
      accessToken: 'token-1',
    });
  });

  it('requires authentication', async () => {
    (authenticate as jest.Mock).mockResolvedValue(null);
    const res: any = await POST(makeRequest({ recipientName: 'A', wpm: 50, accuracy: 99 }));
    expect(res.status).toBe(401);
  });

  it('rejects below-threshold scores with 422', async () => {
    const res: any = await POST(makeRequest({ recipientName: 'A', wpm: 30, accuracy: 99 }));
    expect(res.status).toBe(422);
  });

  it('returns 503 when the admin client is unavailable', async () => {
    (getSupabaseAdmin as jest.Mock).mockReturnValue(null);
    const res: any = await POST(makeRequest({ recipientName: 'A', wpm: 50, accuracy: 99 }));
    expect(res.status).toBe(503);
  });

  it('issues a certificate bound to the verified user', async () => {
    const insert = mockAdminInsert({
      data: { verification_id: 'BTP-2026-ABC1234567', issued_at: '2026-12-15T00:00:00.000Z' },
    });
    const res: any = await POST(
      makeRequest({
        recipientName: 'Test User',
        wpm: 52,
        accuracy: 98,
        layout: 'bijoy',
        timeElapsedMs: 60000,
      }),
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.data.verificationId).toBe('BTP-2026-ABC1234567');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        recipient_name: 'Test User',
        wpm: 52,
        accuracy: 98,
        layout: 'bijoy',
      }),
    );
  });
});
