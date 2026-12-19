import type { OtpChannel } from "@prisma/client";

/**
 * Modular OTP delivery. Select with OTP_PROVIDER = console | resend | twilio.
 * - console: prints the code in the server terminal (development default)
 * - resend:  emails via Resend HTTP API (RESEND_API_KEY, OTP_EMAIL_FROM)
 * - twilio:  SMS via Twilio REST API (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)
 * Email OTPs fall back to console if the provider is twilio and vice-versa.
 */
export type OtpMessage = { channel: OtpChannel; target: string; code: string };

interface OtpSender {
  send(msg: OtpMessage): Promise<void>;
}

const consoleSender: OtpSender = {
  async send({ channel, target, code }) {
    const line = "═".repeat(46);
    console.log(
      `\n\x1b[35m╔${line}╗\n║  🔐 CAMPUS DATE OTP (${channel.padEnd(5)})                  ║\n║  To:   ${target.padEnd(38)}║\n║  Code: \x1b[1m${code}\x1b[22m                                ║\n╚${line}╝\x1b[0m\n`,
    );
  },
};

const resendSender: OtpSender = {
  async send({ target, code }) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.OTP_EMAIL_FROM ?? "Campus Date <onboarding@resend.dev>",
        to: [target],
        subject: `Your Campus Date code: ${code}`,
        html: `<div style="font-family:sans-serif"><h2>💖 Campus Date</h2><p>Your login code is</p><p style="font-size:32px;font-weight:800;letter-spacing:6px">${code}</p><p>It expires in 10 minutes.</p></div>`,
      }),
    });
    if (!res.ok) throw new Error(`Resend failed: ${res.status} ${await res.text()}`);
  },
};

const twilioSender: OtpSender = {
  async send({ target, code }) {
    const sid = process.env.TWILIO_ACCOUNT_SID!;
    const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        To: target,
        From: process.env.TWILIO_FROM_NUMBER ?? "",
        Body: `Your Campus Date code is ${code}. It expires in 10 minutes.`,
      }),
    });
    if (!res.ok) throw new Error(`Twilio failed: ${res.status} ${await res.text()}`);
  },
};

function pickSender(channel: OtpChannel): OtpSender {
  const provider = (process.env.OTP_PROVIDER ?? "console").toLowerCase();
  if (provider === "resend" && channel === "EMAIL") return resendSender;
  if (provider === "twilio" && channel === "PHONE") return twilioSender;
  return consoleSender;
}

export async function sendOtp(msg: OtpMessage) {
  await pickSender(msg.channel).send(msg);
}
