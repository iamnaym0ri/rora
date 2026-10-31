package com.rorasocial.trial;

import com.google.android.play.agesignals.AgeSignalsResult;
import com.google.android.play.agesignals.model.AgeRangeSource;
import com.google.android.play.agesignals.model.AgeSignalsErrorCode;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.SignificantChangeStatus;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.LinkedHashMap;
import java.util.Map;

/** Wire contract age-signal-2026-10-29.2. No local eligibility decision. */
final class PlayAgeSignalMapping {
    private PlayAgeSignalMapping() {}

    static String accessStatus(Integer status) {
        if (status == null) return "unavailable";
        if (status == AgeSignalsStatus.SHARED) return "shared";
        if (status == AgeSignalsStatus.NOT_SHARED) return "declined";
        if (status == AgeSignalsStatus.VERIFICATION_REQUIRED) return "verification_required";
        return "unavailable";
    }

    static String errorStatus(int code) {
        switch (code) {
            case AgeSignalsErrorCode.API_NOT_AVAILABLE:
            case AgeSignalsErrorCode.PLAY_STORE_NOT_FOUND:
            case AgeSignalsErrorCode.PLAY_SERVICES_NOT_FOUND:
            case AgeSignalsErrorCode.PLAY_STORE_VERSION_OUTDATED:
            case AgeSignalsErrorCode.PLAY_SERVICES_VERSION_OUTDATED:
            case AgeSignalsErrorCode.APP_NOT_OWNED:
            case AgeSignalsErrorCode.SDK_VERSION_OUTDATED:
                return "unavailable";
            default: return "error";
        }
    }

    private static String utcDate(Date date, String pattern) {
        SimpleDateFormat format = new SimpleDateFormat(pattern, Locale.ROOT);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(date);
    }

    static Map<String, Object> wire(String status, AgeSignalsResult result, Date observedAt) {
        Map<String, Object> signal = new LinkedHashMap<>();
        signal.put("platform", "android");
        signal.put("source", "google_play_age_signals");
        signal.put("observedAt", utcDate(observedAt, "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'"));
        signal.put("status", status);
        if (!"shared".equals(status)) return signal;
        if (result == null) { signal.put("status", "error"); return signal; }
        signal.put("lowerBound", result.ageLower());
        signal.put("upperBound", result.ageUpper());
        Integer source = result.ageRangeSource();
        String tier = null, provenance = null;
        if (source != null) {
            switch (source) {
                case AgeRangeSource.TIER_A: tier = "TIER_A"; provenance = "self_declared"; break;
                case AgeRangeSource.TIER_B: tier = "TIER_B"; provenance = "guardian_declared"; break;
                case AgeRangeSource.TIER_C: tier = "TIER_C"; provenance = "verified"; break;
                case AgeRangeSource.TIER_D: tier = "TIER_D"; provenance = "verified"; break;
                default: break;
            }
        }
        signal.put("ageRangeSource", tier);
        signal.put("provenance", provenance);
        Integer change = result.significantChangeStatus();
        String changeStatus = null;
        if (change != null) {
            switch (change) {
                case SignificantChangeStatus.APPROVED: changeStatus = "approved"; break;
                case SignificantChangeStatus.PENDING: changeStatus = "pending"; break;
                case SignificantChangeStatus.DECLINED: changeStatus = "declined"; break;
                default: break;
            }
        }
        // Significant-change approval is not app/parental consent or an age.
        signal.put("significantChangeStatus", changeStatus);
        signal.put("significantChangeApprovalDate", result.significantChangeApprovalDate() == null ? null
            : utcDate(result.significantChangeApprovalDate(), "yyyy-MM-dd"));
        signal.put("installId", result.installId());
        return signal;
    }
}
