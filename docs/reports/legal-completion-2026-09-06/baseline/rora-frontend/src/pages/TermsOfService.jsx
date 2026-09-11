import LegalDocument from "./legal/LegalDocument.jsx";

const sections = [
  {
    id: "acceptance-of-terms",
    title: "Acceptance of Terms",
    body: (<>
      <p>
        These Terms of Service govern your access to and use of Rora, including the website, apps, and related
        features such as posting, messaging, voice/video calling, and verses (sub-experiences).
      </p>
      <p>
        By creating an account, accessing, or using the service, you agree to these Terms. If you do not agree,
        do not use the service.
      </p>
    </>),
  },
  {
    id: "eligibility",
    title: "Eligibility",
    body: (<>
      <p>
        You must be at least 16 years old to use the service. If you are under 18, you represent that you have
        permission from a parent or legal guardian where required by law.
      </p>
      <p>
        You may not use the service if you are prohibited from doing so under applicable law.
      </p>
    </>),
  },
  {
    id: "accounts-and-security",
    title: "Accounts and Security",
    body: (<>
      <p>
        You are responsible for your account and for maintaining the confidentiality of your credentials. You
        agree to provide accurate information, keep it up to date, and not impersonate others.
      </p>
      <ul>
        <li>Do not share your password.</li>
        <li>Notify us promptly if you suspect unauthorized access.</li>
        <li>We may suspend accounts that appear compromised or used abusively.</li>
      </ul>
    </>),
  },
  {
    id: "user-content",
    title: "User Content",
    body: (<>
      <p>
        The service lets you create and share content, including text, images, videos, audio, GIFs, messages,
        and profile information.
      </p>
      <p>
        You retain ownership of your user content. However, you grant Rora a worldwide, non-exclusive,
        royalty-free license to host, store, reproduce, modify (for formatting/technical purposes), and display
        your content to operate and improve the service.
      </p>
      <p>
        You are responsible for your content and represent that you have all rights needed to post it.
      </p>
    </>),
  },
  {
    id: "community-rules-and-prohibited-conduct",
    title: "Community Rules and Prohibited Conduct",
    body: (<>
      <p>Prohibited conduct includes:</p>
      <ul>
        <li>Harassment, hate speech, threats, or incitement of violence.</li>
        <li>Illegal content, sexual content involving minors, or non-consensual sexual content.</li>
        <li>Doxxing, stalking, or sharing personal information without consent.</li>
        <li>Spamming, scraping, or attempts to overload the service.</li>
        <li>Uploading malware or attempting to exploit security vulnerabilities.</li>
        <li>Circumventing blocks, privacy settings, or access controls.</li>
      </ul>
      <p>We may remove content, restrict features, or suspend/terminate accounts for violations.</p>
    </>),
  },
  {
    id: "messaging-calls-and-real-time-features",
    title: "Messaging, Calls, and Real-Time Features",
    body: (<>
      <p>
        Rora may provide real-time features such as direct messages and voice/video calling. Availability may vary
        and features may be disabled or rate-limited to protect users and system stability.
      </p>
      <p>
        You consent to collection and processing of technical data required to deliver real-time features
        (for example, connection metadata and call session identifiers).
      </p>
    </>),
  },
  {
    id: "third-party-services",
    title: "Third-Party Services",
    body: (<>
      <p>
        Some features may rely on third-party services (for example OAuth providers, GIF providers, email
        delivery, or real-time media infrastructure). Your use of those services may be subject to their own
        terms and privacy policies.
      </p>
      <p>
        We are not responsible for third-party services, outages, or API changes.
      </p>
    </>),
  },
  {
    id: "privacy",
    title: "Privacy",
    body: (<>
      <p>
        Our Privacy Policy explains how we collect, use, and share information. By using the service, you agree
        to the Privacy Policy.
      </p>
    </>),
  },
  {
    id: "beta-disclaimer",
    title: "Beta Disclaimer",
    body: (<>
      <p>
        The service is in beta. Features may change, break, or be removed at any time. We do not guarantee
        uninterrupted availability or that data will never be lost.
      </p>
      <p>Please keep backups of anything important.</p>
    </>),
  },
  {
    id: "termination",
    title: "Termination",
    body: (<>
      <p>
        You may stop using the service at any time. We may suspend or terminate access if we reasonably believe
        you violated these Terms, created risk or legal exposure, or used the service abusively.
      </p>
    </>),
  },
  {
    id: "disclaimers",
    title: "Disclaimers",
    body: (<>
      <p>
        THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA
        DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
        PARTICULAR PURPOSE, AND NON-INFRINGEMENT.
      </p>
    </>),
  },
  {
    id: "limitation-of-liability",
    title: "Limitation of Liability",
    body: (<>
      <p>
        TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL,
        CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, DATA, OR GOODWILL, ARISING FROM OR RELATED
        TO YOUR USE OF THE SERVICE.
      </p>
      <p>
        IN NO EVENT WILL RORA'S TOTAL LIABILITY EXCEED THE GREATER OF (A) $100 USD OR (B) THE AMOUNT YOU PAID
        TO RORA (IF ANY) IN THE 12 MONTHS BEFORE THE EVENT GIVING RISE TO LIABILITY.
      </p>
    </>),
  },
  {
    id: "changes-to-these-terms",
    title: "Changes to these Terms",
    body: (<>
      <p>
        We may update these Terms from time to time. If changes are material, we will provide reasonable notice
        (for example, in-app notice). Your continued use after changes means you accept the updated Terms.
      </p>
    </>),
  },
  {
    id: "contact",
    title: "Contact",
    body: (<>
      <p>
        Questions about these Terms? Contact: <a href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com</a>.
      </p>
    </>),
  },
];

export default function TermsOfService() {
  return <LegalDocument title="Terms of Service" updated="March 12, 2026" policyKey="terms" sections={sections} />;
}
