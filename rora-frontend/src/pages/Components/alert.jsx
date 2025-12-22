import { useState } from "react";

export default function Alert({ message, type = "error", dismissible = false, onClose }) {
  const [visible, setVisible] = useState(true);

  const styles = {
    padding: "1rem",
    borderRadius: "6px",
    marginBottom: "1rem",
    color: type === "error" ? "#721c24" : "#155724",
    backgroundColor: type === "error" ? "#f8d7da" : "#d4edda",
    border: type === "error" ? "1px solid #f5c6cb" : "1px solid #c3e6cb",
    position: "relative",
  };

  const closeBtnStyle = {
    marginTop: "0.75rem",
    padding: "0.3rem 0.8rem",
    borderRadius: "4px",
    border: "none",
    backgroundColor: type === "error" ? "#f5c6cb" : "#c3e6cb",
    color: type === "error" ? "#721c24" : "#155724",
    cursor: "pointer",
    fontWeight: "bold",
  };

  const handleClose = () => {
    setVisible(false);
    if(typeof onClose === "function"){
        onClose();
    }
  }

  if (!visible) return null;

  return (
    <div style={styles}>
        <div>{message}</div>
        {dismissible && (
        <div style={{ marginTop: "0.5rem", textAlign: "right" }}>
            <button onClick={handleClose} style={closeBtnStyle}>
            Dismiss
            </button>
        </div>
        )}
    </div>
  );

}
