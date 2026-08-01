// Variant Layer — Design Studio DS-R3 — registry control boundary.
//
// The only path from a contract's `controlKey` to an editor. An incompatible
// key never reaches a loader at all: compatibility is decided first, and only a
// supported property gets its module fetched. A control that throws is caught
// here so a single bad row cannot take the inspector down with it.

import { Component, useEffect, useState } from "react";
import { UnsupportedControl } from "./controls/shadowAndResourceControls.jsx";

class ControlErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <UnsupportedControl
          controlKey={this.props.controlKey}
          reason="Its editor failed to render."
        />
      );
    }
    return this.props.children;
  }
}

const REASONS = Object.freeze({
  unknown_control_key: "This Studio's control registry does not know that key.",
  incompatible_value_kind: "Its value kind is not one this control family accepts.",
  incompatible_unit: "Its unit is not one this control family accepts.",
  incompatible_scope: "It is not editable at the selected target.",
  incompatible_contract_version: "The contract's registry version is not supported here.",
  unknown_registry_version: "The contract's registry version is not supported here.",
  test_only_entry_in_production_eligibility: "That control is test-only and not production-eligible.",
  loader_unavailable: "Its editor module is unavailable in this build.",
  loader_key_mismatch: "Its editor module did not match the registry entry.",
});

export function RegistryControlBoundary({
  property,
  controlRegistry,
  value,
  copy,
  onChange,
  disabled,
  describedBy,
}) {
  const [module, setModule] = useState(null);
  const [failureCode, setFailureCode] = useState(null);

  const available = property.controlAvailable;

  useEffect(() => {
    let cancelled = false;
    if (!available) {
      setModule(null);
      setFailureCode(property.diagnostics?.[0]?.code || "unknown_control_key");
      return () => { cancelled = true; };
    }
    setFailureCode(null);
    controlRegistry.load(property.controlKey)
      .then((loaded) => {
        if (!cancelled) setModule(() => loaded);
      })
      .catch((error) => {
        if (!cancelled) setFailureCode(error?.code || "loader_unavailable");
      });
    return () => { cancelled = true; };
  }, [property.controlKey, available, controlRegistry, property.diagnostics]);

  if (failureCode) {
    return (
      <UnsupportedControl
        controlKey={property.controlKey}
        reason={REASONS[failureCode] || "It is unavailable in this Studio version."}
        describedBy={describedBy}
      />
    );
  }
  if (!module) return <div className="stc-pending" aria-hidden="true" />;

  const Control = module.Control;
  return (
    <ControlErrorBoundary controlKey={property.controlKey}>
      <Control
        value={value}
        schema={property.valueSchema}
        copy={copy}
        onChange={onChange}
        disabled={disabled}
        describedBy={describedBy}
      />
    </ControlErrorBoundary>
  );
}
