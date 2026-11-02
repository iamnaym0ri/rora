import { useCallback, useEffect, useRef, useState } from 'react';

// A bounded origin for the existing recipe journey, not a second route stack.
// Editor guards settle their own close first; this observes that settled close.
export default function useRecipePanelReturn({ verseId, emitIntent, refreshRecipeState, editorOpen }) {
  const [origin, setOrigin] = useState(null);
  const enteredEditor = useRef(false);
  const completeToContent = useCallback(() => {
    setOrigin(null); enteredEditor.current = false;
  }, []);
  const returnToPanel = useCallback(() => {
    if (!origin) return;
    setOrigin(null); enteredEditor.current = false;
    void refreshRecipeState?.({ quiet: true });
    emitIntent?.({ type: 'OPEN_COMMAND_PANEL', from: 'RecipePanelReturn', payload: origin.payload });
  }, [emitIntent, origin, refreshRecipeState]);
  const rememberPanel = useCallback((payload, action) => {
    const next = payload?.commandPanelOrigin;
    if (!next) return;
    enteredEditor.current = false;
    setOrigin({ payload: { initialSection: next.initialSection || 'recipe', initialQuery: next.initialQuery || '' },
      editor: ['new-work', 'edit-profile', 'edit-curator', 'edit-statement'].includes(action) });
  }, []);
  useEffect(() => { setOrigin(null); enteredEditor.current = false; }, [verseId]);
  useEffect(() => {
    if (!origin?.editor) return;
    if (editorOpen) enteredEditor.current = true;
    else if (enteredEditor.current) returnToPanel();
  }, [editorOpen, origin, returnToPanel]);
  return { panelOrigin: origin, rememberPanel, returnToPanel, completeToContent };
}
