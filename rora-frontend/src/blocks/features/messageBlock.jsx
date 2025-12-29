import { useEffect, useState } from "react";
import axios from "../../axios.jsx";

export default function MessagingBlock({
  verseId,
  mode = "dm",        // future-proof
  height = "400px"
}) {
  const [threads, setThreads] = useState([]);
  const [activeThread, setActiveThread] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!verseId) return;

    let cancelled = false;

    axios.get(`/verses/messages?verseId=${verseId}`)
      .then(res => {
        if (!cancelled) {
          setThreads(res.data.threads || []);
        }
      })

      .catch(err => {
        if (!cancelled) {
          console.error("Failed to load messages:", err);
        }
      });

      return () => {
        cancelled = true;
      };
    }, [verseId]);


  return (
    <div style={{ display: "flex", height }}>
      <aside style={{ width: "30%" }}>
        {threads.map(t => (
          <div key={t.id} onClick={() => setActiveThread(t)}>
            {t.name}
          </div>
        ))}
      </aside>

      <main style={{ flex: 1 }}>
        {activeThread ? (
          <>
            <div className="messages">
              {activeThread.messages?.map(m => (
                <div key={m.id}>{m.content}</div>
              ))}
            </div>
            <input
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Type…"
            />
            <button onClick={() => console.log("message sent!")}>Send</button>
          </>
        ) : (
          <p>Select a conversation</p>
        )}
      </main>
    </div>
  );
}
