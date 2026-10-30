// PS-SAFE-API-011, server fa6070fd. Only these exact status/code pairs prove
// non-delivery. Other 503s and transport failures remain ambiguous.
export function textScreeningOutcome(error) {
  const { status, data } = error?.response || {};
  // A released item is sent, including a superseded held copy (.6).
  if (data?.state === 'released' || data?.reason === 'operation_committed' || data?.committed === true) return null;
  if (status === 422 && data?.code === 'content_refused') return { refused: true, message: "This message can't be sent", guidelinesPath: '/community-guidelines' };
  if (status === 503 && data?.code === 'text_screening_unavailable') return { refused: false, message: "This can't be sent right now. Try again." };
  return null;
}
