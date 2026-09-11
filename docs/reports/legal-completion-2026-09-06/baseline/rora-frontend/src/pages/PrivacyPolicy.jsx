import LegalDocument from "./legal/LegalDocument.jsx";

const sections = [
  {
    id: "overview",
    title: "Overview",
    body: (<>
      <p>
        This Privacy Policy explains how Rora collects, uses, and shares information when you use the service.
        We aim to minimize unnecessary data collection and reduce data leakage from embedded third-party media
        where feasible.
      </p>
    </>),
  },
  {
    id: "information-we-collect",
    title: "Information We Collect",
    body: (<>
      <ul>
        <li>Account information: email, username, display name, date of birth, and authentication identifiers. Your date of birth is not displayed on your public profile.</li>
        <li>Profile information: profile photo, banner/background images, and bio if provided.</li>
        <li>Content you create: posts, messages, attachments, and related metadata.</li>
        <li>Usage/device data: logs for security/debugging and basic device/browser data.</li>
        <li>Cookies: session cookies and security cookies (for example CSRF protection).</li>
      </ul>
    </>),
  },
  {
    id: "how-we-use-information",
    title: "How We Use Information",
    body: (<>
      <ul>
        <li>Provide and operate the service (account access, content delivery, messaging).</li>
        <li>Secure the service (fraud prevention, abuse detection, and rate limiting).</li>
        <li>Check that you meet Rora’s minimum age requirement.</li>
        <li>Improve performance and reliability (monitoring and debugging).</li>
        <li>Send transactional emails (verification codes and security notices).</li>
      </ul>
    </>),
  },
  {
    id: "how-we-share-information",
    title: "How We Share Information",
    body: (<>
      <p>
        We share information only as needed to operate the service, including with service providers that help
        us run Rora.
      </p>
      <ul>
        <li>Infrastructure/hosting providers (application, database, and storage).</li>
        <li>Email delivery providers for verification and security emails.</li>
        <li>OAuth providers when you choose those sign-in methods.</li>
        <li>Real-time communications providers for voice/video features.</li>
        <li>GIF providers when you search for GIFs.</li>
      </ul>
      <p>
        We may also share information if required by law, or to protect the rights, safety, and security of
        Rora and its users.
      </p>
    </>),
  },
  {
    id: "third-party-content-and-embedded-media",
    title: "Third-Party Content and Embedded Media",
    body: (<>
      <p>
        Some user content may include links or embedded media hosted by third parties. When media is loaded
        directly from third-party domains, that third party may receive your IP address and request metadata.
      </p>
      <p>
        Where feasible, we route certain discovery requests through our backend to reduce exposure.
      </p>
    </>),
  },
  {
    id: "cookies-and-similar-technologies",
    title: "Cookies and Similar Technologies",
    body: (<>
      <p>
        We use cookies to keep you signed in and protect your account and the service. Session cookies are
        typically required for core functionality.
      </p>
      <p>
        You can control cookies through browser settings, but disabling cookies may break login and other
        features.
      </p>
    </>),
  },
  {
    id: "data-retention",
    title: "Data Retention",
    body: (<>
      <p>
        We retain information as long as needed to provide the service and comply with legal obligations. We may
        delete or anonymize data when it is no longer needed.
      </p>
      <p>
        Beta note: certain event logs and activity streams may be retained for limited periods based on
        operational needs.
      </p>
    </>),
  },
  {
    id: "security",
    title: "Security",
    body: (<>
      <p>
        We use reasonable security measures including HTTPS, access controls, and monitoring. However, no system
        is 100% secure.
      </p>
    </>),
  },
  {
    id: "your-choices-and-rights",
    title: "Your Choices and Rights",
    body: (<>
      <ul>
        <li>You can update profile information in the app.</li>
        <li>You can request account deletion by contacting us (beta: manual processing).</li>
        <li>Depending on your location, you may have rights to access, correct, or delete personal data.</li>
      </ul>
    </>),
  },
  {
    id: "children-s-privacy",
    title: "Children's Privacy",
    body: (<>
      <p>
        The service is not intended for children under 16. We do not knowingly collect personal information from
        children under 16. If you believe a child provided personal information, contact us and we will take
        steps to delete it.
      </p>
    </>),
  },
  {
    id: "changes-to-this-policy",
    title: "Changes to this Policy",
    body: (<>
      <p>
        We may update this Privacy Policy over time. We will update the "Last updated" date and provide notice
        in-app if changes are material.
      </p>
    </>),
  },
  {
    id: "contact",
    title: "Contact",
    body: (<>
      <p>
        Privacy questions? Contact: <a href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com</a>.
      </p>
    </>),
  },
];

export default function PrivacyPolicy() {
  return <LegalDocument title="Privacy Policy" updated="September 5, 2026" policyKey="privacy" sections={sections} />;
}
