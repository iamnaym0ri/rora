package com.rorasocial.trial;

import static org.junit.Assert.*;
import org.junit.Test;
import com.google.android.play.agesignals.AgeSignalsResult;
import com.google.android.play.agesignals.model.AgeRangeSource;
import com.google.android.play.agesignals.model.AgeSignalsErrorCode;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.SignificantChangeStatus;
import java.util.Date;
import java.util.Map;

public class PlayAgeSignalMappingTest {
    private static final Date NOW = new Date(0);

    @Test public void accessDoesNotInferAnAdultOrConsent() {
        assertEquals("shared", PlayAgeSignalMapping.accessStatus(AgeSignalsStatus.SHARED));
        assertEquals("declined", PlayAgeSignalMapping.accessStatus(AgeSignalsStatus.NOT_SHARED));
        assertEquals("verification_required", PlayAgeSignalMapping.accessStatus(AgeSignalsStatus.VERIFICATION_REQUIRED));
        assertEquals("unavailable", PlayAgeSignalMapping.accessStatus(AgeSignalsStatus.UNSPECIFIED));
        assertEquals("unavailable", PlayAgeSignalMapping.accessStatus(null));
        for (String status : new String[]{"declined", "verification_required", "error", "unavailable"}) {
            Map<String, Object> wire = PlayAgeSignalMapping.wire(status, AgeSignalsResult.builder().setAgeLower(18).build(), NOW);
            assertFalse(wire.containsKey("lowerBound"));
            assertFalse(wire.containsKey("consentStatus"));
            assertFalse(wire.containsKey("installId"));
        }
    }

    @Test public void rangesAndTiersRetainTheirMeaning() {
        int[] tiers = {AgeRangeSource.TIER_A, AgeRangeSource.TIER_B, AgeRangeSource.TIER_C, AgeRangeSource.TIER_D};
        String[] labels = {"TIER_A", "TIER_B", "TIER_C", "TIER_D"};
        String[] provenances = {"self_declared", "guardian_declared", "verified", "verified"};
        for (int i = 0; i < tiers.length; i++) {
            for (Integer lower : new Integer[]{null, 0, 13, 16, 18}) {
                AgeSignalsResult result = AgeSignalsResult.builder().setAgeLower(lower).setAgeRangeSource(tiers[i]).build();
                Map<String, Object> wire = PlayAgeSignalMapping.wire("shared", result, NOW);
                assertEquals(lower, wire.get("lowerBound"));
                assertNull(wire.get("upperBound"));
                assertEquals(labels[i], wire.get("ageRangeSource"));
                assertEquals(provenances[i], wire.get("provenance"));
                assertFalse(wire.containsKey("consentStatus"));
                assertEquals("1970-01-01T00:00:00.000Z", wire.get("observedAt"));
            }
        }
    }

    @Test public void unknownAndBottomRangeAreNotAdults() {
        Map<String, Object> unknown = PlayAgeSignalMapping.wire("shared", AgeSignalsResult.builder().build(), NOW);
        assertNull(unknown.get("lowerBound")); assertNull(unknown.get("upperBound"));
        assertNull(unknown.get("provenance")); assertNull(unknown.get("significantChangeStatus"));
        assertEquals(15, PlayAgeSignalMapping.wire("shared", AgeSignalsResult.builder().setAgeUpper(15).build(), NOW).get("upperBound"));
        assertEquals("error", PlayAgeSignalMapping.wire("shared", null, NOW).get("status"));
    }

    @Test public void significantChangeIsNotAppConsent() {
        int[] statuses = {SignificantChangeStatus.APPROVED, SignificantChangeStatus.PENDING, SignificantChangeStatus.DECLINED};
        String[] expected = {"approved", "pending", "declined"};
        for (int i = 0; i < statuses.length; i++) {
            Map<String, Object> wire = PlayAgeSignalMapping.wire("shared", AgeSignalsResult.builder()
                .setSignificantChangeStatus(statuses[i]).setSignificantChangeApprovalDate(NOW).setInstallId("fixture-install:1").build(), NOW);
            assertEquals(expected[i], wire.get("significantChangeStatus"));
            assertEquals("1970-01-01", wire.get("significantChangeApprovalDate"));
            assertEquals("fixture-install:1", wire.get("installId"));
            assertFalse(wire.containsKey("consentStatus"));
        }
    }

    @Test public void unavailableInstallAndRetryableFailureStayDistinct() {
        for (int code : new int[]{AgeSignalsErrorCode.API_NOT_AVAILABLE, AgeSignalsErrorCode.PLAY_STORE_NOT_FOUND,
                AgeSignalsErrorCode.PLAY_SERVICES_NOT_FOUND, AgeSignalsErrorCode.PLAY_STORE_VERSION_OUTDATED,
                AgeSignalsErrorCode.PLAY_SERVICES_VERSION_OUTDATED, AgeSignalsErrorCode.APP_NOT_OWNED, AgeSignalsErrorCode.SDK_VERSION_OUTDATED})
            assertEquals("unavailable", PlayAgeSignalMapping.errorStatus(code));
        for (int code : new int[]{AgeSignalsErrorCode.NETWORK_ERROR, AgeSignalsErrorCode.CANNOT_BIND_TO_SERVICE,
                AgeSignalsErrorCode.CLIENT_TRANSIENT_ERROR, AgeSignalsErrorCode.INTERNAL_ERROR, -999})
            assertEquals("error", PlayAgeSignalMapping.errorStatus(code));
    }
}
