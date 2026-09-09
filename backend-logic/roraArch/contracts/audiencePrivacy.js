// No purpose has been approved for the optional audience feature in this
// release. An environment variable cannot override this versioned boundary.
export const AUDIENCE_PROCESSING_APPROVED = false;
export function assertAudienceProcessingApproved() {
  if (!AUDIENCE_PROCESSING_APPROVED) throw Object.assign(
    new Error('Audience measurement is paused pending its purpose and privacy review.'),
    { status: 409, code: 'audience_processing_not_approved' },
  );
}
export const AUDIENCE_AVAILABILITY_NOTE = 'Audience measurement is paused pending review. Its protected implementation uses one frozen, approximate snapshot per UTC month with a cumulative disclosure budget. Earlier exact records remain restricted for retention and privacy-request assessment. Missing figures are unavailable.';
