"""Safety + FAQ lines follow the live interim notices (private-spaces-terms / private-spaces-interim, from 25 Nov 2026),
which replace the base Terms r13 / Privacy r20 text on text checks, held messages and DM nudity checks."""

def edit(p, pairs):
    s = open(p, encoding='utf-8').read()
    for a, b in pairs:
        assert a in s, (p, a[:70])
        s = s.replace(a, b, 1)
    open(p, 'w', encoding='utf-8', newline='\n').write(s)


safety = r'C:\rw\landing\rora-landing\src\components\experience\Safety.jsx'
edit(safety, [
    ('''// Every line here follows Rora's Terms and Privacy Policy (the versions in force from 2 December 2026) and the
// Community Guidelines; see the landing refresh receipt's claim table. Never a guarantee, never more than they say.''',
     '''// Every line here follows Rora's Terms and Privacy Policy (the versions in force from 2 December 2026), the live
// notices served with them (private spaces, from 25 Nov 2026: direct messages and invite-only Verses aren't text-
// checked) and the Community Guidelines; see the landing refresh receipt's claim table. Never more than they say.'''),
    ('''          <p>
            Before a message, comment or profile is sent or saved, its text is
            checked. Slurs and direct threats are refused. Ordinary swearing
            isn’t on the lists.
          </p>''',
     '''          <p>
            In public spaces, slurs, hate speech, threats and insults aimed at
            someone are refused before they’re posted. Everyday swearing is
            fine.
          </p>'''),
    ('''          <p>
            Every image and video is checked against known child sexual abuse
            material before it’s stored, and checked for nudity. Rora doesn’t
            allow nudity or sexual content.
          </p>''',
     '''          <p>
            Every image and video uploaded to Rora is checked against known
            child sexual abuse material before it’s stored. Rora doesn’t allow
            nudity or sexual content, and public images are checked for it.
          </p>'''),
    ('''          <p>
            Report content or an account, block anyone, and ask for a review of
            a decision. You can report someone from inside a call.
          </p>''',
     '''          <p>
            Report or block anyone, anywhere, including in messages, and ask
            for a review of a decision. You can report someone from inside a
            call.
          </p>'''),
    ('''        No ads, no purchases. Direct messages are encrypted in transit and
        stored encrypted, but Rora can read them for moderation, child safety
        and lawful requests. Calls are encrypted in transit and not recorded.''',
     '''        No ads, no purchases. Direct messages are encrypted in transit and
        stored encrypted; Rora reads one only when reviewing a report, keeping
        a conversation linked to a child-safety report, or answering a lawful
        request. Calls are encrypted in transit and not recorded.'''),
])

closing = r'C:\rw\landing\rora-landing\src\components\experience\Closing.jsx'
edit(closing, [
    ('''    "Direct messages are encrypted in transit and stored encrypted, but Rora can read them for moderation, child safety and lawful requests. Calls are encrypted in transit and not recorded.",''',
     '''    "Direct messages are encrypted in transit and stored encrypted. Rora reads one only when reviewing a report, keeping a conversation linked to a child-safety report, or answering a lawful request. Calls are encrypted in transit and not recorded.",'''),
])
print('ok')
