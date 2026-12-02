import type { AslGlossToken, AslPlan } from '../types/signai';

export function formatGlossMetadata(token?: AslGlossToken | null): string {
  if (!token) return '';
  const parts: string[] = [];
  if (token.handshape) parts.push(`Handshape: ${token.handshape}`);
  if (token.movement) parts.push(`Motion: ${token.movement}`);
  return parts.join(' · ');
}

export function buildSingleSignReplayPlan(
  token: AslGlossToken,
  subtitle?: string,
): { plan: AslPlan; subtitle: string } {
  return {
    plan: {
      coverage: 'full',
      asl_structure: 'Individual Sign Replay',
      note: formatGlossMetadata(token) || `Replaying sign: ${token.label}`,
      glosses: [token],
    },
    subtitle: subtitle || `Replaying: ${token.label}`,
  };
}
