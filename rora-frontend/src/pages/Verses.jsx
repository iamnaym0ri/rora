import { Navigate, useNavigate } from "react-router-dom";
import { useState, useEffect, useMemo } from "react";
import "../index.css";
import Contain from "../MainComponents/Contain";
import Carousel from "./Components/carousel";
import ConfirmModal from "./Components/confirm.jsx";
import { useAuth } from "../Auth"; 
import { getVersePreviews } from "../../previews.js";

export default function Verses({ open, close, clear, versename, verseid, versetitle }) {
  const [isOpen, setIsOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const [error, setError] = useState(null);

  const { user, loading } = useAuth();
  const navigate = useNavigate();

  /* ------------------ AUTH GUARDS ------------------ */
  if (loading) return <div>Loading…</div>;
  if (!user) return <Navigate to="/" replace />;

  /* ------------------ PREVIEWS ------------------ */
  const versePreviews = useMemo(() => {
    try {
      const previews = getVersePreviews(user);
      if (!Array.isArray(previews) || previews.length === 0) {
        throw new Error("No verse previews available");
      }
      return previews;
    } catch (err) {
      console.error("Failed to load verse previews:", err);
      setError("Failed to load verses.");
      return [];
    }
  }, [user]);

  /* ------------------ INDEX SAFETY ------------------ */
  useEffect(() => {
    if (current >= versePreviews.length) {
      setCurrent(0);
    }
  }, [current, versePreviews.length]);

  /* ------------------ MODAL CONTROL ------------------ */
  useEffect(() => {
    if (open) setIsOpen(true);
  }, [open]);

  /* ------------------ DERIVED DATA ------------------ */
  const activeVerse = versePreviews[current];

  const verseId = verseid ?? activeVerse?.verseId;
  const verseName = versename ?? activeVerse?.name;
  const verseTitle = versetitle ?? activeVerse?.title;

  /* ------------------ CONFIRM HANDLER ------------------ */
  const handleOnConfirm = () => {
    setIsOpen(false);

    if (!verseId || !verseName) {
      console.error("Invalid verse navigation attempt:", { verseId, verseName });
      setError("Invalid verse selection.");
      return;
    }

    try {
      navigate(`/verse/${verseName}`, {
        state: { verseId }
      });
    } catch (err) {
      console.error("Navigation failed:", err);
      setError("Failed to enter verse.");
    }
  };

  /* ------------------ ERROR STATE ------------------ */
  if (error) {
    return (
      <Contain classN="alignment versesPage">
        <div style={{ color: "red" }}>{error}</div>
      </Contain>
    );
  }

  /* ------------------ RENDER ------------------ */
  return (
    <Contain classN="alignment versesPage" width="100%" height="100%">
      {isOpen && (
        <ConfirmModal
          onConfirm={handleOnConfirm}
          onCancel={() => {
            setIsOpen(false);
            close?.();
          }}
          message={`Do you want to enter the ${verseTitle}`}
        />
      )}

      <Contain classN="vContent" width="100%" height="100%" pad="10px">
        <Carousel
          slides={versePreviews}
          clicked={() => {
            clear?.();
            setIsOpen(true);
          }}
          current={current}
          setCurrent={setCurrent}
        />
      </Contain>
    </Contain>
  );
}
