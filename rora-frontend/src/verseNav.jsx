import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { useLocation, useParams } from "react-router-dom";
import { useState, useEffect } from "react";
import { VerseContext } from "./verseContext.js";
import axios from "./axios.jsx";
import Verse from "./Verse.jsx";


export default function VerseNav() {
  const { verseName } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();

  const [rawPayload, setRawPayload] = useState(null);

  const verseIdFromState = state?.verseId;
  const [resolvedVerseId, setResolvedVerseId] = useState(null);

  useEffect(() => {
    if (verseIdFromState) {
        setResolvedVerseId(verseIdFromState);
        return;
    }

    // fallback for refresh / direct entry
    const resolveVerse = async () => {
        try {
            const res = await axios.get(`/verses/resolve/${verseName}`);
            setResolvedVerseId(res.data.verseId);
        } catch (err) {
            console.error("Failed to resolve verseId:", err);
        }
    };

    resolveVerse();
  }, [verseIdFromState, verseName]);


  useEffect(() => {
    if (!resolvedVerseId) return;

    const fetchVerse = async () => {
      try {
        const res = await axios.post(`/verses/enter/${resolvedVerseId}`, {
          verseName
        });

        setRawPayload(res.data);
      } catch (err) {
        console.error("Failed to load verse:", err);
      }
    };

    fetchVerse();
  }, [resolvedVerseId, verseName]);

  if (!rawPayload) {
    return <div>Entering verse…</div>;
  }

  const { verse, subAcc } = rawPayload;

  return (
   <VerseContext.Provider
      value={{
        verseName,
        userSubAccount: subAcc,
        navigate
      }}
    >
      <Routes>
        <Route path="/" element={<Navigate to="feed" />} />

        <Route
          path="feed"
          element={<Verse payload={verse.routes.feed} />}
        />

        <Route
          path="profile/:id"
          element={<Verse payload={verse.routes.profile} />}
        />

        <Route
          path="messages"
          element={<Verse payload={verse.routes.messages} />}
        />
      </Routes>
    </VerseContext.Provider>
  );
}
