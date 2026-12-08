/**
 * ClassPulse — Credential-Safe CLI SMTP Connectivity & Test Email Verifier
 *
 * Usage:
 *   npm run verify:smtp
 *   npm run verify:smtp -- --to=recipient@example.com
 *
 * Never prints SMTP_PASSWORD, SMTP_USER, or raw credentials.
 */

import 'dotenv/config';
import {
  validateSmtpConfig,
  verifySmtpConnection,
  sendSmtpDiagnosticTestEmail,
} from '../src/services/emailService.js';

async function main() {
  const toArg = process.argv.find((arg) => arg.startsWith('--to='));
  const targetEmail = toArg ? toArg.slice(5).trim() : '';

  const validation = validateSmtpConfig();
  console.log('[ClassPulse SMTP Check] Configuration validation:');
  console.log(`  Configured : ${validation.configured ? 'YES' : 'NO'}`);
  console.log(`  Port       : ${validation.port ?? 'unset'}`);
  console.log(`  Secure TLS : ${validation.secure === null ? 'unset' : String(validation.secure)}`);
  console.log(`  From Name  : ${validation.fromName}`);

  if (validation.missingVariables.length > 0) {
    console.error(`  Missing    : ${validation.missingVariables.join(', ')}`);
  }
  if (validation.warnings.length > 0) {
    validation.warnings.forEach((w) => console.warn(`  Warning    : ${w}`));
  }

  if (!validation.configured) {
    console.error('\n[FAILED] Configure the missing SMTP environment variables and re-run.');
    process.exit(1);
  }

  console.log('\n[ClassPulse SMTP Check] Testing live SMTP handshake & authentication...');
  const conn = await verifySmtpConnection();
  if (!conn.ok) {
    console.error(`[FAILED] ${conn.error}`);
    process.exit(1);
  }
  console.log(`[OK] ${conn.message} (${conn.latencyMs}ms)`);

  if (targetEmail) {
    console.log(`\n[ClassPulse SMTP Check] Sending real diagnostic test email to ${targetEmail}...`);
    const sent = await sendSmtpDiagnosticTestEmail({
      to: targetEmail,
      requestedByName: 'ClassPulse CLI Diagnostic',
    });
    console.log(`[OK] Email accepted by SMTP server (messageId=${sent.messageId || 'n/a'}).`);
  } else {
    console.log('\nTip: Pass -- --to=your-email@example.com to send a real diagnostic test email.');
  }
}

main().catch((err) => {
  console.error('[ClassPulse SMTP Check Error]:', err.message);
  process.exit(1);
});
