// Release containment. Image-derived aesthetic naming has unresolved audience
// and source-license chains; operational free text is not a safe AI payload.
// No env switch can silently waive those reviews. Re-enable with the bounded
// eligibility/permission implementation and its tests in a separate change.
export function assertLegalInputBoundary(input) {
  if (input?.workload === 'aesthetic_naming' || input?.workload === 'observability') {
    throw Object.assign(new Error('This optional AI workload is temporarily unavailable.'), {
      code: 'ai_input_review_required', retryable: false,
    });
  }
  if ((input?.content || []).some((part) => /image/i.test(String(part?.type || '')))) {
    throw Object.assign(new Error('Image inputs require a verified permission and audience chain.'), {
      code: 'ai_image_review_required', retryable: false,
    });
  }
}

// Recipient named in the current Privacy Policy. A routing override, fallback
// or queued plan cannot silently change the recipient of users' setup text.
// Release 2.2.19g (owner, 16 Nov 2026: "switch verse creation to claude api"):
// the recipient is Anthropic (the Claude API), named in Privacy Policy r15 and in
// Create Verse's About AI setup. OpenAI no longer receives setup text.
export function assertLegalProviderBoundary(workload, provider) {
  if (workload === 'translation' && provider !== 'anthropic') {
    throw Object.assign(new Error('This setup provider needs an updated feature notice and release review.'), { code: 'ai_provider_review_required', retryable: false });
  }
}
