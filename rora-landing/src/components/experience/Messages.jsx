import { Icon, Media, Star } from "./Primitives.jsx";
// Messages and calls. The chat on the right is a drawn example with fictional people, like the other examples on
// this page: no screen from a real conversation is shown.
export default function Messages() {
  return (
    <section className="messages-section" id="messages" data-motion-scene>
      <div className="messages-copy">
        <p className="eyebrow">KEEP YOUR PEOPLE CLOSE</p>
        <h2>
          Say it. Show it.
          <br />
          <em>Call.</em>
        </h2>
        <p className="lead">
          Chat one to one or in groups, with photos, videos and GIFs. Reply,
          forward, edit and unsend. Start a voice or video call from a chat; in
          the iPhone and Android apps, it keeps going when you switch to
          another app.
        </p>
      </div>
      <div
        className="chat-mock"
        role="img"
        aria-label="An example chat with Ellis: a shared photo, a reply, and a voice call in progress"
      >
        <div className="chat-mock-bar" aria-hidden="true">
          <Icon name="back" size={18} />
          <span className="avatar avatar-blue">E</span>
          <strong>Ellis</strong>
          <span className="chat-mock-actions">
            <Icon name="chat" size={17} />
          </span>
        </div>
        <div className="chat-mock-body" aria-hidden="true">
          <div className="chat-bubble chat-bubble-them">
            found the little bakery from your story
          </div>
          <div className="chat-bubble chat-bubble-them chat-bubble-photo">
            <Media name="portrait-light" alt="" />
          </div>
          <div className="chat-bubble chat-bubble-you">
            <span className="chat-quote">found the little bakery…</span>
            no way. saving it for saturday
            <small>edited</small>
          </div>
        </div>
        <div className="chat-call" aria-hidden="true">
          <span className="chat-call-dot" />
          <span>
            <strong>Voice call</strong> with Ellis · 02:14
          </span>
          <span className="chat-call-end">End</span>
        </div>
        <Star className="chat-mock-star" />
      </div>
    </section>
  );
}
