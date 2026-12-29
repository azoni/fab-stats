/** The logo above the sign-in form and the pages that its emails lead to. */
export function SignInLogo() {
  return (
    <div className="mb-8 text-center">
      <div className="mb-2 inline-flex items-center gap-2">
        <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none">
          <rect x="5" y="2" width="14" height="20" rx="2" stroke="#D9A05B" strokeWidth="2" />
          <rect x="7.5" y="13" width="2" height="3" fill="#E53935" />
          <rect x="11" y="10" width="2" height="6" fill="#FBC02D" />
          <rect x="14.5" y="6" width="2" height="10" fill="#1E88E5" />
        </svg>
        <span className="text-2xl font-bold text-fab-gold">FaB Stats</span>
      </div>
      <p className="text-sm text-fab-muted">Track your Flesh and Blood tournament results</p>
    </div>
  );
}
