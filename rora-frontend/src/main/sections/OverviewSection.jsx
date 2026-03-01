import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  Circle,
  Code,
  Compass,
  FolderGit2,
  Image,
  LayoutGrid,
  List,
  MessageCircle,
  MessagesSquare,
  Palette,
  Sparkles,
  Star,
  Tv,
} from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../axios.jsx";
import {
  resolveCockpitDetailRenderer,
  resolveCockpitSlotRenderer,
} from "../contracts/rendererRegistry.js";
import { getVerseMeta, mergeVerseMetadata, normalizeVerseKey } from "../utils/verseVisuals.js";
import { useMain } from "../useMain.js";

const PANEL_ICON_MAP = {
  Bell,
  Circle,
  Code,
  Compass,
  FolderGit2,
  Image,
  LayoutGrid,
  List,
  MessageCircle,
  MessagesSquare,
  Palette,
  Sparkles,
  Star,
  Tv,
};

function panelIcon(panelName) {
  const Icon = PANEL_ICON_MAP[panelName] || Circle;
  return Icon;
}

function normalizeCockpit(data) {
  const visible = Array.isArray(data?.visible) ? data.visible : [];
  const overflow = Array.isArray(data?.overflow) ? data.overflow : [];
  const deactivated = Array.isArray(data?.deactivated) ? data.deactivated : [];
  return { visible, overflow, deactivated };
}

export default function OverviewSection() {
  const { user } = useMain();
  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [cockpit, setCockpit] = useState({ visible: [], overflow: [], deactivated: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedSubId, setSelectedSubId] = useState(null);
  const [selectedPanelKey, setSelectedPanelKey] = useState("");
  const [showOverflow, setShowOverflow] = useState(false);

  const [editMode, setEditMode] = useState(false);
  const [slotDraft, setSlotDraft] = useState(["", "", "", "", ""]);
  const [savingSlots, setSavingSlots] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deactivatePrompt, setDeactivatePrompt] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState("");
  const [deactivateDuration, setDeactivateDuration] = useState("7 days");

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadCockpit = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get("/rora/main/cockpit");
      const next = normalizeCockpit(res.data);
      setCockpit(next);
      const first = next.visible[0] || next.overflow[0] || next.deactivated[0] || null;
      if (first) {
        setSelectedSubId(first.id);
        const firstPanel = Array.isArray(first.panels) && first.panels.length > 0 ? first.panels[0].panelKey : "";
        setSelectedPanelKey(firstPanel);
      } else {
        setSelectedSubId(null);
        setSelectedPanelKey("");
      }
      const draft = [...next.visible.slice(0, 5).map((row) => String(row.id)), "", "", "", "", ""].slice(0, 5);
      setSlotDraft(draft);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load cockpit.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
    loadCockpit();
  }, [loadCockpit, loadMetadata]);

  const activeAccounts = useMemo(
    () => [...(cockpit.visible || []), ...(cockpit.overflow || [])],
    [cockpit]
  );

  const visibleSlots = useMemo(() => {
    const slots = [...(cockpit.visible || [])].slice(0, 5);
    while (slots.length < 5) slots.push(null);
    return slots;
  }, [cockpit.visible]);

  const selectedSubaccount = useMemo(() => (
    [...activeAccounts, ...(cockpit.deactivated || [])].find((row) => String(row.id) === String(selectedSubId)) || null
  ), [activeAccounts, cockpit.deactivated, selectedSubId]);

  const selectedPanels = useMemo(() => (
    Array.isArray(selectedSubaccount?.panels) ? [...selectedSubaccount.panels] : []
  ), [selectedSubaccount]);

  useEffect(() => {
    if (!selectedPanels.length) {
      setSelectedPanelKey("");
      return;
    }
    if (!selectedPanels.some((panel) => panel.panelKey === selectedPanelKey)) {
      setSelectedPanelKey(selectedPanels[0].panelKey);
    }
  }, [selectedPanelKey, selectedPanels]);

  const selectedPanel = selectedPanels.find((panel) => panel.panelKey === selectedPanelKey) || null;

  const DetailRenderer = resolveCockpitDetailRenderer(selectedSubaccount?.verseKey);

  const updateSlotDraft = useCallback((slotIndex, subId) => {
    setSlotDraft((prev) => {
      const next = [...prev];
      next[slotIndex] = subId;
      return next;
    });
  }, []);

  const saveSlotOrder = useCallback(async () => {
    const slotMap = slotDraft
      .map((id, idx) => ({ subaccountId: Number(id), slot: idx }))
      .filter((row) => Number.isFinite(row.subaccountId));
    if (slotMap.length === 0) {
      toast.error("Assign at least one slot.");
      return;
    }
    setSavingSlots(true);
    try {
      await axios.post("/rora/main/cockpit/slots", { slotMap });
      toast.success("Visible slot order updated.");
      setEditMode(false);
      await loadCockpit();
    } catch {
      toast.error("Failed to update slots.");
    } finally {
      setSavingSlots(false);
    }
  }, [loadCockpit, slotDraft]);

  const setDefault = useCallback(async () => {
    if (!selectedSubaccount?.id) return;
    try {
      await axios.post("/rora/main/cockpit/default", { subaccountId: selectedSubaccount.id });
      toast.success("Default subaccount updated.");
      await loadCockpit();
    } catch {
      toast.error("Failed to set default.");
    }
  }, [selectedSubaccount?.id, loadCockpit]);

  const togglePin = useCallback(async () => {
    if (!selectedSubaccount?.id) return;
    try {
      await axios.post("/rora/main/cockpit/pin", { subaccountId: selectedSubaccount.id });
      await loadCockpit();
    } catch {
      toast.error("Failed to update pin.");
    }
  }, [selectedSubaccount?.id, loadCockpit]);

  const deactivateSubaccount = useCallback(async () => {
    if (!selectedSubaccount?.id) return;
    try {
      await axios.post("/rora/main/cockpit/deactivate", {
        subaccountId: selectedSubaccount.id,
        duration: deactivateDuration,
        reason: deactivateReason,
      });
      toast.success("Subaccount deactivated.");
      setDeactivatePrompt(false);
      setDeactivateReason("");
      setDeactivateDuration("7 days");
      await loadCockpit();
    } catch {
      toast.error("Failed to deactivate subaccount.");
    }
  }, [deactivateDuration, deactivateReason, loadCockpit, selectedSubaccount?.id]);

  if (loading) {
    return (
      <section className="main-section main-overview-section">
        <div className="main-empty-state">
          <p>Loading cockpit...</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="main-section main-overview-section">
        <div className="main-empty-state is-error">
          <p>{error}</p>
          <button type="button" onClick={loadCockpit}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section className="main-section main-overview-section">
      <div className="main-section-head">
        <h2>Overview Cockpit</h2>
        <p>Subaccount constellation command deck with five visible orbit slots.</p>
      </div>

      <div className="main-cockpit-layout">
        <div className="main-cockpit-orbit">
          <div className="main-account-core">
            <p>Main Account</p>
            <h3>@{user?.username || "you"}</h3>
          </div>

          {visibleSlots.map((slot, index) => {
            const meta = getVerseMeta(slot?.verseKey, metaMap);
            const SlotRenderer = resolveCockpitSlotRenderer(slot?.verseKey);
            return (
              <div key={`slot-${index}`} className={`main-orbit-slot slot-${index + 1}`}>
                <SlotRenderer
                  slot={slot}
                  meta={meta}
                  selected={String(selectedSubId) === String(slot?.id)}
                  empty={!slot}
                  onClick={() => slot && setSelectedSubId(slot.id)}
                />
                <span className="main-orbit-label">
                  {slot ? `${meta.displayName} Sub Account` : "Empty slot"}
                </span>
              </div>
            );
          })}

          {cockpit.overflow.length > 0 ? (
            <button type="button" className="main-overflow-btn" onClick={() => setShowOverflow((v) => !v)}>
              +{cockpit.overflow.length}
            </button>
          ) : null}
        </div>

        <aside className="main-cockpit-detail">
          <div className="main-cockpit-detail-head">
            <div>
              <h3>{selectedSubaccount?.verseName || "Select a subaccount"}</h3>
              <p>{selectedSubaccount?.profileData?.displayName || selectedSubaccount?.profileData?.username || ""}</p>
            </div>
            <button type="button" className="main-icon-btn" onClick={() => setMenuOpen((v) => !v)}>•••</button>
          </div>

          {menuOpen && selectedSubaccount ? (
            <div className="main-cockpit-menu">
              <button type="button" onClick={setDefault}>Set Default</button>
              <button type="button" onClick={togglePin}>{selectedSubaccount.isPinned ? "Unpin" : "Pin"}</button>
              <button type="button" className="danger" onClick={() => setDeactivatePrompt(true)}>Deactivate</button>
            </div>
          ) : null}

          {selectedSubaccount ? (
            <>
              <DetailRenderer slot={selectedSubaccount} panel={selectedPanel} />
              {selectedSubaccount.state === "deactivated" ? (
                <p className="main-deactivated-note">Red status active: this subaccount is deactivated.</p>
              ) : null}
            </>
          ) : (
            <div className="main-empty-state">
              <p>Select a subaccount to inspect details.</p>
            </div>
          )}

          <div className="main-state-strip">
            {selectedPanels.map((panel) => {
              const Icon = panelIcon(panel.icon);
              const active = panel.panelKey === selectedPanelKey;
              return (
                <button
                  key={panel.panelKey}
                  type="button"
                  className={`main-state-strip-btn${active ? " is-active" : ""}`}
                  onClick={() => setSelectedPanelKey(panel.panelKey)}
                  title={panel.label}
                >
                  <Icon size={14} />
                  <span>{panel.label}</span>
                </button>
              );
            })}
          </div>

          {showOverflow && cockpit.overflow.length > 0 ? (
            <div className="main-overflow-panel">
              <p>Overflow subaccounts</p>
              {cockpit.overflow.map((row) => {
                const meta = getVerseMeta(normalizeVerseKey(row.verseKey), metaMap);
                return (
                  <button key={`overflow-${row.id}`} type="button" onClick={() => setSelectedSubId(row.id)}>
                    {meta.displayName} Sub Account
                  </button>
                );
              })}
              {cockpit.deactivated.length > 0 ? (
                <>
                  <p className="main-overflow-subtitle">Deactivated</p>
                  {cockpit.deactivated.map((row) => (
                    <button key={`deact-${row.id}`} type="button" className="is-deactivated" onClick={() => setSelectedSubId(row.id)}>
                      {row.verseName} ({row?.deactivationMeta?.duration || "indefinite"})
                    </button>
                  ))}
                </>
              ) : null}
            </div>
          ) : null}
        </aside>
      </div>

      <div className="main-cockpit-edit-row">
        <button type="button" onClick={() => setEditMode((v) => !v)}>
          {editMode ? "Cancel Reorder" : "Edit Visible Slots"}
        </button>
      </div>

      {editMode ? (
        <div className="main-cockpit-edit">
          <p>Pick which subaccounts occupy the five visible orbit slots.</p>
          <div className="main-cockpit-slot-edit-grid">
            {[0, 1, 2, 3, 4].map((slotIdx) => (
              <label key={`edit-${slotIdx}`}>
                Slot {slotIdx + 1}
                <select
                  value={slotDraft[slotIdx] || ""}
                  onChange={(e) => updateSlotDraft(slotIdx, e.target.value)}
                >
                  <option value="">Empty</option>
                  {activeAccounts.map((row) => (
                    <option key={`opt-${row.id}`} value={row.id}>
                      {row.verseName} Sub Account
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button type="button" onClick={saveSlotOrder} disabled={savingSlots}>
            {savingSlots ? "Saving..." : "Save Slot Layout"}
          </button>
        </div>
      ) : null}

      {deactivatePrompt && selectedSubaccount ? (
        <div className="main-modal-overlay">
          <div className="main-modal-card">
            <h4>Deactivate {selectedSubaccount.verseName} subaccount?</h4>
            <label>
              Duration
              <select value={deactivateDuration} onChange={(e) => setDeactivateDuration(e.target.value)}>
                <option>24 hours</option>
                <option>7 days</option>
                <option>30 days</option>
                <option>Until manually reactivated</option>
              </select>
            </label>
            <label>
              Reason
              <textarea
                rows={3}
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="Optional reason..."
              />
            </label>
            <div className="main-modal-actions">
              <button type="button" onClick={() => setDeactivatePrompt(false)}>Cancel</button>
              <button type="button" className="danger" onClick={deactivateSubaccount}>Deactivate</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
