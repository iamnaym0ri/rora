import { useMemo, useState } from "react";
import {
  buildNeutralOverride,
  isOverrideActive,
  OVERRIDE_FIELD_DEFINITIONS,
} from "../lib/verseSettingsRegistry.js";
import VerseOverrideEditorModal from "./VerseOverrideEditorModal.jsx";
import VerseOverrideTable from "./VerseOverrideTable.jsx";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";

export default function VerseOverridesSection({
  sectionKey = "overrides",
  title = "Overrides",
  description = "Per-verse override manager for joined verses.",
  joinedRows = [],
  draftOverrides = {},
  draftVerseSystem,
  errorByKeyPath,
  saving = false,
  onSaveOverride,
  onResetOverrideField,
  onResetOverride,
  allowReset = false,
  registerSectionRef,
}) {
  const [modal, setModal] = useState({ open: false, verseKey: "", verseLabel: "" });

  const modalState = useMemo(() => {
    if (!modal.open || !modal.verseKey) return null;
    return {
      ...modal,
      raw: draftOverrides?.[modal.verseKey] || {},
      fallback: buildNeutralOverride(draftVerseSystem),
    };
  }, [draftOverrides, draftVerseSystem, modal]);

  const modalFields = useMemo(() => {
    if (!modalState) return OVERRIDE_FIELD_DEFINITIONS;
    const allowedFieldMap = new Map(OVERRIDE_FIELD_DEFINITIONS.map((field) => [field.key, field]));
    const rawKeys = Object.keys(modalState.raw || {}).filter((key) => allowedFieldMap.has(key));
    if (rawKeys.length === 0) return OVERRIDE_FIELD_DEFINITIONS;
    return rawKeys.map((key) => allowedFieldMap.get(key)).filter(Boolean);
  }, [modalState]);

  return (
    <>
      <VerseSettingsSectionCard
        id={`verse-settings-${sectionKey}`}
        sectionKey={sectionKey}
        title={title}
        description={description}
        innerRef={(node) => registerSectionRef(sectionKey, node)}
      >
        <p className="main-verse-root-card-helper">
          This is system-level override management. It does not edit subaccount profile settings.
        </p>
        <VerseOverrideTable
          joinedVerses={joinedRows}
          draftOverrides={draftOverrides}
          isOverrideActive={(verseKey) => isOverrideActive(draftOverrides?.[verseKey], draftVerseSystem)}
          onResetAll={allowReset ? onResetOverride : undefined}
          saving={saving}
          onEdit={(verseKey) => {
            const verse = joinedRows.find((row) => row.verseKey === verseKey);
            setModal({
              open: true,
              verseKey,
              verseLabel: verse?.label || verseKey,
            });
          }}
        />
      </VerseSettingsSectionCard>

      <VerseOverrideEditorModal
        open={!!modalState}
        verseKey={modalState?.verseKey || ""}
        verseLabel={modalState?.verseLabel || ""}
        fields={modalFields}
        initialOverride={modalState?.raw || {}}
        fallbackOverride={modalState?.fallback || {}}
        saving={saving}
        errorByKeyPath={errorByKeyPath}
        onClose={() => setModal({ open: false, verseKey: "", verseLabel: "" })}
        onSave={async (nextOverride) => {
          if (!modalState?.verseKey || typeof onSaveOverride !== "function") return;
          const minimalOverride = {};
          for (const [key, value] of Object.entries(nextOverride || {})) {
            const fallbackValue = modalState?.fallback?.[key];
            if (value !== fallbackValue) {
              minimalOverride[key] = value;
            }
          }

          const ok = await onSaveOverride(modalState.verseKey, minimalOverride);
          if (ok) {
            setModal({ open: false, verseKey: "", verseLabel: "" });
          }
        }}
        onResetField={allowReset ? async (fieldKey) => {
          if (!modalState?.verseKey || typeof onResetOverrideField !== "function") return;
          await onResetOverrideField(modalState.verseKey, fieldKey);
        } : undefined}
        onReset={allowReset ? async () => {
          if (!modalState?.verseKey || typeof onResetOverride !== "function") return;
          const ok = await onResetOverride(modalState.verseKey);
          if (ok) {
            setModal({ open: false, verseKey: "", verseLabel: "" });
          }
        } : undefined}
      />
    </>
  );
}
