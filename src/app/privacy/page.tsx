import type { Metadata } from "next";
import Link from "next/link";
import { LockIcon } from "@/components/icons/NavIcons";
import { SupportEmail } from "@/components/support/SupportEmail";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "FaB Stats privacy policy — how we handle your Flesh and Blood match data and account information.",
};

export default function PrivacyPage() {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-8 h-8 rounded-lg bg-fab-gold/10 flex items-center justify-center ring-1 ring-inset ring-fab-gold/20">
          <LockIcon className="w-4 h-4 text-fab-gold" />
        </div>
        <h1 className="text-lg font-bold text-fab-text leading-tight">Privacy Policy</h1>
      </div>
      <div className="space-y-6 text-sm text-fab-muted leading-relaxed">
        <p className="text-fab-text">Last updated: January 2027</p>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">1. What We Collect</h2>
          <p>When you create an account, we collect:</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li><strong className="text-fab-text">Account info:</strong> email address (via Firebase Authentication). If you sign in with Google, Firebase also receives the name and picture of your Google account</li>
            <li><strong className="text-fab-text">Profile info:</strong> username and display name; optionally your first and last name, profile photo, GEM ID, earnings and links to your other profiles</li>
            <li><strong className="text-fab-text">Match data:</strong> match results, dates, heroes played, opponent names, event details, and notes you enter or import</li>
            <li><strong className="text-fab-text">What you do here:</strong> comments, kudos, messages, friends, results of the daily games, and your teams, groups and leagues</li>
            <li><strong className="text-fab-text">Visits:</strong> on how many days you visited, when you were last here, and which sharing and profile features you used. Only the site&apos;s admin sees this. We also count how often each page is opened, but not by whom</li>
          </ul>
          <p className="mt-2">
            When you are signed in and open somebody&apos;s public profile, you appear in its list of recent visitors,
            unless your own profile is private, for friends only or hidden from guests.
          </p>
          <p className="mt-2">
            In guest mode, your matches are stored only in your browser until you create an account.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">2. How We Use Your Data</h2>
          <ul className="list-disc list-inside space-y-1">
            <li>Display your profile, match history, and statistics to you</li>
            <li>Show your public profile and aggregated stats on the leaderboard (while your profile is public)</li>
            <li>Display match import activity in the public activity feed</li>
            <li>Enable match commenting and notifications between users</li>
            <li>Process bug reports and feature requests you submit</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">3. Lawful Basis for Processing (GDPR)</h2>
          <p>We process your personal data based on:</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li><strong className="text-fab-text">Consent:</strong> you provide consent when you create an account and agree to our Terms of Service and this Privacy Policy</li>
            <li><strong className="text-fab-text">Legitimate interest:</strong> operating and improving the Service, preventing abuse</li>
          </ul>
          <p className="mt-2">You may withdraw consent at any time by deleting your account.</p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">4. Public Profiles &amp; Visibility</h2>
          <p>
            When you set your profile to public (the default), the following data becomes visible to all visitors:
            your username, display name, profile photo, and aggregated match statistics (win rate, streaks, heroes played, etc.).
            Opponent names in your match history are hidden from other viewers, unless that opponent
            turned on &quot;Show Name on Opponent Profiles&quot;.
          </p>
          <p className="mt-2">
            You can make your profile private, or open it for friends only, at any time in{" "}
            <Link href="/settings" className="text-fab-gold hover:underline">Settings</Link>.
            Such profiles are not shown on the leaderboard, in the activity feed or in search results.
            Their matches still count in totals that name nobody, such as the number of matches played at a store.
          </p>
          <p className="mt-2">
            On the import page, anyone who knows a GEM ID can type it in and see how many matches against it other
            players have recorded here. The answer is totals only: matches, wins and losses, events, opponents and
            years. It names nobody, and it leaves out the records of players whose profile isn&apos;t open to whoever
            asks. If the GEM ID itself is saved in such a profile, the answer is that we know nothing. We don&apos;t
            keep which GEM ID was typed in. If you don&apos;t want yours to be answered at all, with or without an
            account, write to <SupportEmail />.
          </p>
          <p className="mt-2">
            If your profile has a GEM ID, your home page compares those records with your own matches, to tell you how
            many events you have played since your last import. Only you see that.
          </p>
          <p className="mt-2">
            When you open the foil of your Wrapped pack, it gets a link of its own. Whoever you give the link to sees
            what is on the foil: your display name, main hero and best result, and numbers such as your matches and
            events of the year. That also works while your profile is private. Open your link to take all of your links
            down. We also count how often such links are opened. That is one number per day for all links together, and it
            doesn&apos;t say whose link it was or who opened it.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">5. Data Storage &amp; Third-Party Services</h2>
          <p>
            FaB Stats uses Google Firebase for authentication and data storage. Your data is stored
            in Google Cloud Firestore servers. Please refer to the{" "}
            <a
              href="https://firebase.google.com/support/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-fab-gold hover:underline"
            >
              Google Firebase Privacy Policy
            </a>{" "}
            for details on how Google handles data, including international data transfers.
          </p>
          <p className="mt-2">
            If you are located in the EU/EEA, your data may be transferred to and processed in the
            United States by Google. Google provides Standard Contractual Clauses as a transfer mechanism.
          </p>
          <p className="mt-2">These services also help to run FaB Stats:</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li><strong className="text-fab-text">Netlify</strong> hosts the site and runs its server functions</li>
            <li><strong className="text-fab-text">Google Workspace</strong> runs our mailbox. When you write to us, your email and our answer are stored there</li>
            <li><strong className="text-fab-text">Anthropic:</strong> the assistant and the screenshot reader use Claude, an AI model by Anthropic. When you use them, Anthropic receives your question and the stats needed to answer it, or the picture you upload. We don&apos;t keep the picture</li>
            <li><strong className="text-fab-text">Neo4j:</strong> Player Scout searches a Neo4j database with the names and stats of public players. If you make your profile private, hide it from guests or delete your account, you are taken out within a day</li>
            <li><strong className="text-fab-text">Pictures and videos:</strong> some load directly from other sites, such as TCGplayer and YouTube. Like any website, these see your IP address when they do</li>
            <li><strong className="text-fab-text">azoni.ai</strong>, the site of FaB Stats&apos; developer, receives simple counts such as &quot;a game was finished&quot;, without names or accounts</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">6. Cookies &amp; Local Storage</h2>
          <p>
            FaB Stats uses the following browser storage mechanisms:
          </p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li><strong className="text-fab-text">Firebase sign-in data:</strong> essential for keeping you signed in (session management)</li>
            <li><strong className="text-fab-text">localStorage:</strong> your settings, the state of the daily games, guest mode matches, and copies of public lists that save server requests</li>
          </ul>
          <p className="mt-2">
            We do not use advertising cookies, third-party tracking pixels, or analytics services.
            All storage is essential to the operation of the Service.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">7. Data Retention</h2>
          <ul className="list-disc list-inside space-y-1">
            <li><strong className="text-fab-text">Account, match and visit data:</strong> retained until you delete your account. Matches you delete can be restored for 30 days</li>
            <li><strong className="text-fab-text">Assistant:</strong> your questions and the answers are kept with your account email until you delete your account, so we can check how the assistant is doing</li>
            <li><strong className="text-fab-text">Backups:</strong> we keep weekly copies of the database for four weeks. What you delete can remain in them until then</li>
            <li><strong className="text-fab-text">Notifications:</strong> deleted after 30 days, the next time you mark your notifications as read</li>
            <li><strong className="text-fab-text">Feedback submissions:</strong> retained indefinitely for product improvement; contact us to request deletion</li>
            <li><strong className="text-fab-text">Guest mode data:</strong> stored in your browser only; cleared when you clear browser storage</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">8. Your Rights</h2>
          <p>
            Depending on your location, you may have the following rights regarding your personal data:
          </p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li><strong className="text-fab-text">Access:</strong> you can view all your data within the app (profile, matches, stats)</li>
            <li><strong className="text-fab-text">Export / Portability:</strong> you can download your data in JSON format from the{" "}
              <Link href="/settings" className="text-fab-gold hover:underline">Settings</Link> page</li>
            <li><strong className="text-fab-text">Rectification:</strong> you can edit your profile information and match records at any time</li>
            <li><strong className="text-fab-text">Erasure:</strong> you can delete your account and all associated data from the Settings page; this is immediate and irreversible. Lists that were calculated earlier drop your name within a day. Other players&apos; own match records, which name their opponents, stay with them</li>
            <li><strong className="text-fab-text">Restriction:</strong> you can set your profile to private to restrict public processing of your data</li>
            <li><strong className="text-fab-text">Objection:</strong> you may object to processing by contacting us or deleting your account</li>
          </ul>
          <p className="mt-2">
            We will respond to data subject requests within 30 days. To exercise any of these
            rights, contact us at the email below or use the self-service options in Settings.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">9. California Privacy Rights (CCPA/CPRA)</h2>
          <p>
            If you are a California resident, you have the right to:
          </p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>Know what personal information we collect and how it is used</li>
            <li>Request deletion of your personal information</li>
            <li>Opt out of the sale or sharing of personal information</li>
          </ul>
          <p className="mt-2">
            We do not sell or share your personal information with third parties for advertising or
            marketing purposes. To exercise your rights, contact us at the email below or delete
            your account from Settings.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">10. Browser Extension &amp; Bookmarklet</h2>
          <p>
            Our browser extension (GEM Exporter) and the bookmarklet read your match history from your own
            profile on GEM (gem.fabtcg.com), in your browser and with the sign-in it has there. They do so when
            you start an import. If you turn on updates from GEM, the extension also does it while you have FaB
            Stats open in that browser, usually no more than every half hour, and new matches are saved by themselves.
          </p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>What they read goes to FaB Stats and nowhere else: into your account, or into your browser&apos;s storage in guest mode</li>
            <li>Your GEM password stays with GEM. We don&apos;t see it, and we don&apos;t get your sign-in there either</li>
            <li>The extension reads your match history, your player page, and the reports of your running events. It answers no website but this one</li>
            <li>It does not track what you do in your browser</li>
            <li>You can turn the updates off in Settings at any time</li>
          </ul>
          <p className="mt-2">
            Our use of what the extension reads complies with the{" "}
            <a href="https://developer.chrome.com/docs/webstore/program-policies/limited-use" target="_blank" rel="noopener noreferrer" className="text-fab-gold hover:underline">Chrome Web Store User Data Policy, including the Limited Use requirements</a>.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">11. GEM Auto-Sync &amp; Credential Storage</h2>
          <p>
            If you opt in to GEM Auto-Sync, the following additional data handling applies:
          </p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li><strong className="text-fab-text">Credential storage:</strong> your GEM username and password are encrypted using AES-256-GCM before being stored in Firestore. The encryption key is held in a separate server environment variable and is never stored alongside your credentials.</li>
            <li><strong className="text-fab-text">Usage:</strong> your encrypted credentials are decrypted only on our server at sync time to log in to GEM and retrieve your match history. They are never sent to your browser, displayed in the UI, or shared with any third party.</li>
            <li><strong className="text-fab-text">Deletion:</strong> when you disconnect your GEM account, the encrypted credential document is permanently deleted from Firestore — not merely disabled.</li>
            <li><strong className="text-fab-text">Scope:</strong> the server accesses only your GEM match history pages (/profile/history/) and profile page (/profile/player/). No other GEM actions are performed on your behalf.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">12. Children&apos;s Privacy</h2>
          <p>
            The Service is not directed to children under 13. We do not knowingly collect personal
            information from children under 13. If you believe a child has provided us with
            personal data, please contact us so we can delete it.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">13. Changes to This Policy</h2>
          <p>
            We may update this policy from time to time. The &quot;last updated&quot; date at the top of this
            page reflects the most recent revision. Continued use of the Service after changes
            constitutes acceptance of the updated policy.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-fab-text mb-2">14. Contact</h2>
          <p>
            For questions about this privacy policy or to exercise your data rights, contact{" "}
            <SupportEmail />
          </p>
        </section>
      </div>
    </div>
  );
}
