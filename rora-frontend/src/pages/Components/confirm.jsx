export default function ConfirmModal({ onConfirm, onCancel, message, verse }) {
  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        backgroundColor: "rgba(0,0,0,0.5)",
        backdropFilter: "blur(7px)", 
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999999,
      }}
    >
      <div
        style={{
          background: "black",
          padding: "2rem",
          borderRadius: "12px",
          border: "1px solid rgb(255, 255, 255, 0.1)",
          minWidth: "400px", 
          textAlign: "center",
        }}
      >
        <h2 style={{ marginBottom: "1rem" }}>You are about to enter a <br/> ✨Verse✨ </h2>
        <p>{message || "Are you sure you want to proceed?"}</p>
        <div
          style={{
            marginTop: "2rem",
            display: "flex",
            gap: "1rem",
            justifyContent: "center",
          }}
        >
          <button
            onClick={onConfirm}
            style={{
              background: "#041d0886",
              width: "50%",
              color: "white",
              padding: "0.5rem 1rem",
              borderRadius: "7px",
              border: "1px solid rgb(255, 255, 255, 0.1)",
              cursor: "pointer",
              transition: "box-shadow 0.3s",
            }}

            onMouseEnter={(e) =>
              (e.currentTarget.style.border =
                "1px solid rgb(6, 224, 17, 0.3)")
            }
            onMouseLeave={(e) => (e.currentTarget.style.border = "1px solid rgb(255, 255, 255, 0.1)")}
          >
            Yes
          </button>
          <button
            onClick={onCancel}
            style={{
              background: "#1a040486",
              color: "white",
              width: "50%",
              padding: "0.5rem 1rem",
              borderRadius: "7px",
              border: "1px solid rgb(255, 255, 255, 0.1)",
              cursor: "pointer",
            }}
             onMouseEnter={(e) =>
              (e.currentTarget.style.border =
                "1px solid rgb(255, 0, 0, 0.2)")
            }
            onMouseLeave={(e) => (e.currentTarget.style.border = "1px solid rgb(255, 255, 255, 0.1)")}
          >
            Go back
          </button>
        </div>
      </div>
    </div>
  );
}
