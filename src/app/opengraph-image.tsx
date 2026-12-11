import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'বাংলা টাইপিং মাস্টার — অনলাইন বাংলা টাইপিং টেস্ট, কোর্স ও প্র্যাকটিস';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * Generated social card. English-only heading keeps glyphs reliable across
 * every crawler renderer; the Bangla brand line is decorative and optional.
 */
export default function OpengraphImage(): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: 'linear-gradient(135deg, #ecfdf5 0%, #ffffff 55%, #f0fdfa 100%)',
          color: '#064e3b',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: '#059669',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 30,
              fontWeight: 700,
            }}
          >
            BT
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.5 }}>
              Bangla Typing Master
            </span>
            <span style={{ fontSize: 20, color: '#047857' }}>typing.onuron.org</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 70, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05 }}>
            Learn Bangla Typing.
          </div>
          <div style={{ fontSize: 70, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05 }}>
            Measure Your Speed.
          </div>
          <div style={{ fontSize: 28, color: '#065f46', marginTop: 10 }}>
            61 lessons · Avro / Bijoy / BanglaWord · WPM &amp; GPM · Free certificate
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14 }}>
          {['13 Levels', 'Grapheme Engine', 'Verified Certificate'].map((label) => (
            <div
              key={label}
              style={{
                padding: '12px 22px',
                borderRadius: 999,
                border: '2px solid #a7f3d0',
                background: '#ffffff',
                fontSize: 22,
                fontWeight: 600,
                color: '#047857',
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
